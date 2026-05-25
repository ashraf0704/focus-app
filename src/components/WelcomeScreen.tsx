import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Eye, EyeOff, Sparkles, BookOpen, GraduationCap, Github, Apple, Grid } from 'lucide-react';

interface WelcomeScreenProps {
  onSignIn: (
    fullName: string,
    email: string,
    dailyGoal: number,
    password: string,
    isSignUp: boolean,
  ) => Promise<void> | void;
}

export default function WelcomeScreen({ onSignIn }: WelcomeScreenProps) {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('ashrafsk0704@gmail.com');
  const [fullName, setFullName] = useState('Ashraf S.');
  const [password, setPassword] = useState('••••••••');
  const [showPassword, setShowPassword] = useState(false);
  const [dailyGoal, setDailyGoal] = useState(25); // minutes
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || (isSignUp && !fullName)) {
      setErrorMsg('Please fill in all fields correctly.');
      return;
    }
    setErrorMsg('');
    try {
      await onSignIn(isSignUp ? fullName : '', email, dailyGoal, password, isSignUp);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Authentication failed.');
    }
  };

  const handleGoogleSignIn = () => {
    setErrorMsg('OAuth sign-in needs provider setup. Use email and password for now.');
  };

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col justify-between p-6 select-none relative overflow-hidden">
      {/* Dynamic ambient shapes to fit "Natural Tones" theme without clutter */}
      <div className="absolute top-[-20%] right-[-10%] w-[350px] h-[350px] rounded-full bg-[#CCD5AE]/20 blur-[80px] pointer-events-none" />
      <div className="absolute bottom-[-10%] left-[-15%] w-[400px] h-[400px] rounded-full bg-[#E9EDC9]/30 blur-[100px] pointer-events-none" />

      {/* Header Branding */}
      <div className="flex items-center gap-1.5 z-10">
        <div className="flex items-center justify-center text-brand-primary">
          <Eye size={22} strokeWidth={2.5} className="animate-pulse" id="brand-eye-icon" />
        </div>
        <span className="font-sans font-extrabold text-[20px] tracking-tight text-brand-primary">
          Focus Buddy
        </span>
      </div>

      {/* Main Content Area */}
      <div className="my-auto max-w-[420px] w-full mx-auto py-8 z-10">
        {/* Welcome Block */}
        <div className="flex flex-col items-center text-center combine-header-block mb-10">
          {/* Lavender App Icon Cover */}
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 20 }}
            className="w-20 h-20 rounded-2xl bg-brand-accent flex items-center justify-center shadow-sm mb-6 relative hover:scale-105 transition-transform duration-300"
            id="app-icon-container"
          >
            <div className="absolute w-12 h-12 rounded-xl bg-white/40 border border-white/60 flex items-center justify-center shadow-inner">
              <GraduationCap className="text-brand-primary" size={28} strokeWidth={2} />
            </div>
            <div className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-brand-vibrant animate-ping" />
            <div className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-brand-vibrant" />
          </motion.div>

          <h1 className="font-sans font-bold text-[32px] leading-10 tracking-tight text-brand-dark mb-2" id="welcome-title-text">
            {isSignUp ? 'Create Your Account' : 'Welcome Back'}
          </h1>
          <p className="font-sans text-[15px] leading-6 text-brand-muted max-w-[280px]" id="welcome-subtitle-text">
            {isSignUp 
              ? 'Start custom tailored learning schedules today.' 
              : 'Continue your focused learning journey.'}
          </p>
        </div>

        {/* Input Form Module */}
        <motion.form 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.4 }}
          onSubmit={handleAuthSubmit} 
          className="space-y-4"
          id="credentials-form"
        >
          {isSignUp && (
            <div className="relative group">
              <input
                id="sign-up-fullname"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full Name"
                className="w-full px-4 py-4 rounded-xl border border-brand-soft-border bg-white/80 backdrop-blur-sm shadow-sm text-sm focus:border-brand-primary focus:ring-1 focus:ring-brand-primary outline-none transition-all duration-300 group-hover:border-brand-muted/40"
                required
              />
            </div>
          )}

          <div className="relative group">
            <input
              id="sign-in-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address"
              className="w-full px-4 py-4 rounded-xl border border-brand-soft-border bg-white/80 backdrop-blur-sm shadow-sm text-sm focus:border-brand-primary focus:ring-1 focus:ring-brand-primary outline-none transition-all duration-300 group-hover:border-brand-muted/40"
              required
            />
          </div>

          <div className="relative group">
            <div className="flex items-center">
              <input
                id="sign-in-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full px-4 py-4 rounded-xl border border-brand-soft-border bg-white/80 backdrop-blur-sm shadow-sm text-sm pr-12 focus:border-brand-primary focus:ring-1 focus:ring-brand-primary outline-none transition-all duration-300 group-hover:border-brand-muted/40"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 p-1 text-brand-muted hover:text-brand-dark transition-colors focus:outline-none"
                id="password-visibility-toggle"
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <p className="text-rose-600 text-xs font-medium pl-1 animate-shake" id="form-error-message">
              {errorMsg}
            </p>
          )}

          {/* Helper Forgotten Anchor */}
          {!isSignUp && (
            <div className="flex justify-end pr-1">
              <button
                type="button"
                onClick={() => setShowForgotModal(true)}
                className="text-brand-primary hover:text-brand-vibrant text-sm font-semibold transition-colors focus:outline-none"
                id="forgot-password-link"
              >
                Forgot Password?
              </button>
            </div>
          )}

          {/* Action Call Trigger */}
          <button
            type="submit"
            className="w-full py-4 rounded-xl bg-brand-primary text-white font-semibold text-[15px] shadow-[0_4px_12px_rgba(90,90,64,0.15)] hover:opacity-95 active:scale-[0.98] transition-all duration-300 pointer-events-auto"
            id="auth-submit-button"
          >
            {isSignUp ? 'Create Account' : 'Sign In'}
          </button>
        </motion.form>

        {/* Brand Alternates Divider */}
        <div className="my-6 z-10 flex items-center justify-between" id="divider-row">
          <div className="w-1/3 border-b border-brand-soft-border h-px"></div>
          <span className="text-[10px] font-bold text-brand-muted/60 tracking-wider font-sans uppercase">
            Or continue with
          </span>
          <div className="w-1/3 border-b border-brand-soft-border h-px"></div>
        </div>

        {/* Google Simulated OAuth trigger and additional social options */}
        <div className="space-y-3 z-10">
          <button
            onClick={handleGoogleSignIn}
            className="w-full py-3.5 px-4 rounded-xl border border-brand-soft-border bg-white text-brand-dark hover:bg-brand-bg font-sans font-semibold text-sm shadow-sm flex items-center justify-center gap-2 transition-all duration-300 pointer-events-auto"
            id="google-signin-button"
          >
            <svg width="18" height="18" viewBox="0 0 18 18">
              <path
                fill="#4285F4"
                d="M17.64 9.2c0-.63-.06-1.25-.16-1.84H9v3.47h4.84c-.21 1.12-.84 2.07-1.79 2.7l2.78 2.16c1.63-1.5 2.57-3.71 2.57-6.23z"
              />
              <path
                fill="#34A853"
                d="M9 18c2.43 0 4.47-.8 5.96-2.2l-2.78-2.16c-.77.52-1.75.83-2.92.83-2.25 0-4.14-1.52-4.82-3.57L1.6 13.04C3.08 16 6.13 18 9 18z"
              />
              <path
                fill="#FBBC05"
                d="M4.18 11.08c-.17-.52-.27-1.07-.27-1.64s.1-1.12.27-1.64V5.64H1.47C.9 6.78.58 8.08.58 9.47s.32 2.69.89 3.83l2.71-2.22z"
              />
              <path
                fill="#EA4335"
                d="M9 3.6c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.47 1.05 11.43.5 9.17.5c-3.04 0-5.92 2-7.4 4.97l2.71 2.22C5.16 5.12 7.05 3.6 9 3.6z"
              />
            </svg>
            Sign in with Google
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setErrorMsg('Apple sign-in needs OAuth setup. Use email and password for now.')}
              className="py-2.5 px-3 rounded-xl border border-brand-soft-border bg-white text-brand-dark hover:bg-brand-bg font-sans font-semibold text-xs shadow-xs flex items-center justify-center gap-1.5 transition-all duration-300 pointer-events-auto"
              id="apple-signin-button"
              title="Sign in with Apple"
            >
              <Apple size={14} className="text-black fill-current" />
              Apple
            </button>

            <button
              type="button"
              onClick={() => setErrorMsg('GitHub sign-in needs OAuth setup. Use email and password for now.')}
              className="py-2.5 px-3 rounded-xl border border-brand-soft-border bg-white text-brand-dark hover:bg-[#F3F4F6] font-sans font-semibold text-xs shadow-xs flex items-center justify-center gap-1.5 transition-all duration-300 pointer-events-auto"
              id="github-signin-button"
              title="Sign in with GitHub"
            >
              <Github size={14} className="text-black" />
              GitHub
            </button>

            <button
              type="button"
              onClick={() => setErrorMsg('Microsoft sign-in needs OAuth setup. Use email and password for now.')}
              className="py-2.5 px-3 rounded-xl border border-brand-soft-border bg-white text-brand-dark hover:bg-brand-bg font-sans font-semibold text-xs shadow-xs flex items-center justify-center gap-1.5 transition-all duration-300 pointer-events-auto"
              id="microsoft-signin-button"
              title="Sign in with Microsoft"
            >
              <Grid size={13} className="text-sky-600 fill-current" />
              Microsoft
            </button>
          </div>
        </div>

        {/* Sign In / Sign Up Selector footer inline */}
        <div className="pt-6 text-center text-sm" id="auth-switch-footer">
          <span className="text-brand-muted">
            {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
          </span>
          <button
            onClick={() => setIsSignUp(!isSignUp)}
            className="text-brand-vibrant hover:text-brand-primary font-bold transition-all ml-1 duration-200 focus:outline-none"
            id="auth-mode-toggle"
          >
            {isSignUp ? 'Sign In' : 'Sign Up'}
          </button>
        </div>
      </div>

      {/* Footer copyright */}
      <div className="text-center font-sans text-[11px] text-brand-muted/70 tracking-tight mt-6 z-10 flex items-center justify-center gap-1.5">
        <span>© 2026 Focus Buddy. Crafted for Cognitive Clarity.</span>
      </div>

      {/* Password Reset Modal Mock */}
      {showForgotModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <motion.div 
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-lg border border-brand-soft-border"
          >
            <div className="flex items-center gap-2 text-brand-primary mb-4">
              <Sparkles size={20} />
              <h3 className="font-bold text-lg">Reset Password</h3>
            </div>
            <p className="text-sm text-brand-muted mb-4">
              We will send a password reset code to your registered email address. This mimics a live Cognito/OAuth directory environment.
            </p>
            <div className="space-y-4">
              <input
                type="email"
                placeholder="Enter email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-brand-soft-border text-sm focus:border-brand-primary focus:ring-1 focus:ring-brand-primary outline-none"
              />
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="px-4 py-2 text-sm text-brand-muted hover:text-brand-dark transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    alert(`Demo: Password reset instructions dispatched to ${email}`);
                    setShowForgotModal(false);
                  }}
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-brand-primary text-white hover:opacity-90 transition shadow-sm"
                >
                  Send Link
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
