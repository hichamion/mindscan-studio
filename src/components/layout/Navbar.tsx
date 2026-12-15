import { Cloud, CloudOff, Download, FileText, FolderOpen, Home, Languages, LogIn, LogOut, Moon, Network, Settings, Sun } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useApp } from '@/store/app'
import { useCloud } from '@/store/cloud'
import type { Route } from '@/store/route'
import { cn } from '@/lib/utils'
import { Logo } from './Logo'
import { useInstall } from '@/services/pwa'

export function Navbar({ route }: { route: Route }) {
  const { t, lang, setLang } = useI18n()
  const { theme, toggleTheme } = useApp()
  const cloud = useCloud()
  const pwa = useInstall()

  const links = [
    { href: '#/', page: 'home', label: t('nav.home'), icon: Home },
    { href: '#/mindmap', page: 'mindmap', label: t('nav.mindmap'), icon: Network },
    { href: '#/pdf', page: 'pdf', label: t('nav.pdf'), icon: FileText },
    { href: '#/files', page: 'files', label: t('nav.files'), icon: FolderOpen },
    { href: '#/settings', page: 'settings', label: t('nav.settings'), icon: Settings },
  ] as const

  return (
    <header className="glass sticky top-0 z-40 border-x-0 border-t-0 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-2 px-3 sm:px-5">
        <a href="#/" className="flex shrink-0 items-center gap-2.5 font-semibold">
          <Logo size={30} />
          <span className="hidden text-[15px] tracking-tight sm:inline">MindScan <span className="text-brand-600 dark:text-brand-300">Studio</span></span>
        </a>

        <nav className="mx-auto flex items-center gap-0.5 sm:gap-1">
          {links.map((l) => {
            const active = route.page === l.page
            const Icon = l.icon
            return (
              <a
                key={l.page}
                href={l.href}
                title={l.label}
                className={cn(
                  'flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-medium transition sm:px-3',
                  active ? 'bg-brand-500/10 text-brand-700 dark:text-brand-300' : 'text-slate-500 hover:bg-slate-900/5 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100',
                )}
              >
                <Icon size={17} />
                <span className={cn(l.page === 'settings' ? 'hidden xl:inline' : 'hidden md:inline')}>{l.label}</span>
              </a>
            )
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1">
          {pwa.canInstall && (
            <button className="btn-primary px-2.5 py-1.5" onClick={() => void pwa.install()} title={t('pwa.install')}>
              <Download size={16} /><span className="hidden text-xs lg:inline">{t('pwa.install')}</span>
            </button>
          )}
          <button className="btn-ghost px-2.5" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} title={t('nav.lang')}>
            <Languages size={17} />
            <span className="hidden text-xs sm:inline">{t('nav.lang')}</span>
          </button>
          <button className="btn-icon btn-ghost" onClick={toggleTheme} title={theme === 'dark' ? t('nav.theme.light') : t('nav.theme.dark')}>
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          {cloud.enabled ? (
            cloud.user ? (
              <button className="btn-ghost px-2" onClick={cloud.signOut} title={t('nav.signout')}>
                {cloud.user.photo ? <img src={cloud.user.photo} alt="" className="h-6 w-6 rounded-full" referrerPolicy="no-referrer" /> : <Cloud size={17} className="text-brand-500" />}
                <LogOut size={15} className="hidden sm:block" />
              </button>
            ) : (
              <button className="btn-outline px-3 py-1.5" onClick={cloud.signIn}>
                <LogIn size={16} />
                <span className="hidden sm:inline">{t('nav.signin')}</span>
              </button>
            )
          ) : (
            <span className="chip hidden lg:inline-flex" title={t('settings.cloud.off')}>
              <CloudOff size={13} />
              {t('nav.localMode')}
            </span>
          )}
        </div>
      </div>
    </header>
  )
}
