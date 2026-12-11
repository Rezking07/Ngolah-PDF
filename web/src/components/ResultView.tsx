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
    <div className="max-w-3xl">
      <div className="rounded-card border-t-[3px] border-ok bg-surface-raised p-6 shadow-card sm:p-8">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ok-soft text-ok">
          <Icon name="check" size={24} />
        </span>
        <h2 className="text-[28px] font-extrabold leading-tight tracking-[-0.025em]" tabIndex={-1} ref={(el) => el?.focus()}>
          {many ? t('result.titleMany', { count: result.files.length }) : t('result.title')}
        </h2>
      </div>
      {pct !== null && (
        <p className="mt-4 text-ink-muted">
          {t('result.sizeChange', { before: formatSize(result.sizeBefore!), after: formatSize(result.sizeAfter!) })}
          {pct > 0 && <strong className="ml-2 text-ok">{t('result.saved', { pct })}</strong>}
        </p>
      )}
      {result.note && <p className="mt-3 text-sm text-ink-muted">{t(result.note)}</p>}

      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        {many ? (
          <button type="button" className="btn-primary btn-xl" onClick={downloadAll} disabled={zipping}>
            <Icon name="download" /> {t('result.downloadZip')}
          </button>
        ) : (
          <button type="button" className="btn-primary btn-xl" onClick={() => downloadBlob(result.files[0].blob, result.files[0].name)}>
            <Icon name="download" /> {t('result.download')}
          </button>
        )}
        {!many && (
          <p className="min-w-0 text-sm text-ink-muted">
            <span className="block truncate font-semibold text-ink">{result.files[0].name}</span>
            {formatSize(result.files[0].blob.size)}
          </p>
        )}
      </div>

      {many && (
        <ul className="mt-6 max-h-72 divide-y divide-line overflow-auto rounded-control border border-line text-left">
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

      </div>

      {next.length > 0 && (
        <section className="mt-10 text-left">
          <h3 className="mb-3 text-[15px] font-bold text-ink">{t('result.continue')}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {next.map((x) => (
              <button
                key={x.id}
                type="button"
                className="flex items-center gap-3 rounded-control bg-surface-raised p-3 text-left font-semibold shadow-card hover:underline underline-offset-4"
                onClick={() => {
                  handOff(result.files.map((f) => new File([f.blob], f.name, { type: 'application/pdf' })))
                  navigate(`/${x.id}`)
                }}
              >
                <ToolIcon icon={x.icon} category={x.category} size="sm" />
                <span className="flex-1">{t(`tools.${x.id}.name`)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <button type="button" className="btn-ghost -ml-4 mt-6" onClick={onAgain}>
        <Icon name="rotLeft" size={18} /> {t('result.again')}
      </button>
    </div>
  )
}
