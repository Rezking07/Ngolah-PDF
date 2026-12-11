import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { downloadBlob, formatSize, zipFiles } from '../lib/files'
import { handOff } from '../lib/handoff'
import type { RunResult } from '../lib/types'
import { type ToolDef, VISIBLE_TOOLS } from '../tools/registry'
import { Icon } from './Icons'
import { ToolIcon } from './ToolCard'

const NEXT_TOOLS = ['compress-pdf', 'sign-pdf', 'merge-pdf', 'protect-pdf', 'page-numbers', 'watermark-pdf', 'split-pdf', 'organize-pdf']

export default function ResultView({ tool, result, onAgain }: { tool: ToolDef; result: RunResult; onAgain: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [zipping, setZipping] = useState(false)
  const many = result.files.length > 1
  const allPdf = result.files.every((f) => f.name.toLowerCase().endsWith('.pdf'))
  const next = allPdf
    ? NEXT_TOOLS.filter((id) => id !== tool.id)
        .map((id) => VISIBLE_TOOLS.find((x) => x.id === id))
        .filter((x): x is ToolDef => !!x)
        .slice(0, 4)
    : []
  const pct = result.sizeBefore && result.sizeAfter ? Math.round((1 - result.sizeAfter / result.sizeBefore) * 100) : null

  const downloadAll = async () => {
    setZipping(true)
    try {
      downloadBlob(await zipFiles(result.files), `olahpdf-${tool.id}.zip`)
    } finally {
      setZipping(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl text-center">
      <span className="mb-5 inline-flex h-16 w-16 items-center justify-center rounded-full bg-ok-soft text-ok">
        <Icon name="check" size={34} />
      </span>
      <h2 className="text-3xl font-extrabold tracking-tight" tabIndex={-1} ref={(el) => el?.focus()}>
        {many ? t('result.titleMany', { count: result.files.length }) : t('result.title')}
      </h2>
      {pct !== null && tool.id === 'compress-pdf' && (
        <p className="mt-3 text-ink-muted">
          {t('result.sizeChange', { before: formatSize(result.sizeBefore!), after: formatSize(result.sizeAfter!) })}
          {pct > 0 && <strong className="ml-2 rounded-full bg-ok-soft px-2 py-0.5 text-sm text-ok">{t('result.saved', { pct })}</strong>}
        </p>
      )}
      {result.note && <p className="mt-3 text-sm text-ink-muted">{t(result.note)}</p>}

      <div className="mt-8 flex flex-col items-center gap-3">
        {many ? (
          <button type="button" className="btn-primary btn-xl shadow-lift" onClick={downloadAll} disabled={zipping}>
            <Icon name="download" /> {t('result.downloadZip')}
          </button>
        ) : (
          <button type="button" className="btn-primary btn-xl shadow-lift" onClick={() => downloadBlob(result.files[0].blob, result.files[0].name)}>
            <Icon name="download" /> {t('result.download')}
          </button>
        )}
        {!many && <p className="text-sm text-ink-subtle">{result.files[0].name} · {formatSize(result.files[0].blob.size)}</p>}
      </div>

      {many && (
        <ul className="card mt-6 max-h-72 divide-y divide-line overflow-auto text-left">
          {result.files.map((f, i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <Icon name="file" size={18} className="text-ink-subtle" />
              <span className="flex-1 truncate">{f.name}</span>
              <span className="text-xs text-ink-subtle">{formatSize(f.blob.size)}</span>
              <button type="button" className="btn-ghost !p-1.5" onClick={() => downloadBlob(f.blob, f.name)} aria-label={`${t('result.download')} ${f.name}`}>
                <Icon name="download" size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {next.length > 0 && (
        <section className="mt-12 text-left">
          <h3 className="mb-3 text-center text-sm font-semibold uppercase tracking-wide text-ink-subtle">{t('result.continue')}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {next.map((x) => (
              <button
                key={x.id}
                type="button"
                className="flex items-center gap-3 rounded-card border border-line bg-surface-raised p-3 text-left font-semibold shadow-card hover:border-brand-600"
                onClick={() => {
                  handOff(result.files.map((f) => new File([f.blob], f.name, { type: 'application/pdf' })))
                  navigate(`/${x.id}`)
                }}
              >
                <ToolIcon icon={x.icon} category={x.category} size="sm" />
                <span className="flex-1">{t(`tools.${x.id}.name`)}</span>
                <Icon name="arrowRight" size={18} className="text-ink-subtle" />
              </button>
            ))}
          </div>
        </section>
      )}

      <button type="button" className="btn-ghost mt-8" onClick={onAgain}>
        <Icon name="rotLeft" size={18} /> {t('result.again')}
      </button>
    </div>
  )
}
