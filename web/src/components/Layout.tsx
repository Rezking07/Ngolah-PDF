import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { APP_NAME } from '../config'
import { Icon, Logo } from './Icons'

function useTheme() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('olahpdf.theme')
    return saved ? saved === 'dark' : window.matchMedia?.('(prefers-color-scheme: dark)').matches
  })
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('olahpdf.theme', dark ? 'dark' : 'light')
  }, [dark])
  return [dark, () => setDark((d) => !d)] as const
}

export function LanguageSwitch() {
  const { i18n, t } = useTranslation()
  const lang = i18n.resolvedLanguage === 'en' ? 'en' : 'id'
  return (
    <div role="group" aria-label={t('nav.language')} className="flex rounded-control border border-line-strong p-0.5 text-xs font-bold">
      {(['id', 'en'] as const).map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={lang === l}
          onClick={() => void i18n.changeLanguage(l)}
          className={`rounded-[calc(var(--radius-control)-2px)] px-2.5 py-1 uppercase transition ${lang === l ? 'bg-brand-700 text-white' : 'text-ink-muted hover:text-ink'}`}
        >
          {l}
        </button>
      ))}
    </div>
  )
}

export default function Layout() {
  const { t } = useTranslation()
  const [dark, toggleTheme] = useTheme()
  const { pathname } = useLocation()
  useEffect(() => {
    // jangan kembalikan hasil scrollTo: di Chromium baru nilainya Promise, bukan fungsi cleanup
    window.scrollTo(0, 0)
  }, [pathname])
  const navCls = ({ isActive }: { isActive: boolean }) =>
    `hidden px-3 py-2 text-sm font-semibold underline-offset-[6px] decoration-2 sm:inline-block ${isActive ? 'text-ink underline decoration-brand-600' : 'text-ink-muted hover:text-ink'}`

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-surface-raised focus:px-4 focus:py-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-line bg-surface-raised/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-16 max-w-page items-center gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-ink">
            <Logo size={30} />
            <span>OlahPDF</span>
          </Link>
          <nav className="ml-4 flex items-center gap-1" aria-label="Main">
            <NavLink to="/" end className={navCls}>{t('nav.allTools')}</NavLink>
            <NavLink to="/tentang" className={navCls}>{t('nav.about')}</NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitch />
            <button type="button" onClick={toggleTheme} className="btn-ghost !p-2" aria-label={t('nav.theme')} title={t('nav.theme')}>
              <Icon name={dark ? 'sun' : 'moon'} />
            </button>
          </div>
        </div>
      </header>
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-line bg-surface-raised pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-page flex-col gap-3 px-4 py-8 text-sm text-ink-subtle sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            © {new Date().getFullYear()} {APP_NAME}. {t('footer.made')}
          </p>
          <nav className="flex gap-4" aria-label="Footer">
            <Link to="/" className="hover:text-ink">{t('nav.allTools')}</Link>
            <Link to="/tentang" className="hover:text-ink">{t('nav.about')}</Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
