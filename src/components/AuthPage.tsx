import React, { useState, useEffect } from 'react';
import { 
  FolderLock, 
  Eye, 
  EyeOff, 
  X, 
  Lock, 
  ShieldCheck, 
  CheckCircle2,
  HardDrive,
  FolderKanban,
  History
} from 'lucide-react';
import { StudentUser } from '../types';
import { authApi } from '../api';

interface AuthPageProps {
  onLogin: (user: StudentUser) => void;
  onRegister: (newUser: StudentUser) => void;
  initialResetToken?: string | null;
  onResetTokenHandled?: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  onLogin,
  onRegister,
  initialResetToken,
  onResetTokenHandled,
}) => {
  const [emailOrStudentId, setEmailOrStudentId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);

  // Forgot / Reset Password modal states
  const [isForgotOpen, setIsForgotOpen] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotSentMsg, setForgotSentMsg] = useState<string | null>(null);

  const [isResetOpen, setIsResetOpen] = useState(Boolean(initialResetToken));
  const [resetTokenInput, setResetTokenInput] = useState(initialResetToken || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialResetToken) {
      setResetTokenInput(initialResetToken);
      setIsResetOpen(true);
    }
  }, [initialResetToken]);

  // Register form fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [degreeProgram, setDegreeProgram] = useState('BS Information Technology');
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [academicYear, setAcademicYear] = useState('1st Year - Freshman');
  const [regError, setRegError] = useState<string | null>(null);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailOrStudentId.trim()) {
      setErrorMessage('Please enter your student email or ID number.');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    setErrorMessage(null);
    setIsLoading(true);

    try {
      const user = await authApi.login({
        login: emailOrStudentId.trim(),
        password: password,
      });
      onLogin(user);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Invalid student credentials. Please verify your ID/email and password.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotIdentifier.trim()) {
      setForgotError('Please enter your student email address or Student ID.');
      return;
    }
    setForgotError(null);
    setForgotSentMsg(null);
    setForgotLoading(true);
    try {
      const res = await authApi.forgotPassword(forgotIdentifier.trim());
      setForgotSentMsg(res.detail);
    } catch (err: any) {
      setForgotError(err?.message || 'Unable to process password reset request.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTokenInput.trim()) {
      setResetError('Reset token is required.');
      return;
    }
    if (newPassword.length < 8) {
      setResetError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setResetError('Passwords do not match.');
      return;
    }

    setResetError(null);
    setResetLoading(true);
    try {
      const res = await authApi.resetPassword({
        token: resetTokenInput.trim(),
        newPassword,
        confirmPassword: confirmNewPassword,
      });
      setNewPassword('');
      setConfirmNewPassword('');
      setResetTokenInput('');
      setResetSuccessMsg(
        res.detail || 'Your password has been updated successfully. You can now sign in with your new password.'
      );
      setSuccessMessage(
        res.detail || 'Your password has been updated successfully. You can now sign in with your new password.'
      );
      onResetTokenHandled?.();
    } catch (err: any) {
      setResetError(err?.message || 'Failed to reset password. The link may have expired.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim() || !registerEmail.trim() || !studentId.trim() || !registerPassword) {
      setRegError('Please complete all required fields.');
      return;
    }

    if (registerPassword.length < 8) {
      setRegError('Password must be at least 8 characters long.');
      return;
    }

    setRegError(null);
    setIsRegistering(true);

    try {
      const newUser = await authApi.register({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: registerEmail.trim(),
        password: registerPassword,
        studentId: studentId.trim().toUpperCase(),
        degreeProgram,
        academicYear,
      });
      onRegister(newUser);
      setIsRegisterOpen(false);
    } catch (err: any) {
      setRegError(err?.message || 'Registration failed. Please review your details and try again.');
    } finally {
      setIsRegistering(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row font-sans text-slate-900 antialiased selection:bg-indigo-500/20">
      
      {/* Left Column (60%): VaultHub Brand Showcase Panel */}
      <section className="relative lg:w-[60%] bg-gradient-to-br from-slate-950 via-indigo-950 to-indigo-900 text-white flex flex-col justify-between px-6 sm:px-10 lg:px-14 xl:px-20 py-10 lg:py-14 overflow-hidden">
        
        {/* Subtle decorative background accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-indigo-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 right-0 w-[28rem] h-[28rem] rounded-full bg-sky-500/15 blur-3xl"
        />

        {/* Top Brand Lockup */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 flex items-center justify-center shadow-lg shadow-indigo-950/40">
            <FolderLock className="w-6 h-6" />
          </div>
          <div>
            <span className="text-2xl font-extrabold tracking-tight text-white">
              Vault<span className="text-indigo-300">Hub</span>
            </span>
            <p className="text-[11px] uppercase tracking-widest text-indigo-200/70 font-semibold">
              Student Document Vault
            </p>
          </div>
        </div>

        {/* Center Hero Copy & Feature Highlights */}
        <div className="relative z-10 my-10 lg:my-0 space-y-8 max-w-2xl">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-medium text-indigo-100">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Encrypted Academic Records Management</span>
            </div>
            <h1 className="text-3xl sm:text-4xl xl:text-5xl font-extrabold tracking-tight leading-tight text-white">
              Your academic credentials, protected and ready anywhere.
            </h1>
            <p className="text-base sm:text-lg text-indigo-100/80 leading-relaxed max-w-xl">
              VaultHub helps students securely store, organize, and access transcripts, certificates, IDs, and clearances in one encrypted vault.
            </p>
          </div>

          {/* Feature Highlight Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="p-4 rounded-2xl bg-white/[0.06] border border-white/10 backdrop-blur-xs space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>AES-256-GCM Encryption</span>
              </div>
              <p className="text-xs text-indigo-100/70 leading-relaxed">
                Every file is encrypted at rest and verified with SHA-256 tamper protection.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.06] border border-white/10 backdrop-blur-xs space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <FolderKanban className="w-4 h-4 text-sky-400 shrink-0" />
                <span>Structured Folders</span>
              </div>
              <p className="text-xs text-indigo-100/70 leading-relaxed">
                Keep transcripts, certificates, resumes, IDs, and clearances neatly categorized.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.06] border border-white/10 backdrop-blur-xs space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <HardDrive className="w-4 h-4 text-indigo-300 shrink-0" />
                <span>500 MB Free Tier</span>
              </div>
              <p className="text-xs text-indigo-100/70 leading-relaxed">
                Start with 500 MB free and expand anytime up to 5 GB as your portfolio grows.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.06] border border-white/10 backdrop-blur-xs space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <History className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Security Audit Trail</span>
              </div>
              <p className="text-xs text-indigo-100/70 leading-relaxed">
                Full visibility over sign-ins, uploads, downloads, and account updates.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Subtle Footer */}
        <div className="relative z-10 text-xs text-indigo-200/60 flex items-center justify-between pt-4 border-t border-white/10">
          <span>VaultHub Student Document Vault</span>
          <span>PBKDF2-SHA256 &middot; AES-256-GCM</span>
        </div>
      </section>

      {/* Right Column (40%): Login & Sign Up Section */}
      <section className="lg:w-[40%] bg-slate-50 flex items-center justify-center px-6 py-10 sm:px-10 lg:px-12">
        <div className="w-full max-w-[440px]">
          
          {/* Elevated Login Card */}
          <div className="bg-white p-7 sm:p-8 rounded-2xl shadow-xl shadow-slate-200/80 border border-slate-200/90 space-y-5">
            
            <div className="space-y-1">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Sign in to VaultHub
              </h2>
              <p className="text-sm text-slate-500">
                Enter your student credentials to access your vault.
              </p>
            </div>

            {successMessage && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>{successMessage}</span>
              </div>
            )}

            {errorMessage && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-start gap-2">
                <X className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              
              {/* 1st Input: Email or Student ID */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Email address or Student ID
                </label>
                <input
                  type="text"
                  required
                  value={emailOrStudentId}
                  onChange={(e) => {
                    setEmailOrStudentId(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  className="w-full px-4 py-3.5 text-sm text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-600 focus:ring-3 focus:ring-indigo-600/10 transition-all"
                />
              </div>

              {/* 2nd Input: Password */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-4 py-3.5 pr-11 text-sm text-slate-900 bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-600 focus:ring-3 focus:ring-indigo-600/10 transition-all font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Primary Action Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 disabled:opacity-60 text-white font-bold text-base rounded-xl transition-all shadow-sm hover:shadow active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  'Log In'
                )}
              </button>

              {/* Forgotten Password Text Link */}
              <div className="text-center pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setForgotError(null);
                    setForgotSentMsg(null);
                    setForgotIdentifier(emailOrStudentId);
                    setIsForgotOpen(true);
                  }}
                  className="text-sm text-indigo-600 hover:text-indigo-800 font-medium hover:underline transition-colors cursor-pointer"
                >
                  Forgotten password?
                </button>
              </div>

              {/* Divider */}
              <div className="relative py-1">
                <div className="border-b border-slate-200" />
              </div>

              {/* Secondary Action Button: Create new account */}
              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setRegError(null);
                    setShowRegisterPassword(false);
                    setIsRegisterOpen(true);
                  }}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-sm sm:text-base rounded-xl transition-all shadow-xs hover:shadow active:scale-[0.99] cursor-pointer"
                >
                  Create new account
                </button>
              </div>

            </form>

          </div>

        </div>
      </section>

      {/* Registration Dialog Modal */}
      {isRegisterOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            
            {/* Modal Header: Title, subtitle, close button */}
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between shrink-0">
              <div>
                <h2 className="text-2xl font-bold text-slate-900 leading-tight">
                  Sign Up
                </h2>
                <p className="text-slate-500 text-xs mt-0.5">
                  It's quick and easy. Get your 500 MB secure academic vault.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowRegisterPassword(false);
                  setIsRegisterOpen(false);
                }}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleRegisterSubmit} className="p-5 space-y-3.5 text-xs overflow-y-auto flex-1">
              
              {regError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700">
                  {regError}
                </div>
              )}

              {/* Side-by-side First name and Surname */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <input
                    type="text"
                    required
                    placeholder="First name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <input
                    type="text"
                    required
                    placeholder="Surname"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>

              {/* Student ID */}
              <div>
                <input
                  type="text"
                  required
                  placeholder="Student ID number"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-600 font-mono"
                />
              </div>

              {/* University Email */}
              <div>
                <input
                  type="email"
                  required
                  placeholder="Institutional email address"
                  value={registerEmail}
                  onChange={(e) => setRegisterEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-600"
                />
              </div>

              {/* Password */}
              <div className="relative">
                <input
                  type={showRegisterPassword ? 'text' : 'password'}
                  required
                  placeholder="New password"
                  value={registerPassword}
                  onChange={(e) => setRegisterPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 pr-10 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-600 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowRegisterPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                  title={showRegisterPassword ? 'Hide password' : 'Show password'}
                  aria-label={showRegisterPassword ? 'Hide password' : 'Show password'}
                >
                  {showRegisterPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {/* Degree Program & Year Level Dropdowns */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Academic Program</label>
                  <select
                    value={degreeProgram}
                    onChange={(e) => setDegreeProgram(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none cursor-pointer text-slate-800"
                  >
                    <option value="BS Information Technology">BS Information Tech</option>
                    <option value="BS Computer Science">BS Computer Science</option>
                    <option value="BS Computer Engineering">BS Computer Eng</option>
                    <option value="BS Information Systems">BS Information Systems</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Year Level</label>
                  <select
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none cursor-pointer text-slate-800"
                  >
                    <option value="1st Year - Freshman">1st Year (Freshman)</option>
                    <option value="2nd Year - Sophomore">2nd Year (Sophomore)</option>
                    <option value="3rd Year - Junior">3rd Year (Junior)</option>
                    <option value="4th Year - Senior">4th Year (Senior)</option>
                  </select>
                </div>
              </div>

              {/* Terms and Privacy policy notice */}
              <p className="text-[11px] text-slate-500 leading-relaxed pt-1">
                By clicking Sign Up, you agree to VaultHub's Academic Data Security Terms and AES-256 Storage Policy.
              </p>

              {/* Centered Sign Up Button in Emerald */}
              <div className="text-center pt-2 pb-1">
                <button
                  type="submit"
                  disabled={isRegistering}
                  className="px-10 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-60 text-white font-bold text-sm rounded-xl transition-all shadow-xs hover:shadow cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  {isRegistering ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Creating vault...</span>
                    </>
                  ) : (
                    'Sign Up'
                  )}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* Forgot Password Request Modal */}
      {isForgotOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900 leading-tight">
                  Reset Your Password
                </h2>
                <p className="text-slate-500 text-xs mt-0.5">
                  Enter your student email or Student ID to receive a single-use reset link.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsForgotOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleForgotSubmit} className="p-5 space-y-3.5 text-xs">
              {forgotError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700">
                  {forgotError}
                </div>
              )}

              {forgotSentMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 space-y-2">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                    <span>{forgotSentMsg}</span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Student Email or Student ID
                </label>
                <input
                  type="text"
                  required
                  placeholder="Enter your email or Student ID"
                  value={forgotIdentifier}
                  onChange={(e) => setForgotIdentifier(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsForgotOpen(false);
                    setResetError(null);
                    setIsResetOpen(true);
                  }}
                  className="text-xs text-indigo-600 hover:text-indigo-800 font-medium hover:underline cursor-pointer"
                >
                  Already have a reset token?
                </button>
                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-xs rounded-xl transition-all cursor-pointer"
                >
                  {forgotLoading ? 'Sending...' : 'Send Reset Link'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Set New Password Modal */}
      {isResetOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            {resetSuccessMsg ? (
              <div className="p-6 text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold text-slate-900">
                    Password Updated Successfully
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {resetSuccessMsg}
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResetSuccessMsg(null);
                      setIsResetOpen(false);
                      onResetTokenHandled?.();
                    }}
                    className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl transition-all shadow-xs cursor-pointer"
                  >
                    Continue to Log In
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900 leading-tight">
                      Set New Password
                    </h2>
                    <p className="text-slate-500 text-xs mt-0.5">
                      Enter and confirm your new password (at least 8 characters).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsResetOpen(false);
                      setResetSuccessMsg(null);
                      onResetTokenHandled?.();
                    }}
                    className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleResetPasswordSubmit} className="p-5 space-y-3.5 text-xs">
                  {resetError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700">
                      {resetError}
                    </div>
                  )}

                  {!initialResetToken && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Reset Token
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Paste your reset token"
                        value={resetTokenInput}
                        onChange={(e) => setResetTokenInput(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-600 font-mono"
                      />
                    </div>
                  )}

                  <div className="relative">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      New Password
                    </label>
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      placeholder="Enter new password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 pr-10 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-600 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3 top-7 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                      title={showNewPassword ? 'Hide password' : 'Show password'}
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Confirm New Password
                    </label>
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      placeholder="Re-enter new password"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-600 font-mono"
                    />
                  </div>

                  <div className="pt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsResetOpen(false);
                        setResetSuccessMsg(null);
                        onResetTokenHandled?.();
                      }}
                      className="px-4 py-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={resetLoading}
                      className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs rounded-xl transition-all cursor-pointer"
                    >
                      {resetLoading ? 'Updating...' : 'Update Password'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* Sign Up Modal Dialog */}

    </div>
  );
};
