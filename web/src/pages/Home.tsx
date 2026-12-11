import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '../components/Icons'
import { Stamp } from '../components/Stamp'
import { CAT_DOT, CAT_TAB, ToolCard } from '../components/ToolCard'
import type { Category } from '../lib/types'
import { CATEGORIES, VISIBLE_TOOLS } from '../tools/registry'

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

export default function Home() {
  const { t, i18n } = useTranslation()
  const [cat, setCat] = useState<Category | 'all'>('all')
  const [q, setQ] = useState('')
  const searchId = useId()

  const list = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean)
    const other = i18n.getFixedT(i18n.resolvedLanguage === 'en' ? 'id' : 'en')
    return VISIBLE_TOOLS.filter((tool) => {
      if (cat !== 'all' && tool.category !== cat) return false
      if (!words.length) return true
      // cocokkan di awal kata, supaya "word" tidak mengenai "password"
      const tokens = norm(
        [t(`tools.${tool.id}.name`), t(`tools.${tool.id}.desc`), t(`tools.${tool.id}.keywords`), other(`tools.${tool.id}.name`), other(`tools.${tool.id}.keywords`), tool.id].join(' '),
      ).split(/[^a-z0-9]+/)
      return words.every((w) => tokens.some((tok) => tok.startsWith(w)))
    })
  }, [cat, q, t, i18n])

  const groups = CATEGORIES.map((c) => ({ c, tools: list.filter((x) => x.category === c) })).filter((g) => g.tools.length)

  return (
    <div className="mx-auto max-w-page px-4 pb-24 sm:px-6">
      <section className="relative grid items-center gap-8 overflow-x-clip pb-10 pt-10 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-16">
        <div className="max-w-[38rem]">
          <h1 className="pr-24 text-[42px] font-extrabold leading-[1.02] tracking-[-0.035em] text-ink sm:pr-0 sm:text-[60px]">{t('home.title')}</h1>
          <p className="mt-5 max-w-[34rem] text-pretty text-[17px] leading-relaxed text-ink-muted">{t('home.subtitle')}</p>
          <div className="relative mt-8 max-w-[30rem]">
            <label htmlFor={searchId} className="sr-only">{t('home.search')}</label>
            <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-subtle" />
            <input
              id={searchId}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('home.search')}
              className="field !h-12 !pl-12 !text-[15px] shadow-card"
            />
          </div>
        </div>
        <div className="absolute right-0 top-6 sm:hidden">
          <Stamp size={104} ring={t('home.stampRing')} center={[t('home.stampCenter'), 'OlahPDF']} label={t('home.stampLabel')} />
        </div>
        <div className="hidden justify-self-end pr-6 sm:block lg:pr-10">
          <Stamp ring={t('home.stampRing')} center={[t('home.stampCenter'), 'OlahPDF']} label={t('home.stampLabel')} />
        </div>
      </section>

      <div role="group" aria-label={t('home.filterLabel')} className="mb-10 flex flex-wrap gap-2">
        {(['all', ...CATEGORIES] as const).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={cat === c}
            onClick={() => setCat(c)}
            className={`inline-flex items-center gap-2 rounded-[6px] border px-3.5 py-2 text-sm font-semibold transition-colors ${
              cat === c ? 'border-ink bg-ink text-surface' : 'border-line-strong bg-surface-raised text-ink hover:border-ink-subtle'
            }`}
          >
            {c !== 'all' && <span className={`h-2.5 w-2.5 rounded-[2px] ${CAT_DOT[c]}`} aria-hidden="true" />}
            {t(`cat.${c}`)}
          </button>
        ))}
      </div>

      {groups.length ? (
        <div className="space-y-9">
          {groups.map(({ c, tools }) => (
            <section key={c} aria-labelledby={`cat-${c}`}>
              {/* tab map */}
              <h2
                id={`cat-${c}`}
                className={`relative z-[1] inline-flex items-baseline gap-2.5 rounded-t-[6px] border-t-[3px] bg-surface-raised px-4 pb-2 pt-2.5 text-[15px] font-bold text-ink ${CAT_TAB[c]}`}
              >
                {t(`cat.${c}`)}
                <span className="text-[13px] font-medium text-ink-subtle">{t('home.toolCount', { count: tools.length })}</span>
              </h2>
              <ul className={`-mt-px grid gap-1 rounded-b-card rounded-tr-card bg-surface-raised p-2 shadow-card sm:grid-cols-2 lg:grid-cols-3`}>
                {tools.map((tool) => (
                  <li key={tool.id}>
                    <ToolCard tool={tool} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="max-w-md rounded-card bg-surface-raised p-8 shadow-card" role="status">
          <p className="text-ink-muted">{t('home.noResults', { q })}</p>
          <button type="button" className="btn-secondary mt-4" onClick={() => { setQ(''); setCat('all') }}>
            {t('home.clearSearch')}
          </button>
        </div>
      )}
    </div>
  )
}
