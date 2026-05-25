import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera as CameraIcon, VideoOff, ShieldAlert, Zap, AlertTriangle, Activity, Volume2, VolumeX, Sparkles } from 'lucide-react';
import { Camera as MediaPipeCamera } from '@mediapipe/camera_utils';
import { FaceMesh, NormalizedLandmark, NormalizedLandmarkList, Results } from '@mediapipe/face_mesh';

export type FocusCameraStatus = 'idle' | 'prompt' | 'active' | 'error';

interface AIFocusMonitorProps {
  enabled?: boolean;
  alarmMuted?: boolean;
  onAlarmMutedChange?: (muted: boolean) => void;
  onCameraStatusChange?: (status: FocusCameraStatus) => void;
  onFocusEvent?: (event: {
    eventType: 'eyes_closed' | 'rapid_blink' | 'sleep_detected';
    durationMs: number;
    earValue: number;
  }) => void;
}

const LEFT_EYE_EAR_INDICES = [33, 160, 158, 133, 153, 144] as const;
const RIGHT_EYE_EAR_INDICES = [362, 387, 385, 263, 380, 373] as const;
const EYE_OVERLAY_INDICES = [33, 133, 160, 158, 153, 144, 362, 263, 387, 385, 380, 373] as const;
const CLOSED_EAR_THRESHOLD = 0.2;
const OPEN_EAR_THRESHOLD = 0.25;
const SLEEP_TRIGGER_MS = 3000;
const RAPID_BLINK_WINDOW_MS = 2000;
const RAPID_BLINK_MIN_COUNT = 5;

function distance(a: NormalizedLandmark, b: NormalizedLandmark) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function computeEar(landmarks: NormalizedLandmarkList, indices: readonly number[]) {
  const [p1, p2, p3, p4, p5, p6] = indices.map((index) => landmarks[index]);
  if (!p1 || !p2 || !p3 || !p4 || !p5 || !p6) return 0;
  return (distance(p2, p6) + distance(p3, p5)) / (2 * distance(p1, p4));
}

export default function AIFocusMonitor({
  enabled = true,
  alarmMuted,
  onAlarmMutedChange,
  onCameraStatusChange,
  onFocusEvent,
}: AIFocusMonitorProps) {
  const [isCamActive, setIsCamActive] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<FocusCameraStatus>('idle');
  const [eyeState, setEyeState] = useState<'open' | 'closed'>('open');
  const [isBlinkingRapidly, setIsBlinkingRapidly] = useState(false);
  const [closedTimer, setClosedTimer] = useState(0);
  const [alertState, setAlertState] = useState<'none' | 'eyes_closed_3s' | 'rapid_blinking'>('none');
  const [logMessages, setLogMessages] = useState<string[]>(['System standby. Preparing real eye tracking.']);
  const [internalMuteSound, setInternalMuteSound] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [showPermissionBanner, setShowPermissionBanner] = useState(false);
  const [earValue, setEarValue] = useState(0);

  const muteSound = alarmMuted ?? internalMuteSound;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscillatorRef = useRef<OscillatorNode | null>(null);
  const faceMeshRef = useRef<FaceMesh | null>(null);
  const mediaPipeCameraRef = useRef<MediaPipeCamera | null>(null);
  const closedSinceRef = useRef<number | null>(null);
  const lastClosedDurationRef = useRef(0);
  const sleepAlertActiveRef = useRef(false);
  const blinkTimesRef = useRef<number[]>([]);
  const wasBelowBlinkThresholdRef = useRef(false);
  const rapidAlertCooldownRef = useRef(0);
  const beepIntervalRef = useRef<number | null>(null);
  const lastStatusRef = useRef<FocusCameraStatus>('idle');
  const latestEarRef = useRef(0);
  const enabledRef = useRef(enabled);

  const setStatus = useCallback((status: FocusCameraStatus) => {
    lastStatusRef.current = status;
    setCameraStatus(status);
    onCameraStatusChange?.(status);
  }, [onCameraStatusChange]);

  const setMuteSound = (muted: boolean) => {
    setInternalMuteSound(muted);
    onAlarmMutedChange?.(muted);
    if (muted) {
      stopAlarmSound();
    }
  };

  const addLog = useCallback((msg: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setLogMessages((prev) => [`[${timestamp}] ${msg}`, ...prev.slice(0, 5)]);
  }, []);

  const resetStates = useCallback(() => {
    setEyeState('open');
    setIsBlinkingRapidly(false);
    setClosedTimer(0);
    setAlertState('none');
    closedSinceRef.current = null;
    lastClosedDurationRef.current = 0;
    sleepAlertActiveRef.current = false;
    blinkTimesRef.current = [];
    wasBelowBlinkThresholdRef.current = false;
  }, []);

  const drawOverlay = useCallback((results: Results, averageEar: number, isClosed: boolean) => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const width = video.videoWidth || 320;
    const height = video.videoHeight || 240;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);
    const color = isClosed ? '#fb7185' : '#34d399';
    const landmarks = results.multiFaceLandmarks?.[0];

    if (landmarks) {
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;

      EYE_OVERLAY_INDICES.forEach((index) => {
        const point = landmarks[index];
        if (!point) return;
        const x = width - point.x * width;
        const y = point.y * height;
        ctx.beginPath();
        ctx.arc(x, y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
    ctx.fillRect(10, height - 34, 150, 24);
    ctx.fillStyle = color;
    ctx.font = '600 13px monospace';
    ctx.fillText(`EAR: ${averageEar.toFixed(2)}`, 20, height - 17);
  }, []);

  const triggerVibration = useCallback(() => {
    if ('vibrate' in navigator) {
      navigator.vibrate([200, 100, 200]);
      addLog('Hardware vibration signal transmitted.');
    }
  }, [addLog]);

  const triggerSystemNotification = useCallback((body: string) => {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('Focus Buddy Alert', {
        body,
        icon: '/favicon.ico',
        requireInteraction: true,
        tag: 'focus-buddy-alarm',
      });
    }

    if (navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'TRIGGER_ALARM',
        body,
      });
    }
  }, []);

  const handleSleepAlert = useCallback(() => {
    if (sleepAlertActiveRef.current) return;
    sleepAlertActiveRef.current = true;
    setAlertState('eyes_closed_3s');
    addLog('Sleep warning: eyes closed for 3 seconds.');
    onFocusEvent?.({
      eventType: 'sleep_detected',
      durationMs: SLEEP_TRIGGER_MS,
      earValue: latestEarRef.current,
    });
    triggerAlarmSound();
    triggerSystemNotification('You closed your eyes! Wake up!');
  }, [addLog, onFocusEvent, triggerSystemNotification]);

  const handleRapidBlinkAlert = useCallback(() => {
    const now = Date.now();
    if (now - rapidAlertCooldownRef.current < 3000) return;
    rapidAlertCooldownRef.current = now;
    setIsBlinkingRapidly(true);
    setAlertState('rapid_blinking');
    addLog('Rapid blink alert: fatigue pattern detected.');
    onFocusEvent?.({
      eventType: 'rapid_blink',
      durationMs: RAPID_BLINK_WINDOW_MS,
      earValue: latestEarRef.current,
    });
    triggerVibration();
    triggerAlarmSound();
    triggerSystemNotification('Rapid blinking detected. Take a short eye break.');

    window.setTimeout(() => {
      setIsBlinkingRapidly(false);
      setAlertState((current) => (current === 'rapid_blinking' ? 'none' : current));
      stopAlarmSound();
    }, 5000);
  }, [addLog, onFocusEvent, triggerSystemNotification, triggerVibration]);

  const handleResults = useCallback((results: Results) => {
    const landmarks = results.multiFaceLandmarks?.[0];
    const now = Date.now();

    if (!landmarks) {
      setEyeState('open');
      setEarValue(0);
      closedSinceRef.current = null;
      lastClosedDurationRef.current = 0;
      return;
    }

    const leftEar = computeEar(landmarks, LEFT_EYE_EAR_INDICES);
    const rightEar = computeEar(landmarks, RIGHT_EYE_EAR_INDICES);
    const averageEar = (leftEar + rightEar) / 2;
    const isClosed = averageEar < CLOSED_EAR_THRESHOLD;

    latestEarRef.current = averageEar;
    setEarValue(averageEar);
    setEyeState(isClosed ? 'closed' : 'open');
    drawOverlay(results, averageEar, isClosed);

    if (isClosed) {
      if (!closedSinceRef.current) {
        closedSinceRef.current = now;
      }

      const closedMs = now - closedSinceRef.current;
      const closedSeconds = Math.floor(closedMs / 1000);
      if (closedSeconds !== lastClosedDurationRef.current) {
        lastClosedDurationRef.current = closedSeconds;
        setClosedTimer(closedSeconds);
      }

      if (closedMs >= SLEEP_TRIGGER_MS) {
        handleSleepAlert();
      }
    } else if (averageEar > OPEN_EAR_THRESHOLD) {
      if (wasBelowBlinkThresholdRef.current) {
        blinkTimesRef.current = [...blinkTimesRef.current, now].filter((time) => now - time <= RAPID_BLINK_WINDOW_MS);
        if (blinkTimesRef.current.length >= RAPID_BLINK_MIN_COUNT) {
          handleRapidBlinkAlert();
          blinkTimesRef.current = [];
        }
      }

      wasBelowBlinkThresholdRef.current = false;
      closedSinceRef.current = null;
      lastClosedDurationRef.current = 0;
      setClosedTimer(0);

      if (sleepAlertActiveRef.current) {
        sleepAlertActiveRef.current = false;
        setAlertState('none');
        stopAlarmSound();
      }
    }

    if (isClosed) {
      wasBelowBlinkThresholdRef.current = true;
    }
  }, [drawOverlay, handleRapidBlinkAlert, handleSleepAlert]);

  const startCamera = useCallback(async () => {
    if (!videoRef.current || !faceMeshRef.current || mediaPipeCameraRef.current) return;

    setCamError(null);
    addLog('Checking camera permission...');

    try {
      const permissionsApi = navigator.permissions;
      if (permissionsApi?.query) {
        try {
          const permission = await permissionsApi.query({ name: 'camera' as PermissionName });
          if (permission.state === 'denied') {
            setCamError('Camera permission is blocked. Unblock it in browser site settings, then reload Focus Buddy.');
            setStatus('error');
            return;
          }

          if (permission.state === 'prompt') {
            setShowPermissionBanner(true);
            setStatus('prompt');
          }
        } catch {
          setShowPermissionBanner(true);
          setStatus('prompt');
        }
      }

      const camera = new MediaPipeCamera(videoRef.current, {
        width: 320,
        height: 240,
        facingMode: 'user',
        onFrame: async () => {
          if (videoRef.current && faceMeshRef.current) {
            await faceMeshRef.current.send({ image: videoRef.current });
          }
        },
      });

      mediaPipeCameraRef.current = camera;
      await camera.start();
      setIsCamActive(true);
      setStatus('active');
      setShowPermissionBanner(false);
      addLog('MediaPipe FaceMesh eye tracking ONLINE.');
    } catch (err) {
      console.error('FocusMonitor: Webcam access error:', err);
      const errMsg = err instanceof Error ? err.message : 'Permission restricted or device busy';
      mediaPipeCameraRef.current = null;
      setCamError(errMsg);
      setIsCamActive(false);
      setStatus('error');
      addLog(`ERROR: Webcam unavailable (${errMsg}).`);
    }
  }, [addLog, setStatus]);

  const stopCamera = useCallback(() => {
    if (mediaPipeCameraRef.current) {
      mediaPipeCameraRef.current.stop();
      mediaPipeCameraRef.current = null;
    }

    const stream = videoRef.current?.srcObject;
    if (stream instanceof MediaStream) {
      stream.getTracks().forEach((track) => track.stop());
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    const ctx = canvasRef.current?.getContext('2d');
    if (ctx && canvasRef.current) {
      ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }

    setIsCamActive(false);
    setStatus('idle');
    setCamError(null);
    stopAlarmSound();
    resetStates();
    addLog('Camera feed stopped.');
  }, [addLog, resetStates, setStatus]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  function triggerAlarmSound() {
    if (muteSound) return;
    try {
      const AudioContextCtor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextCtor) return;

      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContextCtor();
      }

      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      stopAlarmSound();

      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = 'sawtooth';
      gainNode.gain.setValueAtTime(0.4, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(1200, ctx.currentTime + 0.15);
      osc.frequency.linearRampToValueAtTime(880, ctx.currentTime + 0.3);
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start();
      oscillatorRef.current = osc;

      beepIntervalRef.current = window.setInterval(() => {
        if (!oscillatorRef.current || ctx.state !== 'running') {
          if (beepIntervalRef.current) {
            clearInterval(beepIntervalRef.current);
            beepIntervalRef.current = null;
          }
          return;
        }
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(1200, ctx.currentTime + 0.15);
        osc.frequency.linearRampToValueAtTime(880, ctx.currentTime + 0.3);
      }, 400);
    } catch (e) {
      console.log('Audio synthesis error:', e);
    }
  }

  function stopAlarmSound() {
    if (beepIntervalRef.current) {
      clearInterval(beepIntervalRef.current);
      beepIntervalRef.current = null;
    }

    if (oscillatorRef.current) {
      try {
        oscillatorRef.current.stop();
      } catch {
        // Oscillator may already be stopped.
      }
      oscillatorRef.current = null;
    }
  }

  useEffect(() => {
    let cancelled = false;

    const setup = async () => {
      try {
        const faceMesh = new FaceMesh({
          locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`,
        });

        faceMesh.setOptions({
          maxNumFaces: 1,
          refineLandmarks: true,
          selfieMode: true,
          minDetectionConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });
        faceMesh.onResults(handleResults);
        await faceMesh.initialize();

        if (cancelled) {
          await faceMesh.close();
          return;
        }

        faceMeshRef.current = faceMesh;
        addLog(enabledRef.current ? 'FaceMesh model loaded. Starting focus camera.' : 'FaceMesh model loaded. Waiting for focus timer.');
        if (enabledRef.current) {
          await startCamera();
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'MediaPipe model failed to load';
        setCamError(errMsg);
        setStatus('error');
        addLog(`ERROR: ${errMsg}`);
      }
    };

    void setup();

    return () => {
      cancelled = true;
    };
  }, [addLog, handleResults, setStatus, startCamera]);

  useEffect(() => {
    if (!faceMeshRef.current) return;

    if (enabled) {
      void startCamera();
    } else {
      stopCamera();
    }
  }, [enabled, startCamera, stopCamera]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        addLog(enabledRef.current ? 'Background guard active: camera stream remains online.' : 'Focus timer inactive: camera remains off.');
      } else {
        addLog(enabledRef.current ? 'Foreground active: scanning resumed.' : 'Foreground active: waiting for focus timer.');
      }
    };

    const handleWindowBlur = () => {
      addLog(enabledRef.current ? 'Background guard active.' : 'Focus timer inactive: camera remains off.');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [addLog]);

  useEffect(() => {
    return () => {
      stopCamera();
      void faceMeshRef.current?.close();
      faceMeshRef.current = null;
      stopAlarmSound();
    };
  }, [stopCamera]);

  const statusDotClass = cameraStatus === 'active' ? 'bg-emerald-400' : cameraStatus === 'error' ? 'bg-rose-500' : 'bg-amber-400';

  return (
    <div className="p-5 bg-white border border-brand-outline rounded-2xl shadow-sm space-y-4 relative overflow-hidden" id="ai-webcam-focus-widget">
      {isCamActive && (
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-brand-vibrant to-brand-primary animate-pulse z-10" />
      )}

      <div className="flex justify-between items-start gap-3">
        <div className="min-w-0">
          <h3 className="font-sans font-bold text-base text-brand-dark flex items-center gap-2">
            <CameraIcon className={`w-5 h-5 ${isCamActive ? 'text-brand-vibrant animate-pulse' : 'text-brand-muted'}`} />
            KameraShield AI Focus Cam
          </h3>
          <p className="text-xs text-brand-muted mt-0.5">Real eye tracking with MediaPipe FaceMesh EAR</p>
        </div>

        <button
          type="button"
          onClick={() => setMuteSound(!muteSound)}
          className="p-1.5 rounded-lg border border-brand-outline hover:bg-brand-bg text-brand-muted transition active:scale-95"
          title={muteSound ? 'Unmute alarm sound' : 'Mute alarm sound'}
          aria-label={muteSound ? 'Unmute alarm sound' : 'Mute alarm sound'}
        >
          {muteSound ? <VolumeX size={14} /> : <Volume2 size={14} />}
        </button>
      </div>

      {showPermissionBanner && !camError && (
        <div className="p-3 bg-[#FEFAE0] border border-[#D4A373]/30 text-brand-primary rounded-xl text-[11px] leading-relaxed">
          Focus Buddy uses your front camera locally during focus timers to watch for closed eyes and fatigue blinks. Browser permission is needed once to start monitoring.
        </div>
      )}

      <div className="space-y-4">
        <div className="relative w-full max-w-[320px] mx-auto aspect-video bg-black rounded-2xl overflow-hidden border border-brand-outline shadow-inner flex items-center justify-center group">
          <video
            ref={videoRef}
            className="w-full h-full object-cover scale-x-[-1]"
            muted
            playsInline
            id="ai-cam-live-video"
          />

          <canvas
            ref={canvasRef}
            width="320"
            height="240"
            className="absolute inset-0 w-full h-full pointer-events-none"
          />

          {camError && (
            <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center text-center p-4 z-20">
              <ShieldAlert size={32} className="text-amber-500 mb-1.5 animate-bounce" />
              <span className="text-[11px] font-black tracking-wider text-[#FFF2E0] uppercase block">Webcam Required</span>
              <span className="text-[9px] text-[#FAEDCD] max-w-[240px] leading-relaxed block mt-1">
                {camError}
              </span>
            </div>
          )}

          {!isCamActive && !camError && (
            <div className="absolute inset-0 bg-slate-950/80 flex flex-col items-center justify-center text-center p-4 z-10">
              <VideoOff className="w-8 h-8 text-brand-muted/70" />
              <p className="text-[10px] text-brand-bg/80 font-medium max-w-xs mt-2">
                {enabled ? 'Loading camera and FaceMesh model...' : 'Start a focus timer to turn on camera monitoring.'}
              </p>
            </div>
          )}

          {eyeState === 'closed' && isCamActive && (
            <div className="absolute inset-0 bg-rose-950/60 backdrop-blur-xs flex flex-col items-center justify-center text-center p-3 z-10 animate-pulse pointer-events-none">
              <ShieldAlert size={36} className="text-brand-vibrant mb-2" />
              <span className="text-xs font-black tracking-widest text-[#FFF2E0] uppercase">Eyes Closed Detected</span>
              <span className="text-[10px] text-rose-300 font-mono mt-1">{closedTimer}s / 3s</span>
            </div>
          )}

          {isBlinkingRapidly && (
            <div className="absolute inset-0 bg-amber-950/70 backdrop-blur-xs flex flex-col items-center justify-center text-center p-3 z-10 pointer-events-none">
              <AlertTriangle size={36} className="text-brand-accent mb-2 animate-bounce" />
              <span className="text-xs font-black tracking-widest text-amber-100 uppercase">Rapid Eye Blinks Detected</span>
              <span className="text-[10px] text-amber-300 font-mono mt-1">Fatigue alert active</span>
            </div>
          )}

          <div className="absolute bottom-2.5 left-2.5 bg-black/60 border border-white/10 px-2 py-1 rounded-lg text-[9px] font-mono text-emerald-400 flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${statusDotClass} ${cameraStatus === 'active' ? 'animate-ping' : ''}`} />
            FOCUS INDEX: {eyeState === 'closed' ? '0.00' : '0.94'} | EAR: {earValue.toFixed(2)}
          </div>

          <div className="absolute top-2.5 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[8px] uppercase tracking-wider text-white font-bold backdrop-blur-xs flex items-center gap-1.5">
            <Activity size={9} />
            {cameraStatus === 'active' ? 'AI Scanning Active' : cameraStatus}
          </div>
        </div>

        {alertState === 'eyes_closed_3s' && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl space-y-1 animate-bounce" aria-live="assertive">
            <div className="flex items-center gap-2 font-black text-xs">
              <AlertTriangle size={15} />
              Critical Warning: Sleep State
            </div>
            <p className="text-[10px] leading-relaxed text-rose-800">
              You have closed your eyes for over 3 seconds. The alarm is active until your eyes reopen.
            </p>
          </div>
        )}

        {alertState === 'rapid_blinking' && (
          <div className="p-3 bg-amber-50 border border-amber-200 text-amber-700 rounded-xl space-y-1" aria-live="assertive">
            <div className="flex items-center gap-2 font-black text-xs">
              <Zap size={14} className="fill-current" />
              Warning: Rapid Blink Pattern
            </div>
            <p className="text-[10px] leading-relaxed text-amber-800">
              A rapid eye-blink loop was detected, suggesting strain or fatigue. Take a short break.
            </p>
          </div>
        )}

        <div className="space-y-1">
          <span className="text-[9px] font-extrabold uppercase tracking-wider text-brand-muted flex items-center gap-1">
            <Sparkles size={10} />
            Neural Log Output
          </span>
          <div className="p-2.5 bg-brand-bg border border-brand-outline rounded-xl font-mono text-[9px] text-brand-primary h-[85px] overflow-y-auto space-y-1 scrollbar-thin">
            {logMessages.map((msg, idx) => (
              <div key={`${msg}-${idx}`} className="truncate">{msg}</div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
