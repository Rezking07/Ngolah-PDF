import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icons'
import ResultView from '../components/ResultView'
import { CAT_DOT, ToolIcon } from '../components/ToolCard'
import { pdfBlob, uid } from '../lib/files'
import type { RunResult } from '../lib/types'
import { getTool } from '../tools/registry'
import type { NQuad, ScanItem, ScanPaper } from '../lib/scan/pdf'
import type { ScanFilter } from '../lib/scan/scan'

const scanLib = () => import('../lib/scan/pdf')
const scanCore = () => import('../lib/scan/scan')

const FILTERS: ScanFilter[] = ['magic', 'original', 'gray', 'bw']
const PAPERS: ScanPaper[] = ['auto', 'a4', 'f4', 'letter']

interface Page extends ScanItem {
  thumb?: string
  found: boolean
  busy: boolean
  /** naik tiap kali diubah, supaya pratinjau lama tidak menimpa yang baru */
  ver: number
}

/** Pratinjau kecil hasil pindaian (dataURL). */
async function makeThumb(it: ScanItem): Promise<string> {
  const { renderItem } = await scanLib()
  const c = await renderItem(it, 520)
  const url = c.toDataURL('image/jpeg', 0.8)
  c.width = c.height = 0
  return url
}

export default function ScanPage() {
  const tool = getTool('scan-doc')!
  const { t } = useTranslation()
  const [pages, setPages] = useState<Page[]>([])
  const [filter, setFilter] = useState<ScanFilter>('magic')
  const [paper, setPaper] = useState<ScanPaper>('a4')
  const [hq, setHq] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [stage, setStage] = useState<'work' | 'busy' | 'done'>('work')
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<RunResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const camRef = useRef<HTMLInputElement>(null)
  const galRef = useRef<HTMLInputElement>(null)
  const name = t('tools.scan-doc.name')

  useEffect(() => {
    document.title = `${name} · OlahPDF`
    return () => { document.title = 'OlahPDF' }
  }, [name])

  const refresh = useCallback(async (p: Page) => {
    const thumb = await makeThumb(p).catch(() => undefined)
    setPages((list) => list.map((x) => (x.id === p.id && x.ver === p.ver ? { ...x, thumb, busy: false } : x)))
  }, [])

  const update = (id: string, patch: Partial<ScanItem>) => {
    const cur = pages.find((x) => x.id === id)
    if (!cur) return
    const n: Page = { ...cur, ...patch, busy: true, ver: cur.ver + 1 }
    setPages((list) => list.map((x) => (x.id === id ? n : x)))
    void refresh(n)
  }

  const add = async (files: File[]) => {
    if (!files.length) return
    setError(null)
    const { autoQuad } = await scanLib()
    for (const file of files) {
      if (!file.type.startsWith('image/')) { setError(t('scan.notImage', { name: file.name })); continue }
      const id = uid('s')
      setPages((l) => [...l, { id, file, quad: [], filter, turns: 0, found: false, busy: true, ver: 0 }])
      try {
        const { quad, found } = await autoQuad(file)
        const p: Page = { id, file, quad, filter, turns: 0, found, busy: true, ver: 1 }
        setPages((l) => l.map((x) => (x.id === id ? p : x)))
        await refresh(p)
      } catch {
        setPages((l) => l.filter((x) => x.id !== id))
        setError(t('scan.unreadable', { name: file.name }))
      }
    }
  }

  const move = (i: number, d: number) => setPages((l) => {
    const j = i + d
    if (j < 0 || j >= l.length) return l
    const n = [...l]; [n[i], n[j]] = [n[j], n[i]]; return n
  })

  const setAllFilter = (f: ScanFilter) => {
    setFilter(f)
    const changed = pages.filter((x) => x.filter !== f).map((x) => ({ ...x, filter: f, busy: true, ver: x.ver + 1 }))
    setPages((list) => list.map((x) => changed.find((c) => c.id === x.id) ?? x))
    changed.forEach((n) => void refresh(n))
  }

  const run = async () => {
    setStage('busy'); setProgress(0); setError(null)
    try {
      const { buildScanPdf } = await scanLib()
      const bytes = await buildScanPdf(pages, paper, hq, setProgress)
      const d = new Date()
      const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`
      const blob = pdfBlob(bytes)
      setResult({ files: [{ name: `scan-${stamp}.pdf`, blob }], sizeBefore: pages.reduce((a, p) => a + p.file.size, 0), sizeAfter: blob.size })
      setStage('done')
    } catch (e) {
      setError(t('scan.failed') + (e instanceof Error ? ` (${e.message})` : ''))
      setStage('work')
    }
  }

  const reset = () => { setPages([]); setResult(null); setStage('work'); setError(null) }
  const ready = pages.length > 0 && pages.every((p) => p.quad.length === 4)
  const editPage = pages.find((p) => p.id === editing)

  return (
    <div className="mx-auto max-w-page px-4 pb-28 pt-6 sm:px-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm font-semibold text-ink-muted">
        <Link to="/" className="inline-flex items-center gap-1 underline-offset-4 hover:text-ink hover:underline">
          <Icon name="left" size={16} /> {t('work.back')}
        </Link>
        <span aria-hidden="true" className="text-line-strong">/</span>
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className={`h-2.5 w-2.5 rounded-[2px] ${CAT_DOT[tool.category]}`} aria-hidden="true" />
          {t(`cat.${tool.category}`)}
        </span>
      </nav>

      <header className={`mt-6 flex items-start gap-4 sm:gap-5 ${pages.length ? 'mb-6' : 'mb-8 max-w-3xl'}`}>
        <ToolIcon icon={tool.icon} category={tool.category} size={pages.length ? 'md' : 'lg'} />
        <div className="min-w-0">
          <h1 className={`font-extrabold leading-[1.05] tracking-[-0.03em] ${pages.length ? 'text-[26px]' : 'text-[34px] sm:text-[44px]'}`}>{name}</h1>
          {!pages.length && <p className="mt-3 max-w-[36rem] text-[17px] leading-relaxed text-ink-muted">{t('tools.scan-doc.desc')}</p>}
          <p className="mt-3 flex items-start gap-1.5 text-[13px] text-ink-muted">
            <Icon name="device" size={16} className="mt-px shrink-0" />
            <span><strong className="font-semibold text-ink">{t('privacy.browser')}.</strong> <span className="hidden sm:inline">{t('privacy.browserLong')}</span></span>
          </p>
        </div>
      </header>

      <input ref={camRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={(e) => { const fs = Array.from(e.target.files ?? []); e.target.value = ''; void add(fs) }} />
      <input ref={galRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/*" multiple className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={(e) => { const fs = Array.from(e.target.files ?? []); e.target.value = ''; void add(fs) }} />

      {error && <p role="alert" className="mb-4 max-w-3xl rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}

      {stage === 'done' && result && <ResultView tool={tool} result={result} onAgain={reset} />}

      {stage !== 'done' && !pages.length && (
        <div className="max-w-3xl">
          <div className="card grid gap-3 p-6 sm:grid-cols-2 sm:p-8">
            <button type="button" className="btn-primary btn-xl !py-6" onClick={() => camRef.current?.click()}>
              <Icon name="camera" size={24} /> {t('scan.takePhoto')}
            </button>
            <button type="button" className="btn-secondary btn-xl !py-6" onClick={() => galRef.current?.click()}>
              <Icon name="image" size={24} /> {t('scan.pickPhotos')}
            </button>
            <p className="text-sm text-ink-muted sm:col-span-2">{t('scan.tip')}</p>
          </div>
        </div>
      )}

      {stage !== 'done' && pages.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <section aria-label={t('scan.pages', { count: pages.length })} className="min-w-0">
            <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {pages.map((p, i) => (
                <li key={p.id} className="card overflow-hidden p-2">
                  <button type="button" className="relative block w-full overflow-hidden rounded-[4px] bg-surface-sunken" style={{ aspectRatio: '3 / 4' }}
                    onClick={() => p.quad.length && setEditing(p.id)} aria-label={t('scan.editPage', { n: i + 1 })}>
                    {p.thumb && <img src={p.thumb} alt="" className="h-full w-full object-contain" />}
                    {p.busy && <span className="absolute inset-0 flex items-center justify-center bg-surface/40"><span className="h-6 w-6 animate-spin rounded-full border-[3px] border-brand-600 border-t-transparent" /></span>}
                    <span className="absolute left-1.5 top-1.5 rounded-[3px] bg-ink px-1.5 text-xs font-bold text-surface">{i + 1}</span>
                    {!p.busy && !p.found && <span className="absolute inset-x-1.5 bottom-1.5 rounded-[3px] bg-warn-soft px-1.5 py-0.5 text-[11px] font-semibold text-ink">{t('scan.checkCorners')}</span>}
                  </button>
                  <div className="mt-2 flex items-center justify-between gap-1">
                    <button type="button" className="btn-ghost !p-2" aria-label={t('scan.moveLeft')} disabled={i === 0} onClick={() => move(i, -1)}><Icon name="left" size={16} /></button>
                    <button type="button" className="btn-ghost !p-2" aria-label={t('scan.crop')} disabled={!p.quad.length} onClick={() => setEditing(p.id)}><Icon name="crop" size={16} /></button>
                    <button type="button" className="btn-ghost !p-2" aria-label={t('scan.rotate')} disabled={!p.quad.length} onClick={() => update(p.id, { turns: (p.turns + 1) % 4 })}><Icon name="rotRight" size={16} /></button>
                    <button type="button" className="btn-ghost !p-2" aria-label={t('scan.delete')} onClick={() => setPages((l) => l.filter((x) => x.id !== p.id))}><Icon name="trash" size={16} /></button>
                    <button type="button" className="btn-ghost !p-2" aria-label={t('scan.moveRight')} disabled={i === pages.length - 1} onClick={() => move(i, 1)}><Icon name="left" size={16} className="rotate-180" /></button>
                  </div>
                </li>
              ))}
              <li>
                <div className="flex h-full min-h-[12rem] flex-col gap-2">
                  <button type="button" className="btn-secondary flex-1 flex-col !gap-1 border-dashed" onClick={() => camRef.current?.click()}>
                    <Icon name="camera" size={22} /> {t('scan.addCamera')}
                  </button>
                  <button type="button" className="btn-ghost" onClick={() => galRef.current?.click()}>{t('scan.addGallery')}</button>
                </div>
              </li>
            </ol>
          </section>

          <aside aria-label={t('work.options')} className="card h-fit p-5 lg:sticky lg:top-20">
            <h2 className="mb-4 text-lg font-bold">{t('work.options')}</h2>
            <fieldset>
              <legend className="label">{t('scan.filter')}</legend>
              <div className="grid grid-cols-2 gap-2">
                {FILTERS.map((f) => (
                  <button key={f} type="button" aria-pressed={filter === f} onClick={() => setAllFilter(f)}
                    className={`btn !justify-start border ${filter === f ? 'border-brand-700 bg-brand-50 text-brand-800 dark:bg-brand-800/30 dark:text-brand-100' : 'border-line-strong bg-surface-raised text-ink'}`}>
                    {t(`scan.f.${f}`)}
                  </button>
                ))}
              </div>
              <p className="hint">{t(`scan.fHint.${filter}`)}</p>
            </fieldset>
            <label className="label mt-5" htmlFor="scan-paper">{t('scan.paper')}</label>
            <select id="scan-paper" className="field" value={paper} onChange={(e) => setPaper(e.target.value as ScanPaper)}>
              {PAPERS.map((p) => <option key={p} value={p}>{t(`scan.p.${p}`)}</option>)}
            </select>
            <label className="mt-4 flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={hq} onChange={(e) => setHq(e.target.checked)} className="h-4 w-4 accent-brand-700" />
              {t('scan.hq')}
            </label>
            <p className="hint">{t(hq ? 'scan.hqOn' : 'scan.hqOff')}</p>
            <button type="button" className="btn-primary mt-5 w-full !py-3.5 text-base" disabled={!ready || stage === 'busy' || pages.some((p) => p.busy)} onClick={run}>
              {stage === 'busy'
                ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" /> {t('work.processing')} {Math.round(progress * 100)}%</>
                : t('scan.makePdf', { count: pages.length })}
            </button>
            <button type="button" className="btn-ghost mt-3 w-full" onClick={reset}>{t('work.startOver')}</button>
          </aside>
        </div>
      )}

      {editPage && (
        <CropEditor
          page={editPage}
          onClose={() => setEditing(null)}
          onSave={(quad, turns, f) => { update(editPage.id, { quad, turns, filter: f }); setEditing(null) }}
        />
      )}
    </div>
  )
}

/* ---------------- editor sudut ---------------- */

function CropEditor({ page, onClose, onSave }: { page: Page; onClose: () => void; onSave: (q: NQuad, turns: number, f: ScanFilter) => void }) {
  const { t } = useTranslation()
  const [img, setImg] = useState<{ url: string; w: number; h: number } | null>(null)
  const [quad, setQuad] = useState<NQuad>(page.quad)
  const [turns, setTurns] = useState(page.turns)
  const [f, setF] = useState<ScanFilter>(page.filter)
  const [drag, setDrag] = useState<number | null>(null)
  const [notFound, setNotFound] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const srcRef = useRef<HTMLCanvasElement | null>(null)
  const lensRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const { decode, toCanvas } = await scanLib()
      const d = await decode(page.file, 1600)
      if (!alive) return
      const c = toCanvas(d)
      srcRef.current = c
      setImg({ url: c.toDataURL('image/jpeg', 0.85), w: d.width, h: d.height })
    })()
    return () => { alive = false }
  }, [page.file])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const point = (e: React.PointerEvent) => {
    const r = boxRef.current!.getBoundingClientRect()
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))] as [number, number]
  }

  const drawLens = (i: number, q: NQuad) => {
    const lens = lensRef.current, src = srcRef.current
    if (!lens || !src) return
    const ctx = lens.getContext('2d')!
    const z = 3, s = lens.width
    const cx = q[i][0] * src.width, cy = q[i][1] * src.height
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, s, s)
    ctx.drawImage(src, cx - s / (2 * z), cy - s / (2 * z), s / z, s / z, 0, 0, s, s)
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.moveTo(s / 2, 0); ctx.lineTo(s / 2, s); ctx.moveTo(0, s / 2); ctx.lineTo(s, s / 2); ctx.stroke()
  }

  const onMove = (e: React.PointerEvent) => {
    if (drag === null) return
    const n = quad.map((p, i) => (i === drag ? point(e) : p)) as NQuad
    setQuad(n)
    drawLens(drag, n)
  }

  const auto = async () => {
    const { decode } = await scanLib()
    const { detectQuad } = await scanCore()
    const d = await decode(page.file, 900)
    const q = detectQuad(d)
    if (q) { setQuad(q.map((p) => [p.x / d.width, p.y / d.height])); setNotFound(false) } else setNotFound(true)
  }

  const nudge = (i: number, dx: number, dy: number) =>
    setQuad((q) => q.map((p, j) => (j === i ? [Math.min(1, Math.max(0, p[0] + dx)), Math.min(1, Math.max(0, p[1] + dy))] : p)) as NQuad)

  const lensLeft = drag !== null && quad[drag][0] < 0.5

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#14121a] text-white" role="dialog" aria-modal="true" aria-label={t('scan.crop')}>
      <div className="flex items-center gap-2 px-3 py-2" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}>
        <button type="button" className="btn !text-white hover:bg-white/10" onClick={onClose}>{t('scan.cancel')}</button>
        <p className="flex-1 truncate text-center text-sm font-semibold">{t('scan.dragCorners')}</p>
        <button type="button" className="btn bg-white !text-[#14121a]" onClick={() => onSave(quad, turns, f)}>{t('scan.apply')}</button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center p-6">
        {!img && <span className="h-8 w-8 animate-spin rounded-full border-4 border-white border-t-transparent" />}
        {img && (
          <div ref={boxRef} className="relative max-h-full max-w-full touch-none select-none"
            style={{ aspectRatio: `${img.w} / ${img.h}`, height: img.h / img.w > 1 ? '100%' : 'auto', width: img.h / img.w > 1 ? 'auto' : '100%' }}
            onPointerMove={onMove} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}>
            <img src={img.url} alt="" className="block h-full w-full" draggable={false} />
            <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
              <path fillRule="evenodd" fill="rgba(0,0,0,.45)"
                d={`M0 0H1000V1000H0Z M${quad.map((p) => `${p[0] * 1000} ${p[1] * 1000}`).join(' L')}Z`} />
              <polygon points={quad.map((p) => `${p[0] * 1000},${p[1] * 1000}`).join(' ')} fill="none" stroke="#a78bfa" strokeWidth="3" vectorEffect="non-scaling-stroke" />
            </svg>
            {quad.map((p, i) => (
              <button key={i} type="button" aria-label={t('scan.corner', { n: i + 1 })}
                className={`absolute h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-[#7c5cff]/40 shadow-lg ${drag === i ? 'scale-110' : ''}`}
                style={{ left: `${p[0] * 100}%`, top: `${p[1] * 100}%`, touchAction: 'none' }}
                onPointerDown={(e) => { e.preventDefault(); boxRef.current?.setPointerCapture(e.pointerId); setDrag(i); drawLens(i, quad) }}
                onKeyDown={(e) => {
                  const k = e.shiftKey ? 0.02 : 0.004
                  const m: Record<string, [number, number]> = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, -k], ArrowDown: [0, k] }
                  if (m[e.key]) { e.preventDefault(); nudge(i, ...m[e.key]) }
                }} />
            ))}
          </div>
        )}
        <canvas ref={lensRef} width={132} height={132} aria-hidden="true"
          className={`pointer-events-none absolute top-4 h-[132px] w-[132px] rounded-full border-[3px] border-white shadow-xl ${drag === null ? 'hidden' : ''} ${lensLeft ? 'right-4' : 'left-4'}`} />
      </div>

      <div className="space-y-3 px-3 pt-2" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        {notFound && <p role="status" className="text-center text-sm text-amber-300">{t('scan.notFound')}</p>}
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className="btn bg-white/10 !text-white hover:bg-white/20" onClick={auto}>{t('scan.auto')}</button>
          <button type="button" className="btn bg-white/10 !text-white hover:bg-white/20" onClick={() => setQuad([[0, 0], [1, 0], [1, 1], [0, 1]])}>{t('scan.full')}</button>
          <button type="button" className="btn bg-white/10 !text-white hover:bg-white/20" onClick={() => setTurns((x) => (x + 1) % 4)}>
            <Icon name="rotRight" size={16} /> {turns ? `${turns * 90}°` : t('scan.rotate')}
          </button>
        </div>
        <div className="flex gap-2 overflow-x-auto sm:justify-center" role="group" aria-label={t('scan.filter')}>
          {FILTERS.map((x) => (
            <button key={x} type="button" aria-pressed={f === x} onClick={() => setF(x)}
              className={`btn shrink-0 ${f === x ? 'bg-[#7c5cff] !text-white' : 'bg-white/10 !text-white hover:bg-white/20'}`}>{t(`scan.f.${x}`)}</button>
          ))}
        </div>
      </div>
    </div>
  )
}
