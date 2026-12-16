import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  WifiOff,
  X,
} from 'lucide-react';
import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { BrandLogo } from '../components/BrandLogo';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useLanguage } from '../i18n';
import { apiFetch, checkPasswordRules, setAuthToken } from '../lib/api';
import type { AuthUser } from '../types';

const REMEMBER_USERNAME_KEY = 'halbeeg_remembered_username';

interface AuthPageProps {
  needsSetup: boolean;
  dbConfigured?: boolean;
  dbConnected?: boolean;
  dbError?: string | null;
  networkError?: string | null;
  onRetryConnection: () => void;
  onSetupCompleted: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthPage({
  needsSetup,
  dbConfigured = true,
  dbConnected = true,
  dbError = null,
  networkError = null,
  onRetryConnection,
  onSetupCompleted,
  onAuthenticated,
}: AuthPageProps) {
  const { t, lang } = useLanguage();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotStep, setForgotStep] = useState<'request' | 'reset'>('request');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotCode, setForgotCode] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotNotice, setForgotNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [setupSuccessMsg, setSetupSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(REMEMBER_USERNAME_KEY);
      if (saved) {
        setUsername(saved);
        setRememberMe(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const rules = checkPasswordRules(password);
  const forgotPwRules = checkPasswordRules(forgotNewPassword);

  const openForgotModal = () => {
    const initialEmail = username.includes('@') ? username.trim() : '';
    setForgotStep('request');
    setForgotEmail(initialEmail);
    setForgotCode('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setShowForgotPassword(false);
    setForgotError(null);
    setForgotNotice(null);
    setShowForgotModal(true);
  };

  const handleForgotSendCode = async (e: FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    setForgotNotice(null);

    const trimmedEmail = forgotEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      setForgotError(t('errInvalidGmail'));
      return;
    }

    setForgotBusy(true);
    try {
      await apiFetch<{ success: boolean; message?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: trimmedEmail, lang }),
      });
      setForgotNotice(t('codeSentMsg'));
      setForgotStep('reset');
    } catch (err) {
      setForgotError(err instanceof Error ? err.message : t('errAuthFailed'));
    } finally {
      setForgotBusy(false);
    }
  };

  const handleForgotResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setForgotError(null);

    const trimmedEmail = forgotEmail.trim();
    const trimmedCode = forgotCode.trim();
    if (!/^\d{6}$/.test(trimmedCode)) {
      setForgotError(t('errInvalidCode6'));
      return;
    }
    if (!forgotPwRules.minLength) {
      setForgotError(t('errPasswordMin8'));
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setForgotError(t('errPasswordMismatch'));
      return;
    }

    setForgotBusy(true);
    try {
      await apiFetch<{ success: boolean }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: trimmedEmail,
          code: trimmedCode,
          newPassword: forgotNewPassword,
          confirmPassword: forgotConfirmPassword,
        }),
      });
      setShowForgotModal(false);
      setUsername(trimmedEmail);
      setPassword('');
      setError(null);
      setSetupSuccessMsg(t('passwordResetSuccessMsg'));
    } catch (err) {
      setForgotError(err instanceof Error ? err.message : t('errAuthFailed'));
    } finally {
      setForgotBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSetupSuccessMsg(null);

    if (needsSetup) {
      if (!username.trim() || username.trim().length < 3) {
        setError(t('errUsernameMin3'));
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
        setError(t('errInvalidGmail'));
        return;
      }
      if (!rules.minLength) {
        setError(t('errPasswordMin8'));
        return;
      }
      if (password !== confirmPassword) {
        setError(t('errPasswordMismatch'));
        return;
      }
    } else {
      if (!username.trim() || !password) {
        setError(t('errEnterUserPass'));
        return;
      }
    }

    setSubmitting(true);
    try {
      if (needsSetup) {
        await apiFetch<{ setupComplete: boolean; username: string; message: string }>(
          '/api/auth/setup',
          {
            method: 'POST',
            body: JSON.stringify({
              username: username.trim(),
              email: email.trim(),
              fullName: fullName.trim() || 'Administrator',
              password,
              confirmPassword,
            }),
          }
        );

        setEmail('');
        setPassword('');
        setConfirmPassword('');
        setShowPassword(false);
        setShowConfirmPassword(false);
        setSetupSuccessMsg(t('setupSuccessRedirect'));
        onSetupCompleted();
      } else {
        const result = await apiFetch<{
          authenticated: boolean;
          token: string;
          user: AuthUser;
        }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username: username.trim(), password }),
        });

        try {
          if (rememberMe) {
            window.localStorage.setItem(REMEMBER_USERNAME_KEY, username.trim());
          } else {
            window.localStorage.removeItem(REMEMBER_USERNAME_KEY);
          }
        } catch {
          // Ignore storage access errors
        }

        if (result.token) {
          setAuthToken(result.token);
        }
        onAuthenticated(result.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errAuthFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-white lg:grid lg:grid-cols-12">
      {/* Desktop Left Route Showcase Panel */}
      <aside className="relative hidden overflow-hidden bg-[#064E3B] px-10 py-10 text-white lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:rounded-r-[32px] xl:px-12 xl:py-12">
        {/* Winding Dashed Cargo Route SVG */}
        <svg
          aria-hidden="true"
          viewBox="0 0 420 620"
          fill="none"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <path
            d="M 52 575 C 48 485, 195 450, 210 385 C 225 320, 128 285, 148 220 C 168 158, 285 155, 368 118"
            stroke="rgba(255,255,255,0.34)"
            strokeWidth="2.5"
            strokeDasharray="6 8"
            strokeLinecap="round"
          />
          {/* Top-right destination gold ring */}
          <circle cx="368" cy="118" r="8" stroke="#FBBF24" strokeWidth="2.5" fill="none" />
          {/* Route intermediate waypoints */}
          <circle cx="242" cy="176" r="4.5" fill="#FFFFFF" />
          <circle cx="212" cy="382" r="4.5" fill="#FFFFFF" />
          {/* Bottom-left origin gold dot */}
          <circle cx="52" cy="575" r="6" fill="#FBBF24" />
        </svg>

        {/* Top Brand + Headline */}
        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <BrandLogo size={38} variant="dark" />
            <div>
              <div className="text-lg font-bold tracking-wider text-white leading-tight">
                HALBEEG
              </div>
              <div className="text-[10px] font-bold tracking-[0.26em] text-[#FBBF24]">CARGO</div>
            </div>
          </div>

          <h1 className="mt-10 text-4xl font-bold leading-[1.12] tracking-tight text-white xl:text-[42px]">
            {t('loginRouteLine1')}
            <br />
            <span className="text-[#FBBF24]">{t('loginRouteLine2')}</span>
          </h1>
        </div>

        {/* Route Milestone Callout Chips along the curve */}
        <div className="relative z-10 my-auto flex flex-col gap-16 py-10">
          <div className="ml-16 inline-flex w-fit items-center gap-2.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#064E3B] shadow-lg shadow-emerald-950/25">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#059669]" />
            <span>{t('loginRouteBadgeActive')}</span>
          </div>

          <div className="ml-6 inline-flex w-fit items-center gap-2.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#064E3B] shadow-lg shadow-emerald-950/25">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#FBBF24]" />
            <span>{t('loginRouteBadgeDelivered')}</span>
          </div>
        </div>

        {/* Footer Note */}
        <p className="relative z-10 pl-10 text-xs text-emerald-100/70">{t('onlineMongoFooter')}</p>
      </aside>

      {/* Mobile Sticky Brand Header (stays visible while keyboard is open) */}
      <div className="sticky top-0 z-30 bg-[#064E3B] px-6 pb-3 pt-[max(1.25rem,env(safe-area-inset-top))] text-white lg:hidden">
        <div className="mx-auto flex w-full max-w-md items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BrandLogo size={36} variant="dark" />
            <div>
              <div className="text-base font-bold tracking-wider text-white leading-tight">
                HALBEEG
              </div>
              <div className="text-[10px] font-bold tracking-[0.25em] text-[#FBBF24]">CARGO</div>
            </div>
          </div>
          <LanguageSwitcher variant="dark" />
        </div>
      </div>

      {/* Mobile Seamless Curved Route Banner */}
      <header className="relative flex min-h-[max(29svh,220px)] flex-col justify-center overflow-hidden rounded-b-[32px] bg-[#064E3B] px-6 pb-10 pt-4 text-white lg:hidden">
        <svg
          aria-hidden="true"
          viewBox="0 0 390 240"
          fill="none"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <path
            d="M 142 208 C 198 182, 274 170, 256 122 C 240 80, 206 64, 242 38 C 272 16, 314 24, 352 14"
            stroke="rgba(255,255,255,0.34)"
            strokeWidth="2.2"
            strokeDasharray="5 7"
            strokeLinecap="round"
          />
          <circle cx="352" cy="14" r="6.5" stroke="#FBBF24" strokeWidth="2.2" fill="none" />
          <circle cx="240" cy="40" r="4" fill="#FFFFFF" />
          <circle cx="256" cy="124" r="4" fill="#FFFFFF" />
          <circle cx="142" cy="208" r="5" fill="#FBBF24" />
        </svg>

        <div className="relative z-10 mx-auto w-full max-w-md py-4">
          <h1 className="text-[30px] font-bold leading-[1.12] tracking-tight text-white">
            {t('loginRouteLine1')}
            <br />
            <span className="text-[#FBBF24]">{t('loginRouteLine2')}</span>
          </h1>
        </div>
      </header>

      {/* Main White Authentication Area */}
      <main className="flex flex-1 flex-col bg-white px-5 pb-8 pt-6 sm:px-8 lg:col-span-7 lg:justify-between lg:px-14 lg:py-8">
        {/* Desktop Top Utility Bar */}
        <div className="hidden w-full items-center justify-end lg:flex">
          <LanguageSwitcher variant="light" />
        </div>

        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-start pt-1 lg:justify-center lg:pt-0">
          {networkError ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <WifiOff className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{t('networkUnavailableTitle')}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    {t('networkUnavailableDesc')}
                  </p>
                </div>
              </div>

              <div className="break-words rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-700">
                {networkError}
              </div>

              <button
                type="button"
                onClick={onRetryConnection}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#064E3B] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#059669]"
              >
                <RefreshCw className="h-4 w-4" />
                <span>{t('retry')}</span>
              </button>
            </div>
          ) : !dbConnected ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <Database className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{t('dbUnavailableTitle')}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    {dbConfigured ? t('dbConnErrorDesc') : t('dbNotConfiguredDesc')}
                  </p>
                </div>
              </div>

              {dbError && (
                <div className="break-words rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 font-mono text-xs text-red-800">
                  {dbError}
                </div>
              )}

              <button
                type="button"
                onClick={onRetryConnection}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#064E3B] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#059669]"
              >
                <RefreshCw className="h-4 w-4" />
                <span>{t('retry')}</span>
              </button>
            </div>
          ) : (
            <>
              <div className="mb-6">
                {!needsSetup && (
                  <p className="hidden text-[11px] font-bold uppercase tracking-[0.14em] text-[#059669] lg:block">
                    {t('loginWelcomeEyebrow')}
                  </p>
                )}
                <h2 className="mt-1 text-[28px] font-bold tracking-tight text-slate-900 sm:text-[32px]">
                  {needsSetup ? t('authCreateAdminTitle') : t('loginSignInTitleShort')}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-slate-500">
                  {needsSetup ? t('authCreateAdminDesc') : t('loginSignInSubShort')}
                </p>
              </div>

              {setupSuccessMsg && (
                <div
                  role="status"
                  className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-900"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{setupSuccessMsg}</span>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {needsSetup && (
                  <>
                    <div>
                      <label
                        htmlFor="fullName"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        {t('fullNameLabel')}
                      </label>
                      <input
                        id="fullName"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={t('fullNamePlaceholder')}
                        autoComplete="name"
                        className="mt-1.5 min-h-[48px] w-full scroll-mt-24 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-[#064E3B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#064E3B]/15 sm:text-sm"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="setupEmail"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        {t('emailLabel')} *
                      </label>
                      <input
                        id="setupEmail"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={t('emailPlaceholder')}
                        autoComplete="email"
                        autoCapitalize="none"
                        autoCorrect="off"
                        className="mt-1.5 min-h-[48px] w-full scroll-mt-24 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-[#064E3B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#064E3B]/15 sm:text-sm"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label htmlFor="username" className="block text-xs font-semibold text-slate-700">
                    {needsSetup ? t('usernameLabel') : t('loginIdentifierLabel')}
                  </label>
                  <input
                    id="username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={
                      needsSetup ? t('usernamePlaceholder') : t('loginIdentifierPlaceholder')
                    }
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    required
                    className="mt-1.5 min-h-[48px] w-full scroll-mt-24 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-[#064E3B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#064E3B]/15 sm:text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="password" className="block text-xs font-semibold text-slate-700">
                    {t('passwordLabel')}
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete={needsSetup ? 'new-password' : 'current-password'}
                      required
                      className="min-h-[48px] w-full scroll-mt-24 rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3.5 pr-12 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-[#064E3B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#064E3B]/15 sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-700"
                      aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {!needsSetup && (
                  <div className="flex items-center justify-between pt-0.5 text-xs">
                    <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-slate-600 select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-[#064E3B] accent-[#064E3B] focus:ring-[#059669]"
                      />
                      <span>{t('loginRememberMe')}</span>
                    </label>

                    <button
                      type="button"
                      onClick={openForgotModal}
                      className="min-h-[36px] px-1 font-semibold text-[#059669] transition-colors hover:text-[#064E3B] hover:underline"
                    >
                      {t('loginForgotPassword')}
                    </button>
                  </div>
                )}

                {needsSetup && (
                  <>
                    <div>
                      <label
                        htmlFor="confirmPassword"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        {t('confirmPasswordLabel')}
                      </label>
                      <div className="relative mt-1.5">
                        <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="confirmPassword"
                          type={showConfirmPassword ? 'text' : 'password'}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="••••••••"
                          autoComplete="new-password"
                          required
                          className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-12 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-[#064E3B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#064E3B]/15 sm:text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          className="absolute right-1 top-1/2 flex min-h-[42px] min-w-[42px] -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-800"
                          aria-label={
                            showConfirmPassword ? t('hidePassword') : t('showPassword')
                          }
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <ShieldCheck className="h-4 w-4 text-[#059669]" />
                        <span>{t('passwordReqTitle')}</span>
                      </div>
                      <div
                        className={`flex items-center gap-1.5 text-xs ${
                          rules.minLength ? 'font-medium text-emerald-700' : 'text-slate-600'
                        }`}
                      >
                        <Check
                          className={`h-3.5 w-3.5 shrink-0 ${
                            rules.minLength ? 'text-emerald-600' : 'text-slate-300'
                          }`}
                        />
                        <span>{t('passwordReqMin8')}</span>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                        {t('passwordReqEasyNote')}
                      </p>
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#064E3B] px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-emerald-950/15 transition-all hover:bg-[#059669] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#064E3B] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin text-[#FBBF24]" />}
                  <span>
                    {submitting
                      ? needsSetup
                        ? t('creatingAccount')
                        : t('signingIn')
                      : needsSetup
                      ? t('createAdminBtn')
                      : t('loginSignInTitleShort')}
                  </span>
                  {!submitting && <ArrowRight className="h-4 w-4 text-[#FBBF24]" />}
                </button>
              </form>
            </>
          )}

          {/* Dedicated Install App Button on Login Screen */}
          <div className="mt-5">
            <PWAInstallButton variant="login" />
          </div>

          <p className="mt-5 text-center text-xs text-slate-400 lg:hidden">
            {t('onlineMongoFooter')}
          </p>
        </div>

        <div className="hidden lg:block" />
      </main>

      {/* Forgot Password 2-Step Verification Modal */}
      {showForgotModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !forgotBusy && setShowForgotModal(false)}
        >
          <div
            className="pb-safe animate-sheet-up max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:max-w-md sm:rounded-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden" />
            <div className="flex items-center justify-between border-b border-slate-200 pb-3.5">
              <div className="flex items-center gap-2">
                {forgotStep === 'request' ? (
                  <Mail className="h-5 w-5 text-[#059669]" />
                ) : (
                  <KeyRound className="h-5 w-5 text-[#059669]" />
                )}
                <h3 className="text-base font-semibold text-slate-900">{t('loginForgotTitle')}</h3>
              </div>
              <button
                type="button"
                disabled={forgotBusy}
                onClick={() => setShowForgotModal(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                aria-label={t('close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {forgotNotice && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs leading-relaxed text-emerald-900"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{forgotNotice}</span>
              </div>
            )}

            {forgotError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{forgotError}</span>
              </div>
            )}

            {forgotStep === 'request' ? (
              <form onSubmit={handleForgotSendCode} className="mt-4 space-y-4" noValidate>
                <p className="text-sm leading-relaxed text-slate-600">{t('forgotEnterGmailDesc')}</p>

                <div>
                  <label
                    htmlFor="forgotEmail"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {t('emailLabel')} *
                  </label>
                  <input
                    id="forgotEmail"
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder={t('emailPlaceholder')}
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-[#064E3B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#064E3B]/15 sm:text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={forgotBusy}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#064E3B] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#059669] disabled:opacity-60 sm:min-h-[44px]"
                >
                  {forgotBusy && <Loader2 className="h-4 w-4 animate-spin text-[#FBBF24]" />}
                  <span>{forgotBusy ? t('sendingCode') : t('sendCodeBtn')}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleForgotResetPassword} className="mt-4 space-y-4" noValidate>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                  <span className="truncate font-medium text-slate-700">{forgotEmail.trim()}</span>
                  <button
                    type="button"
                    disabled={forgotBusy}
                    onClick={() => {
                      setForgotStep('request');
                      setForgotError(null);
                    }}
                    className="shrink-0 font-semibold text-[#059669] hover:text-[#064E3B] hover:underline"
                  >
                    {t('useAnotherGmail')}
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="forgotCode"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {t('verificationCodeLabel')} *
                  </label>
                  <input
                    id="forgotCode"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={forgotCode}
                    onChange={(e) => setForgotCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder={t('verificationCodePlaceholder')}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.35em] text-slate-900 transition-colors placeholder:text-slate-400 focus:border-[#064E3B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#064E3B]/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="forgotNewPassword"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {t('newPasswordLabel')}
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="forgotNewPassword"
                      type={showForgotPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={forgotNewPassword}
                      onChange={(e) => setForgotNewPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3.5 pr-12 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-[#064E3B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#064E3B]/15 sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowForgotPassword((prev) => !prev)}
                      className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-700"
                      aria-label={showForgotPassword ? t('hidePassword') : t('showPassword')}
                    >
                      {showForgotPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="forgotConfirmPassword"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {t('confirmNewPasswordLabel')}
                  </label>
                  <input
                    id="forgotConfirmPassword"
                    type={showForgotPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={forgotConfirmPassword}
                    onChange={(e) => setForgotConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-[#064E3B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#064E3B]/15 sm:text-sm"
                  />
                </div>

                <p className="text-[11px] text-slate-500">{t('passwordReqMin8')}</p>

                <button
                  type="submit"
                  disabled={forgotBusy}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#064E3B] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#059669] disabled:opacity-60 sm:min-h-[44px]"
                >
                  {forgotBusy && <Loader2 className="h-4 w-4 animate-spin text-[#FBBF24]" />}
                  <span>{forgotBusy ? t('resettingPassword') : t('resetPasswordBtn')}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
