import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { FormEvent } from 'react';
import { useState } from 'react';
import { BrandLogo } from '../components/BrandLogo';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useLanguage } from '../i18n';
import { apiFetch, checkPasswordRules, setAuthToken } from '../lib/api';
import type { AuthUser } from '../types';

interface AuthPageProps {
  needsSetup: boolean;
  dbConfigured?: boolean;
  dbConnected?: boolean;
  dbError?: string | null;
  onRetryConnection: () => void;
  onSetupCompleted: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthPage({
  needsSetup,
  dbConfigured = true,
  dbConnected = true,
  dbError = null,
  onRetryConnection,
  onSetupCompleted,
  onAuthenticated,
}: AuthPageProps) {
  const { t } = useLanguage();
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [setupSuccessMsg, setSetupSuccessMsg] = useState<string | null>(null);

  const rules = checkPasswordRules(password);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSetupSuccessMsg(null);

    if (needsSetup) {
      if (!username.trim() || username.trim().length < 3) {
        setError(t('errUsernameMin3'));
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
              fullName: fullName.trim() || 'Administrator',
              password,
              confirmPassword,
            }),
          }
        );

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
    <div className="flex min-h-screen flex-col bg-[#F3FAF7] lg:grid lg:grid-cols-12">
      {/* Desktop Showcase Panel */}
      <aside className="relative hidden overflow-hidden bg-[#064E3B] px-10 py-12 text-white lg:col-span-5 lg:flex lg:flex-col lg:justify-between xl:px-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-[#059669]/35 blur-3xl"
        />

        {/* Brand Lockup */}
        <div className="relative z-10 flex items-center gap-3.5">
          <BrandLogo size={48} variant="light" />
          <div>
            <div className="text-xl font-bold tracking-wider text-white">HALBEEG</div>
            <div className="text-[11px] font-bold tracking-[0.28em] text-[#FBBF24]">CARGO</div>
          </div>
        </div>

        {/* Hero Copy & Features */}
        <div className="relative z-10 my-auto max-w-md py-10">
          <h1 className="text-3xl font-bold leading-tight tracking-tight text-white xl:text-4xl">
            {t('loginHeroTitle')}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-emerald-100/85">
            {t('loginHeroDesc')}
          </p>

          <ul className="mt-8 space-y-4 border-t border-white/15 pt-7">
            {[t('loginFeature1'), t('loginFeature2'), t('loginFeature3')].map((feature) => (
              <li key={feature} className="flex items-start gap-3 text-sm text-emerald-50">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#FBBF24]" />
                <span className="leading-snug">{feature}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Footer Note */}
        <p className="relative z-10 text-xs text-emerald-200/75">{t('onlineMongoFooter')}</p>
      </aside>

      {/* Mobile Header Strip */}
      <header className="relative overflow-hidden bg-[#064E3B] px-5 pb-12 pt-5 text-white lg:hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-[#059669]/35 blur-2xl"
        />
        <div className="relative z-10 mx-auto flex max-w-md items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandLogo size={40} variant="light" />
            <div>
              <div className="text-base font-bold tracking-wider text-white leading-tight">
                HALBEEG
              </div>
              <div className="text-[10px] font-bold tracking-[0.25em] text-[#FBBF24]">
                CARGO
              </div>
            </div>
          </div>
          <LanguageSwitcher variant="dark" />
        </div>

        <div className="relative z-10 mx-auto mt-6 max-w-md">
          <h1 className="text-xl font-bold tracking-tight text-white">{t('loginHeroTitle')}</h1>
          <p className="mt-1 text-xs leading-relaxed text-emerald-100/85">
            {t('brandTagline')}
          </p>
        </div>
      </header>

      {/* Main Authentication Surface */}
      <main className="relative z-20 -mt-6 flex flex-1 flex-col rounded-t-3xl bg-[#F3FAF7] px-4 pb-8 pt-6 sm:px-8 lg:col-span-7 lg:mt-0 lg:justify-between lg:rounded-none lg:px-12 lg:py-8">
        {/* Desktop Top Utility Bar */}
        <div className="hidden w-full items-center justify-end lg:flex">
          <LanguageSwitcher variant="light" />
        </div>

        {/* Auth Container */}
        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center">
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xl shadow-emerald-950/5 sm:p-8">
            {!dbConnected ? (
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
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
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#047857] active:scale-[0.99]"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>{t('retry')}</span>
                </button>
              </div>
            ) : (
              <>
                <div className="mb-6">
                  <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                    {needsSetup ? t('authCreateAdminTitle') : t('authSignInTitle')}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                    {needsSetup ? t('authCreateAdminDesc') : t('authSignInDesc')}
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
                    <div>
                      <label
                        htmlFor="fullName"
                        className="block text-sm font-medium text-slate-700"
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
                        className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-[#059669] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#059669]/15 sm:text-sm"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="username" className="block text-sm font-medium text-slate-700">
                      {t('usernameLabel')}
                    </label>
                    <div className="relative mt-1.5">
                      <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="username"
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder={t('usernamePlaceholder')}
                        autoComplete="username"
                        autoCapitalize="none"
                        autoCorrect="off"
                        required
                        className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-3.5 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-[#059669] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#059669]/15 sm:text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                      {t('passwordLabel')}
                    </label>
                    <div className="relative mt-1.5">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        autoComplete={needsSetup ? 'new-password' : 'current-password'}
                        required
                        className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-12 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-[#059669] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#059669]/15 sm:text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-1 top-1/2 flex min-h-[42px] min-w-[42px] -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-800"
                        aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {needsSetup && (
                    <>
                      <div>
                        <label
                          htmlFor="confirmPassword"
                          className="block text-sm font-medium text-slate-700"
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
                            className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-12 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-[#059669] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#059669]/15 sm:text-sm"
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
                    className="mt-2 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-emerald-900/15 transition-all hover:bg-[#047857] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#059669] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowRight className="h-4 w-4" />
                    )}
                    <span>
                      {submitting
                        ? needsSetup
                          ? t('creatingAccount')
                          : t('signingIn')
                        : needsSetup
                        ? t('createAdminBtn')
                        : t('login')}
                    </span>
                  </button>
                </form>
              </>
            )}
          </div>

          {/* Dedicated Install App Button on Login Screen */}
          <div className="mt-4">
            <PWAInstallButton variant="login" />
          </div>

          <p className="mt-5 text-center text-xs text-slate-500 lg:hidden">
            {t('onlineMongoFooter')}
          </p>
        </div>

        <div className="hidden lg:block" />
      </main>
    </div>
  );
}
