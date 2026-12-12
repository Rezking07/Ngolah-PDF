import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import Dropzone from '../components/Dropzone'
import FileList from '../components/FileList'
import { Icon } from '../components/Icons'
import LayoutEditor from '../components/LayoutEditor'
import PageEditor from '../components/PageEditor'
import { PagePreview } from '../components/PagePreview'
import PageGrid, { initialPages } from '../components/PageGrid'
import ResultView from '../components/ResultView'
import ServerStatus from '../components/ServerStatus'
import SheetEditor from '../components/SheetEditor'
import { CAT_DOT, ToolIcon } from '../components/ToolCard'
import { MAX_BROWSER_FILE, MAX_SERVER_FILE } from '../config'
import { detectKind, formatSize, uid } from '../lib/files'
import { takeHandoff } from '../lib/handoff'
import { inspectFile } from '../lib/pdf/render'
import { ServerError, useServerStatus } from '../lib/server'
import type { FileItem, PageState, Placement, RunResult } from '../lib/types'
import { Note, sheetPacks } from '../tools/options'
import { getTool, type ToolDef } from '../tools/registry'
import NotFound from './NotFound'

type Stage = 'select' | 'work' | 'busy' | 'done'

export default function ToolPage() {
  const { toolId } = useParams()
  const tool = getTool(toolId)
  if (!tool) return <NotFound />
  // key: reset seluruh state saat pindah alat
  return <ToolRunner key={tool.id} tool={tool} />
}

function ToolRunner({ tool }: { tool: ToolDef<any> }) {
  const { t } = useTranslation()
  const [files, setFiles] = useState<FileItem[]>([])
  const [options, setOptions] = useState<any>(tool.defaults ?? {})
  const [editing, setEditing] = useState<string | null>(null)
  const closeEditor = useCallback(() => setEditing(null), [])
  const packs = useMemo(
    () => (tool.imageLayout && options.multi ? sheetPacks(files, { ...tool.defaults, ...options }) : null),
    [tool.imageLayout, tool.defaults, options, files],
  )
  const [pages, setPages] = useState<PageState[]>([])
  const [placements, setPlacements] = useState<Placement[]>([])
  const [stage, setStage] = useState<Stage>('select')
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<RunResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notices, setNotices] = useState<string[]>([])
  const filesRef = useRef(files)
  useEffect(() => {
    filesRef.current = files
  }, [files])
  const server = useServerStatus(tool.runsOn === 'server')
  const maxSize = tool.maxSize ?? (tool.runsOn === 'server' ? MAX_SERVER_FILE : MAX_BROWSER_FILE)
  const name = t(`tools.${tool.id}.name`)

  useEffect(() => {
    document.title = `${name} · OlahPDF`
    return () => {
      document.title = 'OlahPDF'
    }
  }, [name])

  const addFiles = useCallback(
    async (incoming: File[]) => {
      const msgs: string[] = []
      const accepted: FileItem[] = []
      for (const file of incoming) {
        if (file.size === 0) {
          msgs.push(t('upload.empty', { name: file.name }))
          continue
        }
        if (file.size > maxSize) {
          msgs.push(t('upload.tooBig', { name: file.name, size: formatSize(maxSize) }))
          continue
        }
        const kind = await detectKind(file)
        if (!kind || !tool.accepts.includes(kind)) {
          msgs.push(t('upload.wrongType', { name: file.name }))
          continue
        }
        accepted.push({ id: uid(), file, name: file.name, size: file.size, kind })
      }
      const prev = filesRef.current
      if (!tool.multiple && prev.length + accepted.length > 1) msgs.push(t('upload.single'))
      const merged = tool.multiple ? [...prev, ...accepted] : [...prev, ...accepted].slice(0, 1)
      filesRef.current = merged
      setFiles(merged)
      setNotices(msgs)
      if (accepted.length) setStage('work')
      // baca thumbnail dan jumlah halaman di latar
      for (const item of accepted.filter((a) => merged.includes(a))) {
        const info = await inspectFile(item)
        setFiles((prev) => prev.map((f) => (f.id === item.id ? { ...f, ...info } : f)))
        if (tool.workspace === 'pages' && info.pageCount) setPages(initialPages(info.pageCount))
      }
    },
    [maxSize, t, tool],
  )

  // file dari alat sebelumnya ("Lanjutkan dengan alat lain")
  const handoffDone = useRef(false)
  useEffect(() => {
    if (handoffDone.current) return
    handoffDone.current = true
    const pending = takeHandoff()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- memuat file serah-terima sekali
    if (pending.length) void addFiles(pending)
  }, [addFiles])

  const reset = () => {
    setFiles([])
    setPages([])
    setPlacements([])
    setResult(null)
    setError(null)
    setProgress(0)
    setOptions(tool.defaults ?? {})
    setStage('select')
  }

  const usable = files.filter((f) => !f.broken && !(f.encrypted && tool.id !== 'unlock-pdf'))
  const loading = files.some((f) => (f.kind === 'pdf' || f.kind === 'image') && !f.thumb && !f.broken && !f.encrypted)
  const blockedByServer = tool.runsOn === 'server' && server.state !== 'ready'
  const invalid = tool.validate?.(options, files, pages, placements) ?? null
  const tooFew = usable.length < tool.minFiles
  const hasProblem = usable.length !== files.length
  const canRun = !tooFew && !hasProblem && !invalid && !loading && !blockedByServer
  const reason = tooFew
    ? t('work.needMore', { count: tool.minFiles })
    : hasProblem
      ? files.some((f) => f.encrypted) ? t('work.lockedHint') : t('work.broken')
      : invalid
        ? t(invalid[0], invalid[1] ?? {})
        : null

  const run = async () => {
    setStage('busy')
    setError(null)
    setProgress(0)
    try {
      const r = await tool.run({ files, options, pages, placements, t, onProgress: setProgress })
      setResult(r)
      setStage('done')
    } catch (e) {
      let msg: string
      if (e instanceof ServerError) {
        msg = e.message === 'too-big'
          ? t('server.tooBig', { size: formatSize(MAX_SERVER_FILE) })
          : e.message === 'network' || e.message === 'unconfigured'
            ? t('server.down')
            : t('server.failed', { reason: e.message })
      } else if (e instanceof Error && /^[a-z]+\.[A-Za-z]+$/.test(e.message)) {
        msg = t(e.message, { max: files[0]?.pageCount ?? 0 })
      } else {
        console.error(e) // hanya error tak terduga yang dicatat
        msg = t('error.generic', { message: e instanceof Error ? e.message : String(e) })
      }
      setError(msg)
      setStage('work')
    }
  }

  const Options = tool.Options
  const hasSidebar = tool.workspace !== 'editor'

  return (
    <div className="mx-auto max-w-page px-4 pb-24 pt-6 sm:px-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm font-semibold text-ink-muted">
        <Link to="/" className="inline-flex items-center gap-1 hover:text-ink hover:underline underline-offset-4">
          <Icon name="left" size={16} /> {t('work.back')}
        </Link>
        <span aria-hidden="true" className="text-line-strong">/</span>
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className={`h-2.5 w-2.5 rounded-[2px] ${CAT_DOT[tool.category]}`} aria-hidden="true" />
          {t(`cat.${tool.category}`)}
        </span>
      </nav>

      <header className={`mt-6 flex items-start gap-4 sm:gap-5 ${stage === 'select' ? 'mb-8 max-w-3xl' : 'mb-6'}`}>
        <ToolIcon icon={tool.icon} category={tool.category} size={stage === 'select' ? 'lg' : 'md'} />
        <div className="min-w-0">
          <h1 className={`font-extrabold leading-[1.05] tracking-[-0.03em] ${stage === 'select' ? 'text-[34px] sm:text-[44px]' : 'text-[26px]'}`}>{name}</h1>
          {stage === 'select' && <p className="mt-3 max-w-[36rem] text-[17px] leading-relaxed text-ink-muted">{t(`tools.${tool.id}.desc`)}</p>}
          <p className="mt-3 flex items-start gap-1.5 text-[13px] text-ink-muted">
            <Icon name={tool.runsOn === 'browser' ? 'device' : 'cloud'} size={16} className="mt-px shrink-0" />
            <span>
              <strong className="font-semibold text-ink">{t(tool.runsOn === 'browser' ? 'privacy.browser' : 'privacy.server')}.</strong>{' '}
              <span className="hidden sm:inline">{t(tool.runsOn === 'browser' ? 'privacy.browserLong' : 'privacy.serverLong')}</span>
            </span>
          </p>
        </div>
      </header>

      {notices.length > 0 && stage !== 'done' && (
        <div role="alert" className="mb-4 max-w-3xl rounded-control bg-warn-soft px-4 py-3 text-sm">
          <div className="flex items-start gap-2">
            <Icon name="alert" size={18} className="mt-px shrink-0 text-warn" />
            <ul className="flex-1 space-y-0.5">{notices.map((n, i) => <li key={i}>{n}</li>)}</ul>
            <button type="button" onClick={() => setNotices([])} aria-label="OK" className="text-ink-subtle hover:text-ink"><Icon name="x" size={16} /></button>
          </div>
        </div>
      )}

      {stage !== 'done' && tool.runsOn === 'server' && (
        <div className="max-w-3xl"><ServerStatus state={server.state} onRetry={server.retry} /></div>
      )}

      {stage === 'select' && (
        <div className="max-w-3xl">
          <Dropzone accepts={tool.accepts} multiple={tool.multiple} maxSize={maxSize} onFiles={addFiles} />
        </div>
      )}

      {(stage === 'work' || stage === 'busy') && (
        <div className={hasSidebar ? 'grid gap-6 lg:grid-cols-[1fr_20rem]' : ''}>
          <section aria-label={t('work.files', { count: files.length })} className="min-w-0">
            {tool.workspace === 'files' && (
              <>
                {tool.multiple && files.length > 1 && <p className="mb-3 text-sm text-ink-muted">{t('work.dragHint')}</p>}
                <FileList files={files} onChange={setFiles} sortable={tool.multiple}
                  renderThumb={tool.imageLayout ? (item) => <PagePreview item={item} options={options} packs={packs} /> : undefined}
                  onEdit={tool.imageLayout ? (item) => setEditing(item.id) : undefined}>
                  {tool.multiple && <Dropzone compact accepts={tool.accepts} multiple maxSize={maxSize} onFiles={addFiles} />}
                </FileList>
              </>
            )}
            {tool.workspace === 'pages' && files[0] && (
              files[0].encrypted || files[0].broken ? (
                <FileList files={files} onChange={(f) => (f.length ? setFiles(f) : reset())} sortable={false} />
              ) : (
                <PageGrid file={files[0]} pages={pages} onChange={setPages} features={tool.pageFeatures!} />
              )
            )}
            {tool.workspace === 'editor' && files[0] && (
              files[0].encrypted || files[0].broken ? (
                <FileList files={files} onChange={(f) => (f.length ? setFiles(f) : reset())} sortable={false} />
              ) : (
                <PageEditor file={files[0]} placements={placements} onChange={setPlacements} mode={tool.id === 'sign-pdf' ? 'sign' : 'edit'} />
              )
            )}
            {files.length === 0 && (
              <Dropzone accepts={tool.accepts} multiple={tool.multiple} maxSize={maxSize} onFiles={addFiles} />
            )}
          </section>

          <aside
            aria-label={t('work.options')}
            className={
              hasSidebar
                ? 'card h-fit p-5 lg:sticky lg:top-20'
                : 'fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface-raised/95 p-4 backdrop-blur'
            }
          >
            {hasSidebar && <h2 className="mb-4 text-lg font-bold">{t('work.options')}</h2>}
            {hasSidebar && Options && <Options value={options} onChange={setOptions} files={files} />}
            {hasSidebar && tool.note && <Note>{t(tool.note)}</Note>}
            {error && (
              <p role="alert" className="mb-4 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>
            )}
            <div className={hasSidebar ? '' : 'mx-auto flex max-w-3xl items-center gap-3'}>
              {!hasSidebar && reason && <p className="flex-1 text-sm text-ink-muted">{reason}</p>}
              <button
                type="button"
                className={`btn-primary ${hasSidebar ? 'w-full !py-3.5 text-base' : 'ml-auto !px-8 !py-3 text-base'}`}
                disabled={!canRun || stage === 'busy'}
                onClick={run}
                aria-describedby={reason ? 'run-reason' : undefined}
              >
                {stage === 'busy' ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" />
                    {t('work.processing')} {progress > 0 && progress < 1 ? `${Math.round(progress * 100)}%` : ''}
                  </>
                ) : (
                  <>
                    {t(`tools.${tool.id}.action`)}
                  </>
                )}
              </button>
            </div>
            {hasSidebar && reason && <p id="run-reason" className="mt-2 text-center text-xs text-ink-subtle">{reason}</p>}
            {hasSidebar && (
              <button type="button" className="btn-ghost mt-3 w-full" onClick={reset}>{t('work.startOver')}</button>
            )}
            {stage === 'busy' && (
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label={t('work.processing')}>
                <div className={`h-full bg-brand-600 transition-all ${progress === 0 ? 'w-1/3 animate-pulse' : ''}`} style={progress ? { width: `${progress * 100}%` } : undefined} />
              </div>
            )}
          </aside>
        </div>
      )}

      {stage === 'done' && result && <ResultView tool={tool} result={result} onAgain={reset} />}
      {editing && tool.imageLayout && (
        options.multi
          ? <SheetEditor files={files} startId={editing} options={options} onChange={setOptions} onClose={closeEditor} />
          : <LayoutEditor files={files} startId={editing} options={options} onChange={setOptions} onClose={closeEditor} />
      )}
    </div>
  )
}
