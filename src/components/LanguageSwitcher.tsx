import { Globe } from 'lucide-react';
import { useLanguage } from '../i18n';

interface LanguageSwitcherProps {
  variant?: 'light' | 'dark';
}

export function LanguageSwitcher({ variant = 'light' }: LanguageSwitcherProps) {
  const { lang, setLang } = useLanguage();

  const isDark = variant === 'dark';

  return (
    <div
      className={`inline-flex items-center gap-0.5 rounded-lg p-1 ${
        isDark
          ? 'border border-white/15 bg-white/10 text-emerald-100'
          : 'border border-slate-200 bg-slate-100 text-slate-700'
      }`}
      role="group"
      aria-label="Language switcher"
    >
      <Globe
        className={`ml-1 mr-0.5 hidden h-3.5 w-3.5 shrink-0 sm:inline ${
          isDark ? 'text-emerald-200' : 'text-slate-500'
        }`}
        aria-hidden="true"
      />
      <button
        type="button"
        onClick={() => setLang('so')}
        className={`min-h-[34px] rounded-md px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-2.5 ${
          lang === 'so'
            ? 'bg-white text-[#064E3B] shadow-xs'
            : isDark
            ? 'text-emerald-100 hover:text-white'
            : 'text-slate-600 hover:text-slate-900'
        }`}
        aria-pressed={lang === 'so'}
        aria-label="Soomaali"
      >
        <span className="sm:hidden">SO</span>
        <span className="hidden sm:inline">Soomaali</span>
      </button>
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`min-h-[34px] rounded-md px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-2.5 ${
          lang === 'en'
            ? 'bg-white text-[#064E3B] shadow-xs'
            : isDark
            ? 'text-emerald-100 hover:text-white'
            : 'text-slate-600 hover:text-slate-900'
        }`}
        aria-pressed={lang === 'en'}
        aria-label="English"
      >
        <span className="sm:hidden">EN</span>
        <span className="hidden sm:inline">English</span>
      </button>
    </div>
  );
}
