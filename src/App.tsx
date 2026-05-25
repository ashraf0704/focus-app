import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import WelcomeScreen from './components/WelcomeScreen';
import Dashboard from './components/Dashboard';
import FocusTimer from './components/FocusTimer';
import FocusMode from './components/FocusMode';
import Flashcards from './components/Flashcards';
import Insights from './components/Insights';
import AIDoubtSolver from './components/AIDoubtSolver';
import VaultHub from './components/VaultHub';
import Settings from './components/Settings';
import AIFocusMonitor, { FocusCameraStatus } from './components/AIFocusMonitor';
import { useApi, AuthUser } from './hooks/useApi';

import { Subject, Task, FlashcardDeck, Badge, UserProfile, StudySessionLog, Priority } from './types';
import { INITIAL_SUBJECTS, INITIAL_TASKS, INITIAL_DECKS, INITIAL_BADGES } from './data';
import { 
  LayoutGrid, Clock, BookOpen, Award, 
  LogOut, UserCircle, Flame, Sparkles, 
  HelpCircle, Eye, ShieldCheck, FolderOpen, Settings as SettingsIcon,
  Volume2, VolumeX
} from 'lucide-react';

export default function App() {
  const api = useApi();

  // Global Profile auth gate
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // Layout routing views
  const [activeTab, setActiveTab] = useState<'dashboard' | 'timer' | 'decks' | 'insights' | 'vault' | 'settings'>('dashboard');
  const [focusCameraStatus, setFocusCameraStatus] = useState<FocusCameraStatus>('idle');
  const [alarmMuted, setAlarmMuted] = useState(false);

  const [presetAIFile, setPresetAIFile] = useState<{ content: string; name: string } | null>(null);

  // Core Data models state
  const [subjects, setSubjects] = useState<Subject[]>(INITIAL_SUBJECTS);
  const [tasks, setTasks] = useState<Task[]>(INITIAL_TASKS);
  const [decks, setDecks] = useState<FlashcardDeck[]>(INITIAL_DECKS);
  const [badges, setBadges] = useState<Badge[]>(INITIAL_BADGES);
  const [sessionLogs, setSessionLogs] = useState<StudySessionLog[]>([]);

  // Selection defaults
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(INITIAL_SUBJECTS[0].id);

  // Immersive Active Timer Overlay state
  const [activeSession, setActiveSession] = useState<{
    totalSeconds: number;
    sound: string;
    subjectId: string;
    mode: 'pomodoro' | 'short_break' | 'long_break' | 'custom';
  } | null>(null);

  // Welcome Auto-Sign-in helper trigger (using visual image settings defaults)
  const mapAuthUserToProfile = (user: AuthUser): UserProfile => ({
    fullName: user.fullName,
    email: user.email,
    streak: user.streak,
    totalFocusMinutes: 0,
    sessionsCount: 0,
    dailyGoalMinutes: user.dailyGoalMinutes,
    buddyPoints: user.buddyPoints,
  });

  const handleSignIn = async (
    fullName: string,
    email: string,
    dailyGoal: number,
    password: string,
    isSignUp: boolean,
  ) => {
    const result = isSignUp
      ? await api.register({
          fullName: fullName || email.split('@')[0],
          email,
          password,
          dailyGoalMinutes: dailyGoal || 25,
        })
      : await api.login({ email, password });

    setProfile(mapAuthUserToProfile(result.user));
    setActiveTab('dashboard');
  };

  useEffect(() => {
    if (profile) return;

    let cancelled = false;
    api.refresh().then((result) => {
      if (!result || cancelled) return;
      setProfile(mapAuthUserToProfile(result.user));
      setActiveTab('dashboard');
    }).catch(() => {
      // No refresh cookie yet; keep the welcome screen.
    });

    return () => {
      cancelled = true;
    };
  }, [api, profile]);

  const handleDemoSignIn = (fullName: string, email: string, dailyGoal: number) => {
    setProfile({
      fullName: fullName || 'Ashraf S.',
      email: email || 'ashrafsk0704@gmail.com',
      streak: 3,
      totalFocusMinutes: 25,
      sessionsCount: 3,
      dailyGoalMinutes: dailyGoal || 25,
      buddyPoints: 250,
    });
    setActiveTab('dashboard');
  };

  // Profile Log Out helper
  const handleLogOut = () => {
    void api.logout().catch(() => {
      // Local logout should still happen if the API is unavailable.
    });
    setProfile(null);
  };

  // Task events
  const handleAddTask = (title: string, subjectId: string, priority: Priority, dueDate: string) => {
    const newTask: Task = {
      id: `task-${Date.now()}`,
      title,
      completed: false,
      subjectId,
      priority,
      dueDate,
    };
    setTasks(prev => [newTask, ...prev]);
  };

  const handleToggleTask = (id: string) => {
    setTasks(prev => prev.map(t => {
      if (t.id === id) {
        return { ...t, completed: !t.completed };
      }
      return t;
    }));
  };

  const handleDeleteTask = (id: string) => {
    setTasks(prev => prev.filter(t => t.id !== id));
  };

  // Subject events
  const handleAddSubject = (name: string, color: string, iconName: string) => {
    const newSub: Subject = {
      id: `subj-${Date.now()}`,
      name,
      color,
      accentColor: color.includes('indigo') ? '#183ce6' : color.includes('violet') ? '#632ce5' : color.includes('teal') ? '#0d9488' : color.includes('amber') ? '#d97706' : '#64748b',
      iconName,
    };
    setSubjects(prev => [...prev, newSub]);
    setSelectedSubjectId(newSub.id);
  };

  // Deck directory additions
  const handleAddDeck = (deck: FlashcardDeck) => {
    setDecks(prev => [deck, ...prev]);
  };

  // Achievement unlock triggers
  const handleUnlockBadge = (badgeId: string) => {
    setBadges(prev => prev.map(b => {
      if (b.id === badgeId && !b.unlocked) {
        return {
          ...b,
          unlocked: true,
          unlockedAt: new Date().toISOString(),
        };
      }
      return b;
    }));
  };

  // Quick launch focus bypass
  const handleTriggerQuickFocus = (subjectId: string) => {
    setSelectedSubjectId(subjectId);
    setActiveTab('timer');
  };

  // Focus triggers
  const handleStartSession = (totalSeconds: number, sound: string, mode: 'pomodoro' | 'short_break' | 'long_break' | 'custom' = 'pomodoro') => {
    setActiveSession({
      totalSeconds,
      sound,
      subjectId: selectedSubjectId,
      mode,
    });
  };

  const handleFinishSession = (totalMinutes: number, completed: boolean, focusScore: number = 100) => {
    if (!profile || !activeSession) return;

    const loggedMinutes = totalMinutes;

    // Calculate buddy points earned: 10 base points per minute active, scaled by the session's Focus Accuracy Percentage code
    const basePointsPerMinute = 10;
    const earnedBuddyPoints = completed ? Math.max(5, Math.round(loggedMinutes * basePointsPerMinute * (focusScore / 100))) : 0;

    // Log the completed focus transaction
    const newLog: StudySessionLog = {
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      durationMinutes: loggedMinutes,
      subjectId: activeSession.subjectId,
      mode: 'pomodoro',
      completed,
    };

    setSessionLogs(prev => [newLog, ...prev]);
    void api.createSession({
      subjectId: activeSession.subjectId,
      durationMinutes: loggedMinutes,
      mode: activeSession.mode === 'custom' ? 'custom' : 'pomodoro',
      completed,
      endedAt: new Date().toISOString(),
    }).catch((error) => {
      console.warn('Failed to sync session with API:', error);
    });

    // Update aggregated user statistics
    setProfile(prev => {
      if (!prev) return null;
      return {
        ...prev,
        totalFocusMinutes: prev.totalFocusMinutes + loggedMinutes,
        sessionsCount: prev.sessionsCount + 1,
        buddyPoints: (prev.buddyPoints ?? 250) + earnedBuddyPoints,
      };
    });

    // Award achievements dynamically based on newly tracked status
    if (profile.sessionsCount + 1 >= 1) {
      handleUnlockBadge('badge-1'); // Unlock first step clear
    }
    if (profile.totalFocusMinutes + loggedMinutes >= 50) {
      handleUnlockBadge('badge-3'); // Unlock Pioneer badge
    }

    if (completed) {
      setTimeout(() => {
        alert(`🎉 Excellent concentration study session! Because of your healthy Focus Score of ${focusScore}%, you've been awarded +${earnedBuddyPoints} Buddy Points! Keep accumulating points to purchase/discount subscriptions below! 🪙`);
      }, 250);
    }

    // exit Focus overlay
    setActiveSession(null);
    setActiveTab('insights'); // navigate straight to analytics to show them progress
  };

  const handleRedeemBuddyPoints = (deductCount: number) => {
    setProfile(prev => {
      if (!prev) return null;
      const current = prev.buddyPoints ?? 250;
      return {
        ...prev,
        buddyPoints: Math.max(0, current - deductCount),
      };
    });
  };

  const handleCancelSession = () => {
    setActiveSession(null);
  };

  // If no logged in profile, render Welcome Gate
  if (!profile) {
    return <WelcomeScreen onSignIn={handleSignIn} />;
  }

  const activeSubject = subjects.find(s => s.id === selectedSubjectId) || subjects[0];
  const cameraStatusLabel = focusCameraStatus === 'active' ? 'Camera active' : focusCameraStatus === 'error' ? 'Camera error' : focusCameraStatus === 'prompt' ? 'Camera permission needed' : 'Camera off';
  const cameraStatusDotClass = focusCameraStatus === 'active' ? 'bg-emerald-400' : focusCameraStatus === 'error' ? 'bg-rose-500' : 'bg-amber-400';

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col md:flex-row font-sans text-brand-dark">
      
      {/* 2. PERSISTENT LEFT SIDEBAR - Desktop layout */}
      <aside className="hidden md:flex flex-col justify-between w-64 bg-brand-primary border-r border-[#5A5A40]/15 shrink-0 sticky top-0 h-screen p-5 select-none z-30 text-brand-bg" id="desktop-sidebar-frame">
        <div className="space-y-8">
          {/* Main Title branding icon on top leftmost corner */}
          <div className="flex items-center gap-2">
            <div className="flex items-center justify-center text-brand-vibrant">
              <Eye size={22} strokeWidth={2.5} className="animate-pulse" />
            </div>
            <span className="font-sans font-extrabold text-[19px] tracking-tight text-white">
              Focus Buddy
            </span>
          </div>

          <button
            type="button"
            onClick={() => setAlarmMuted(prev => !prev)}
            className="w-full p-3 bg-white/10 border border-white/10 rounded-xl flex items-center justify-between text-left hover:bg-white/15 transition"
            title={alarmMuted ? 'Unmute focus alarm' : 'Mute focus alarm'}
            aria-label={alarmMuted ? 'Unmute focus alarm' : 'Mute focus alarm'}
          >
            <span className="flex items-center gap-2 text-xs font-bold text-brand-bg/90">
              <span className={`w-2.5 h-2.5 rounded-full ${cameraStatusDotClass}`} />
              {cameraStatusLabel}
            </span>
            {alarmMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>

          {/* User profile identifier chip */}
          <div className="p-3 bg-white/10 border border-white/10 rounded-xl flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-brand-vibrant flex items-center justify-center text-sm font-extrabold text-white">
              {profile.fullName.charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-black block truncate text-white">{profile.fullName}</span>
              <span className="text-[10px] text-brand-bg/70 block truncate mb-1">{profile.email}</span>
              <div className="text-[10px] bg-brand-vibrant text-white font-sans font-black uppercase tracking-wider rounded-md py-1 px-2 border border-white/10 flex items-center gap-1 shadow-sm w-max">
                🪙 {profile.buddyPoints ?? 250} Pts
              </div>
            </div>
          </div>

          {/* Core navigation suite items */}
          <nav className="space-y-1.5" id="desktop-navigation-items">
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`w-full py-3 px-4 rounded-xl text-xs font-bold flex items-center gap-3 transition-all duration-200 pointer-events-auto ${
                activeTab === 'dashboard'
                  ? 'bg-white/15 text-white shadow-sm font-black'
                  : 'text-brand-bg/70 hover:text-white hover:bg-white/5'
              }`}
            >
              <LayoutGrid size={16} />
              My Dashboard
            </button>

            <button
              onClick={() => setActiveTab('timer')}
              className={`w-full py-3 px-4 rounded-xl text-xs font-bold flex items-center gap-3 transition-all duration-200 pointer-events-auto ${
                activeTab === 'timer'
                  ? 'bg-white/15 text-white shadow-sm font-black'
                  : 'text-brand-bg/70 hover:text-white hover:bg-white/5'
              }`}
            >
              <Clock size={16} />
              Focus Timer
            </button>

            <button
              onClick={() => setActiveTab('decks')}
              className={`w-full py-3 px-4 rounded-xl text-xs font-bold flex items-center gap-3 transition-all duration-200 pointer-events-auto ${
                activeTab === 'decks'
                  ? 'bg-white/15 text-white shadow-sm font-black'
                  : 'text-brand-bg/70 hover:text-white hover:bg-white/5'
              }`}
            >
              <BookOpen size={16} />
              Study Decks
            </button>

            <button
              onClick={() => setActiveTab('insights')}
              className={`w-full py-3 px-4 rounded-xl text-xs font-bold flex items-center gap-3 transition-all duration-200 pointer-events-auto ${
                activeTab === 'insights'
                  ? 'bg-white/15 text-white shadow-sm font-black'
                  : 'text-brand-bg/70 hover:text-white hover:bg-white/5'
              }`}
            >
              <Award size={16} />
              Insights & Growth
            </button>

            <button
              onClick={() => setActiveTab('vault')}
              className={`w-full py-3 px-4 rounded-xl text-xs font-bold flex items-center gap-3 transition-all duration-200 pointer-events-auto ${
                activeTab === 'vault'
                  ? 'bg-white/15 text-white shadow-sm font-black'
                  : 'text-brand-bg/70 hover:text-white hover:bg-white/5'
              }`}
            >
              <FolderOpen size={16} />
              College Vault
            </button>

            <button
              onClick={() => setActiveTab('settings')}
              className={`w-full py-3 px-4 rounded-xl text-xs font-bold flex items-center gap-3 transition-all duration-200 pointer-events-auto ${
                activeTab === 'settings'
                  ? 'bg-white/15 text-white shadow-sm font-black'
                  : 'text-brand-bg/70 hover:text-white hover:bg-white/5'
              }`}
              id="desktop-settings-nav-button"
            >
              <SettingsIcon size={16} />
              App Settings
            </button>
          </nav>
        </div>

        {/* Desktop support info and Logout anchors */}
        <div className="space-y-4">
          <div className="text-[10px] bg-white/5 border border-white/10 rounded-lg p-3 text-brand-bg/80 font-medium">
            <div className="flex gap-1 items-center mb-1 font-bold text-brand-accent">
              <ShieldCheck size={12} />
              System Secured
            </div>
            Reducing mental distraction triggers optimizes memory retainment.
          </div>

          <button
            onClick={handleLogOut}
            className="w-full py-3 px-4 border border-white/10 hover:bg-rose-500/15 hover:text-rose-100 hover:border-transparent rounded-xl text-xs font-bold text-brand-bg/70 flex items-center gap-3 transition pointer-events-auto"
            id="desktop-logout-button"
          >
            <LogOut size={15} />
            Sign Out
          </button>
        </div>
      </aside>

      {/* 3. MOBILE HEADER BANNER */}
      <header className="flex md:hidden items-center justify-between p-4 bg-brand-primary border-b border-[#5A5A40]/15 select-none z-30 sticky top-0 text-white" id="mobile-top-header">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center text-brand-vibrant">
            <Eye size={20} strokeWidth={2.5} className="animate-pulse" />
          </div>
          <span className="font-sans font-extrabold text-base tracking-tight text-white">
            Focus Buddy
          </span>
        </div>

        <button
          onClick={handleLogOut}
          className="p-1.5 text-brand-bg/80 hover:text-rose-200 transition"
          title="Sign Out"
        >
          <LogOut size={16} />
        </button>

        <button
          type="button"
          onClick={() => setAlarmMuted(prev => !prev)}
          className="p-1.5 text-brand-bg/80 hover:text-white transition flex items-center gap-1.5"
          title={alarmMuted ? 'Unmute focus alarm' : 'Mute focus alarm'}
          aria-label={`${cameraStatusLabel}. ${alarmMuted ? 'Unmute focus alarm' : 'Mute focus alarm'}`}
        >
          <span className={`w-2.5 h-2.5 rounded-full ${cameraStatusDotClass}`} />
          {alarmMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>
      </header>

      {/* 4. MAIN CENTRAL INTERFACE PORT CO-ORDINATOR */}
      <main className="flex-1 max-w-[1240px] mx-auto w-full px-4 py-6 sm:px-8 sm:py-8 pb-24 md:pb-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            {activeTab === 'dashboard' && (
              <Dashboard
                subjects={subjects}
                tasks={tasks}
                totalFocusMinutes={profile.totalFocusMinutes}
                dailyGoal={profile.dailyGoalMinutes}
                profileName={profile.fullName}
                streakCount={profile.streak}
                buddySpecies={profile.buddySpecies || 'fox'}
                onAddTask={handleAddTask}
                onToggleTask={handleToggleTask}
                onDeleteTask={handleDeleteTask}
                onAddSubject={handleAddSubject}
                onTriggerQuickFocus={handleTriggerQuickFocus}
              />
            )}

            {activeTab === 'timer' && (
              <FocusTimer
                subjects={subjects}
                selectedSubjectId={selectedSubjectId}
                onSelectSubject={setSelectedSubjectId}
                onStartSession={handleStartSession}
                activeSession={activeSession}
                onCancelSession={handleCancelSession}
              />
            )}

            {activeTab === 'decks' && (
              <Flashcards
                subjects={subjects}
                decks={decks}
                onAddDeck={handleAddDeck}
                onUnlockBadge={handleUnlockBadge}
              />
            )}

            {activeTab === 'insights' && (
              <Insights
                badges={badges}
                subjects={subjects}
                sessionLogs={sessionLogs}
                totalFocusMinutes={profile.totalFocusMinutes}
                dailyGoal={profile.dailyGoalMinutes}
                buddyPoints={profile.buddyPoints ?? 250}
                onRedeemBuddyPoints={handleRedeemBuddyPoints}
              />
            )}

            {activeTab === 'vault' && (
              <VaultHub
                onSendToAI={(content, name) => {
                  setPresetAIFile({ content, name });
                }}
              />
            )}

            {activeTab === 'settings' && (
              <Settings
                profile={profile}
                onUpdateProfile={(updated) => {
                  setProfile(prev => {
                    if (!prev) return null;
                    return { ...prev, ...updated };
                  });
                }}
                subjectsCount={subjects.length}
                tasksCount={tasks.filter(t => !t.completed).length}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* 5. PERSISTENT NAVIGATION BAR - Touch friendly Mobile Aspect layout */}
      <nav className="flex md:hidden fixed bottom-0 left-0 right-0 bg-brand-primary border-t border-[#5A5A40]/15 justify-around items-center h-16 z-30 select-none px-4 shadow-lg pr-4 text-white" id="mobile-bottom-nav">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`flex flex-col items-center justify-center p-2 text-[10px] font-bold transition-all relative pointer-events-auto ${
            activeTab === 'dashboard' ? 'text-brand-vibrant' : 'text-brand-bg/60'
          }`}
        >
          <LayoutGrid size={18} />
          <span className="mt-1">Dashboard</span>
          {activeTab === 'dashboard' && (
            <span className="absolute bottom-1 w-1 h-1 rounded-full bg-brand-vibrant" />
          )}
        </button>

        <button
          onClick={() => setActiveTab('timer')}
          className={`flex flex-col items-center justify-center p-2 text-[10px] font-bold transition-all relative pointer-events-auto ${
            activeTab === 'timer' ? 'text-brand-vibrant' : 'text-brand-bg/60'
          }`}
        >
          <Clock size={18} />
          <span className="mt-1">Timer</span>
          {activeTab === 'timer' && (
            <span className="absolute bottom-1 w-1 h-1 rounded-full bg-brand-vibrant" />
          )}
        </button>

        <button
          onClick={() => setActiveTab('decks')}
          className={`flex flex-col items-center justify-center p-2 text-[10px] font-bold transition-all relative pointer-events-auto ${
            activeTab === 'decks' ? 'text-brand-vibrant' : 'text-brand-bg/60'
          }`}
        >
          <BookOpen size={18} />
          <span className="mt-1">Decks</span>
          {activeTab === 'decks' && (
            <span className="absolute bottom-1 w-1 h-1 rounded-full bg-brand-vibrant" />
          )}
        </button>

        <button
          onClick={() => setActiveTab('insights')}
          className={`flex flex-col items-center justify-center p-2 text-[10px] font-bold transition-all relative pointer-events-auto ${
            activeTab === 'insights' ? 'text-brand-vibrant' : 'text-brand-bg/60'
          }`}
        >
          <Award size={18} />
          <span className="mt-1">Insights</span>
          {activeTab === 'insights' && (
            <span className="absolute bottom-1 w-1 h-1 rounded-full bg-brand-vibrant" />
          )}
        </button>

        <button
          onClick={() => setActiveTab('vault')}
          className={`flex flex-col items-center justify-center p-2 text-[10px] font-bold transition-all relative pointer-events-auto ${
            activeTab === 'vault' ? 'text-brand-vibrant' : 'text-brand-bg/60'
          }`}
        >
          <FolderOpen size={18} />
          <span className="mt-1">Vault</span>
          {activeTab === 'vault' && (
            <span className="absolute bottom-1 w-1 h-1 rounded-full bg-brand-vibrant" />
          )}
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          className={`flex flex-col items-center justify-center p-2 text-[10px] font-bold transition-all relative pointer-events-auto ${
            activeTab === 'settings' ? 'text-brand-vibrant' : 'text-brand-bg/60'
          }`}
          id="mobile-settings-nav-button"
        >
          <SettingsIcon size={18} />
          <span className="mt-1">Settings</span>
          {activeTab === 'settings' && (
            <span className="absolute bottom-1 w-1 h-1 rounded-full bg-[#D4A373]" />
          )}
        </button>
      </nav>

      {/* Immersive Focus overlay room */}
      {activeSession && (
        <FocusMode
          totalSeconds={activeSession.totalSeconds}
          selectedSound={activeSession.sound}
          subject={activeSubject}
          tasks={tasks}
          onToggleTask={handleToggleTask}
          onFinishSession={handleFinishSession}
          onCancelSession={handleCancelSession}
        />
      )}

      {/* Floating Multi-Agent AI Doubt Solver Hub */}
      <AIDoubtSolver 
        subjects={subjects} 
        activeSubjectId={selectedSubjectId} 
        presetContext={presetAIFile}
        onClearPresetContext={() => setPresetAIFile(null)}
      />

      <div className="fixed right-4 bottom-20 md:bottom-5 w-[calc(100vw-2rem)] max-w-[360px] z-40">
        <AIFocusMonitor
          enabled={activeSession !== null}
          alarmMuted={alarmMuted}
          onAlarmMutedChange={setAlarmMuted}
          onCameraStatusChange={setFocusCameraStatus}
          onFocusEvent={(event) => {
            void api.createFocusEvent({
              eventType: event.eventType,
              durationMs: event.durationMs,
              earValue: event.earValue,
            }).catch((error) => {
              console.warn('Failed to sync focus event with API:', error);
            });
          }}
        />
      </div>
    </div>
  );
}
