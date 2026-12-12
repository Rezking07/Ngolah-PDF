import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DEFAULT_IMAGE_OPTS, fromPt, type ImagePageOptions, type LengthUnit, rotDims, type SheetManual, toPt, turn } from '../lib/pdf/imageLayout'
import { DEFAULT_GAP_PT, drawOrder, freeSpot, rectToManual, type SheetRect } from '../lib/pdf/sheetLayout'
import type { FileItem } from '../lib/types'
import { NumberInput, sheetPacks } from '../tools/options'
import { type Box, CORNERS, CURSOR, EDGES, type Handle, HANDLE_POS, keepOnPage, MIN_PT, printDpi, REAL_SCALE, resizeBox, SNAP_PX, snapBox } from './boxMath'
import { RealSizeNote, RealZoomToggle, RotateButtons, SizeBadge } from './EditorBits'
import { Icon } from './Icons'
import { RotImg } from './RotImg'

const UNIT_LABEL: Record<LengthUnit, string> = { mm: 'mm', cm: 'cm', in: 'inci' }
const round = (v: number, unit: LengthUnit) => {
  const f = unit === 'mm' ? 1 : unit === 'cm' ? 10 : 100
  return Math.round(v * f) / f
}

/** URL objek untuk foto asli (lebih tajam dari thumbnail): dibuat sekali per foto, dibuang saat foto hilang atau editor ditutup. */
function useObjectUrls(files: FileItem[]) {
  const cache = useRef(new Map<string, string>())
  const [urls, setUrls] = useState<Record<string, string>>({})
  useEffect(() => {
    const ids = new Set(files.map((f) => f.id))
    let changed = false
    for (const f of files) {
      if (!cache.current.has(f.id)) {
        cache.current.set(f.id, URL.createObjectURL(f.file))
        changed = true
      }
    }
    for (const [id, u] of cache.current) {
      if (!ids.has(id)) {
        URL.revokeObjectURL(u)
        cache.current.delete(id)
        changed = true
      }
    }
    if (changed) setUrls(Object.fromEntries(cache.current))
  }, [files])
  useEffect(() => {
    const c = cache.current
    return () => c.forEach((u) => URL.revokeObjectURL(u))
  }, [])
  return urls
}

/**
 * Editor "banyak foto per lembar": satu lembar kertas berisi beberapa foto yang bisa digeser dan diubah ukurannya.
 * Begitu satu foto diubah, letak semua foto di kelompok itu dibekukan supaya foto lain tidak ikut berpindah.
 */
export default function SheetEditor({ files, startId, options, onChange, onClose }: {
  files: FileItem[]
  startId: string
  options: ImagePageOptions
  onChange: (o: ImagePageOptions) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const opts = useMemo(() => ({ ...DEFAULT_IMAGE_OPTS, ...options }), [options])
  const unit = opts.unit ?? 'cm'
  const m = opts.margin
  const gap = opts.gap ?? DEFAULT_GAP_PT
  const packs = useMemo(() => sheetPacks(files, opts), [files, opts])
  const [sel, setSel] = useState(startId)
  const entry = packs.find((p) => p.group.some((f) => f.id === sel)) ?? packs[0]
  const group = entry?.group ?? []
  const P = entry?.pack
  const rect = P?.rects[sel]
  const page = rect?.page ?? 0
  const [lock, setLock] = useState(true)
  const [real, setReal] = useState(false)
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] })
  const urls = useObjectUrls(group)
  const drag = useRef<{ kind: 'move' | Handle; x: number; y: number; start: Box } | null>(null)

  useEffect(() => {
    const d = dialog.current!
    if (!d.open) d.showModal()
    const close = () => onClose()
    d.addEventListener('close', close)
    return () => d.removeEventListener('close', close)
  }, [onClose])

  const stage = useRef<HTMLDivElement>(null)
  const [avail, setAvail] = useState({ w: 600, h: 500 })
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const measure = () => setAvail({ w: el.clientWidth - 48, h: Math.min(window.innerHeight * 0.62, 680) - 48 })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  if (!P || !rect) return null
  const { pw, ph } = P
  const s = real ? REAL_SCALE : Math.max(0.05, Math.min(avail.w / pw, avail.h / ph))
  const px = (v: number) => `${v * s}px`
  const rotOf = (id: string) => opts.rotations?.[id] ?? 0
  const onPage = drawOrder(group.filter((f) => P.rects[f.id].page === page), P.rects)
  const box: Box = { l: rect.l, t: rect.t, w: rect.w, h: rect.h }

  /** Bekukan letak semua foto kelompok ini, lalu terapkan perubahan untuk foto-foto yang diberikan. */
  const commit = (changes: Record<string, SheetRect>, extra: Partial<ImagePageOptions> = {}) => {
    const next: Record<string, SheetManual> = { ...(options.sheetLayouts ?? {}) }
    for (const f of group) next[f.id] = rectToManual(changes[f.id] ?? P.rects[f.id], pw, ph)
    onChange({ ...options, ...extra, sheetLayouts: next })
  }
  /** Foto yang sedang diubah naik ke paling atas (seperti aplikasi desain). */
  const topZ = () => {
    const others = group.filter((f) => f.id !== sel && P.rects[f.id].page === rect.page).map((f) => P.rects[f.id].z)
    const max = Math.max(0, ...others)
    return rect.z > max ? rect.z : max + 1
  }
  const commitBox = (b: Box) => commit({ [sel]: { ...b, page: rect.page, z: topZ() } })

  /** Putar 90°. Bila susunan sudah diatur sendiri, foto berputar di titik tengahnya; bila belum, lembar disusun ulang. */
  const rotate = (dir: 1 | -1) => {
    const rotations = { ...(options.rotations ?? {}), [sel]: turn(rotOf(sel), dir) }
    if (!group.some((f) => options.sheetLayouts?.[f.id])) return onChange({ ...options, rotations })
    const cx = box.l + box.w / 2
    const cy = box.t + box.h / 2
    commit({ [sel]: { l: cx - box.h / 2, t: cy - box.w / 2, w: box.h, h: box.w, page: rect.page, z: topZ() } }, { rotations })
  }

  const select = (id: string) => setSel(id)

  /* ---------- tempel ke tepi kertas, margin, tengah, dan foto lain ---------- */
  const snap = (b: Box, off: boolean) => {
    if (off) {
      setGuides({ v: [], h: [] })
      return b
    }
    const xs = [0, m, pw / 2, pw - m, pw]
    const ys = [0, m, ph / 2, ph - m, ph]
    for (const f of onPage) {
      if (f.id === sel) continue
      const r = P.rects[f.id]
      xs.push(r.l, r.l + r.w, r.l - gap, r.l + r.w + gap)
      ys.push(r.t, r.t + r.h, r.t - gap, r.t + r.h + gap)
    }
    const res = snapBox(b, xs, ys, { x: [pw / 2], y: [ph / 2] }, SNAP_PX / s)
    setGuides(res.guides)
    return res.box
  }

  /* ---------- geser & tarik ---------- */
  const onPointerDown = (id: string, kind: 'move' | Handle) => (e: React.PointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const r = P.rects[id]
    if (id !== sel) select(id)
    drag.current = { kind, x: e.clientX, y: e.clientY, start: { l: r.l, t: r.t, w: r.w, h: r.h } }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = (e.clientX - d.x) / s
    const dy = (e.clientY - d.y) / s
    if (d.kind === 'move') commitBox(keepOnPage(snap({ ...d.start, l: d.start.l + dx, t: d.start.t + dy }, e.altKey), pw, ph))
    else commitBox(resizeBox(d.start, d.kind, dx, dy, !lock || e.shiftKey))
  }
  const onPointerUp = () => {
    drag.current = null
    setGuides({ v: [], h: [] })
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = toPt(e.shiftKey ? 10 : 1, 'mm')
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    if (moves[e.key]) {
      e.preventDefault()
      commitBox({ ...box, l: box.l + moves[e.key][0], t: box.t + moves[e.key][1] })
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault()
      rotate(e.shiftKey ? -1 : 1)
    } else if (e.key === '+' || e.key === '=' || e.key === '-') {
      e.preventDefault()
      const f = e.key === '-' ? 1 / 1.05 : 1.05
      const w = Math.max(MIN_PT, box.w * f)
      const h = w * (box.h / box.w)
      commitBox({ l: box.l + (box.w - w) / 2, t: box.t + (box.h - h) / 2, w, h })
    }
  }

  /* ---------- angka ---------- */
  const num = (pt: number) => round(fromPt(pt, unit), unit)
  const setNum = (key: 'l' | 't' | 'w' | 'h', v: number | null) => {
    if (v == null || !Number.isFinite(v)) return
    const pt = toPt(v, unit)
    const b = { ...box }
    if (key === 'l') b.l = pt
    if (key === 't') b.t = pt
    if (key === 'w' && pt >= MIN_PT) {
      if (lock) b.h = pt * (box.h / box.w)
      b.w = pt
    }
    if (key === 'h' && pt >= MIN_PT) {
      if (lock) b.w = pt * (box.w / box.h)
      b.h = pt
    }
    commitBox(b)
  }

  /* ---------- pindah lembar & tombol cepat ---------- */
  const moveToSheet = (to: number) => {
    const others = group.filter((f) => f.id !== sel && P.rects[f.id].page === to).map((f) => P.rects[f.id])
    const spot = freeSpot(others, box.w, box.h, opts)
    const z = Math.max(0, ...group.filter((f) => P.rects[f.id].page === to).map((f) => P.rects[f.id].z)) + 1
    commit({ [sel]: { ...box, ...(spot ?? {}), page: to, z } })
  }
  const sameSizeAll = () => {
    // semua foto memakai ukuran foto ini, lalu disusun ulang otomatis
    const me = group.find((f) => f.id === sel)!
    const [nw, nh] = rotDims(me.imgW ?? 1, me.imgH ?? 1, rotOf(sel))
    const natural = Math.abs(box.h / box.w - nh / nw) < 0.01
    const next = { ...(options.sheetLayouts ?? {}) }
    for (const f of group) delete next[f.id]
    onChange({ ...options, imageSize: 'custom', imageW: num(box.w), imageH: natural ? null : num(box.h), sheetLayouts: next })
  }
  const rearrange = () => {
    const next = { ...(options.sheetLayouts ?? {}) }
    for (const f of group) delete next[f.id]
    onChange({ ...options, sheetLayouts: next })
  }
  const manual = group.some((f) => options.sheetLayouts?.[f.id])
  const goPage = (d: number) => {
    const to = Math.min(P.pages - 1, Math.max(0, page + d))
    const first = group.find((f) => P.rects[f.id].page === to)
    if (first) setSel(first.id)
  }
  const selected = group.find((f) => f.id === sel)!

  return (
    <dialog
      ref={dialog}
      aria-labelledby="sheet-editor-title"
      className="m-auto w-[calc(100%-1.5rem)] max-w-6xl rounded-card bg-surface-raised p-0 text-ink shadow-lift backdrop:bg-ink/50"
    >
      <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
        <h2 id="sheet-editor-title" className="text-lg font-bold">{t('layout.sheetTitle')}</h2>
        <span className="min-w-0 truncate text-sm text-ink-muted">{t('layout.sheetSub', { photos: group.length, sheets: P.pages })}</span>
        <button type="button" className="btn-ghost ml-auto !p-2" onClick={() => dialog.current?.close()} aria-label={t('layout.close')}>
          <Icon name="x" />
        </button>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0 overflow-hidden bg-surface-sunken">
          <div ref={stage} className="flex overflow-auto p-6" style={{ height: real ? Math.min(window.innerHeight * 0.62, 680) : Math.min(window.innerHeight * 0.62, 680, ph * s + 48 + (avail.w < 500 ? 0 : 160)) }}>
            <div
              className="relative m-auto shrink-0 bg-white shadow-lift ring-1 ring-line-strong"
              style={{ width: pw * s, height: ph * s, touchAction: 'none' }}
              data-testid="sheet-page"
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              {m > 0 && (
                <div className="pointer-events-none absolute border border-dashed border-line-strong" style={{ left: m * s, top: m * s, right: m * s, bottom: m * s }} />
              )}
              {urls[sel] && <RotImg src={urls[sel]} rot={rotOf(sel)} {...box} x={px} y={px} className="pointer-events-none opacity-25" />}
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                {onPage.map((f) => {
                  const r = P.rects[f.id]
                  return urls[f.id] ? (
                    <RotImg key={f.id} src={urls[f.id]} rot={rotOf(f.id)} {...r} x={px} y={px} />
                  ) : null
                })}
              </div>
              {guides.v.map((x) => <div key={`v${x}`} className="pointer-events-none absolute inset-y-0 w-px bg-cat-media" style={{ left: x * s }} />)}
              {guides.h.map((y) => <div key={`h${y}`} className="pointer-events-none absolute inset-x-0 h-px bg-cat-media" style={{ top: y * s }} />)}
              {onPage.map((f) => {
                const r = P.rects[f.id]
                const active = f.id === sel
                return (
                  <div
                    key={f.id}
                    role="slider"
                    tabIndex={0}
                    aria-label={`${f.name}. ${t('layout.photoHandle')}`}
                    aria-valuetext={`${num(r.w)} × ${num(r.h)} ${UNIT_LABEL[unit]}`}
                    aria-valuenow={Math.round(r.w)}
                    data-testid="sheet-photo"
                    data-active={active || undefined}
                    className={`absolute cursor-move ${active ? 'z-10 outline outline-2 outline-brand-600 focus-visible:outline-4' : 'outline outline-1 outline-transparent hover:outline-brand-500/60 focus-visible:outline-2 focus-visible:outline-brand-600'}`}
                    style={{ left: r.l * s, top: r.t * s, width: r.w * s, height: r.h * s }}
                    onPointerDown={onPointerDown(f.id, 'move')}
                    onFocus={() => f.id !== sel && select(f.id)}
                    onKeyDown={onKeyDown}
                  >
                    {active && <SizeBadge w={r.w} h={r.h} unit={unit} />}
                    {active && [...CORNERS, ...(lock ? [] : EDGES)].map((hd) => (
                      <span key={hd} data-handle={hd} onPointerDown={onPointerDown(f.id, hd)}
                        className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-[3px] border-2 border-brand-600 bg-white shadow-card"
                        style={{ left: `${HANDLE_POS[hd][0] * 100}%`, top: `${HANDLE_POS[hd][1] * 100}%`, cursor: CURSOR[hd], touchAction: 'none' }} />
                    ))}
                    {active && lock && EDGES.map((hd) => (
                      <span key={hd} data-handle={hd} onPointerDown={onPointerDown(f.id, hd)}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-card ring-2 ring-brand-600 ${hd === 'n' || hd === 's' ? 'h-1.5 w-5' : 'h-5 w-1.5'}`}
                        style={{ left: `${HANDLE_POS[hd][0] * 100}%`, top: `${HANDLE_POS[hd][1] * 100}%`, cursor: CURSOR[hd], touchAction: 'none' }} />
                    ))}
                  </div>
                )
              })}
            </div>
          </div>
          <p className="px-6 pb-4 text-xs leading-relaxed text-ink-muted">{t('layout.sheetHelp')}</p>
        </div>

        <div className="border-t border-line p-5 lg:border-l lg:border-t-0">
          <p className="mb-1 text-sm font-semibold">{t('layout.selected')}</p>
          <p className="mb-4 truncate text-sm text-ink-muted">{selected.name}</p>
          <RealSizeNote w={box.w} h={box.h} unit={unit} dpi={printDpi(selected.imgW ?? 1, selected.imgH ?? 1, box.w, box.h, rotOf(sel))} />
          <RotateButtons onRotate={rotate} />
          <fieldset className="mb-4">
            <legend className="label">{t('layout.size')}</legend>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-ink-muted">{t('opt.width')}
                <NumberInput value={num(box.w)} onChange={(v) => setNum('w', v)} label={`${t('opt.width')} (${UNIT_LABEL[unit]})`} />
              </label>
              <label className="text-xs text-ink-muted">{t('opt.height')}
                <NumberInput value={num(box.h)} onChange={(v) => setNum('h', v)} label={`${t('opt.height')} (${UNIT_LABEL[unit]})`} />
              </label>
            </div>
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} className="accent-[rgb(var(--brand-700))]" />
              {t('layout.lock')}
            </label>
          </fieldset>
          <fieldset className="mb-5">
            <legend className="label">{t('layout.position')}</legend>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-ink-muted">{t('layout.fromLeft')}
                <NumberInput value={num(box.l)} onChange={(v) => setNum('l', v)} label={`${t('layout.fromLeft')} (${UNIT_LABEL[unit]})`} />
              </label>
              <label className="text-xs text-ink-muted">{t('layout.fromTop')}
                <NumberInput value={num(box.t)} onChange={(v) => setNum('t', v)} label={`${t('layout.fromTop')} (${UNIT_LABEL[unit]})`} />
              </label>
            </div>
          </fieldset>
          <div className="grid gap-2">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn-secondary !px-2 text-sm" onClick={() => moveToSheet(rect.page - 1)} disabled={rect.page === 0}>
                <Icon name="left" size={16} /> {t('layout.toPrevSheet')}
              </button>
              <button type="button" className="btn-secondary !px-2 text-sm" onClick={() => moveToSheet(rect.page + 1)}
                disabled={rect.page === P.pages - 1 && group.filter((f) => P.rects[f.id].page === rect.page).length === 1}>
                {rect.page === P.pages - 1 ? t('layout.toNewSheet') : t('layout.toNextSheet')} <Icon name="left" size={16} className="rotate-180" />
              </button>
            </div>
            {group.length > 1 && (
              <button type="button" className="btn-secondary !justify-start" onClick={sameSizeAll}>
                <Icon name="copy" size={18} /> {t('layout.sameSizeAll')}
              </button>
            )}
            <button type="button" className="btn-ghost !justify-start" onClick={rearrange} disabled={!manual}>
              <Icon name="rotLeft" size={18} /> {t('layout.rearrange')}
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-3">
        {P.pages > 1 && (
          <div className="flex items-center gap-2">
            <button type="button" className="btn-ghost !p-2" onClick={() => goPage(-1)} disabled={page === 0} aria-label={t('layout.prevSheet')}><Icon name="left" /></button>
            <span className="text-sm tabular-nums text-ink-muted" data-testid="sheet-counter">{t('layout.sheetCounter', { n: page + 1, total: P.pages })}</span>
            <button type="button" className="btn-ghost !p-2" onClick={() => goPage(1)} disabled={page === P.pages - 1} aria-label={t('layout.nextSheet')}><Icon name="left" className="rotate-180" /></button>
          </div>
        )}
        <RealZoomToggle on={real} onToggle={() => setReal((r) => !r)} />
        <button type="button" className="btn-primary ml-auto px-6" onClick={() => dialog.current?.close()}>{t('layout.done')}</button>
      </div>
    </dialog>
  )
}
