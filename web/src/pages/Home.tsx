import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '../components/Icons'
import { ToolCard } from '../components/ToolCard'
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

  return (
    <div className="mx-auto max-w-page px-4 pb-20 sm:px-6">
      <section className="mx-auto max-w-3xl pb-8 pt-12 text-center sm:pt-16">
        <h1 className="text-balance text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">{t('home.title')}</h1>
        <p className="mx-auto mt-4 max-w-2xl text-pretty text-lg text-ink-muted">{t('home.subtitle')}</p>
        <div className="relative mx-auto mt-8 max-w-xl">
          <label htmlFor={searchId} className="sr-only">{t('home.search')}</label>
          <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-subtle" />
          <input
            id={searchId}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('home.search')}
            className="field !rounded-full !py-3 !pl-12 !text-base shadow-card"
          />
        </div>
      </section>

      <div role="group" aria-label={t('home.filterLabel')} className="mb-8 flex flex-wrap justify-center gap-2">
        {(['all', ...CATEGORIES] as const).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={cat === c}
            onClick={() => setCat(c)}
            className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
              cat === c ? 'border-ink bg-ink text-surface' : 'border-line-strong bg-surface-raised text-ink hover:border-ink-subtle'
            }`}
          >
            {t(`cat.${c}`)}
          </button>
        ))}
      </div>

      {list.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((tool) => (
            <li key={tool.id}>
              <ToolCard tool={tool} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="card mx-auto max-w-md p-10 text-center" role="status">
          <p className="text-ink-muted">{t('home.noResults', { q })}</p>
          <button type="button" className="btn-secondary mt-4" onClick={() => { setQ(''); setCat('all') }}>
            {t('home.clearSearch')}
          </button>
        </div>
      )}
    </div>
  )
}
