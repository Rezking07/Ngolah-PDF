import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  DEFAULT_IMAGE_OPTS, fromPt, imageLayout, type ImagePageOptions, type LengthUnit, type ManualPlacement, toPlacement, toPt,
} from '../lib/pdf/imageLayout'
import type { FileItem } from '../lib/types'
import { NumberInput } from '../tools/options'
import { Icon } from './Icons'

type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
const CORNERS: Handle[] = ['nw', 'ne', 'se', 'sw']
const EDGES: Handle[] = ['n', 'e', 's', 'w']
const CURSOR: Record<Handle, string> = {
  nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize',
}
const HANDLE_POS: Record<Handle, [number, number]> = {
  nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5],
}
const UNIT_LABEL: Record<LengthUnit, string> = { mm: 'mm', cm: 'cm', in: 'inci' }
const MIN_PT = toPt(5, 'mm')
const SNAP_PX = 7
const KEEP_PT = toPt(10, 'mm')

/** Kotak foto dalam pt, diukur dari kiri-atas halaman. */
interface Box { l: number; t: number; w: number; h: number }

const round = (v: number, unit: LengthUnit) => {
  const f = unit === 'mm' ? 1 : unit === 'cm' ? 10 : 100
  return Math.round(v * f) / f
}

export default function LayoutEditor({ files, startId, options, onChange, onClose }: {
  files: FileItem[]
  startId: string
  options: ImagePageOptions
  onChange: (o: ImagePageOptions) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const images = files.filter((f) => f.kind === 'image' && f.imgW && f.imgH && !f.broken)
  const [id, setId] = useState(startId)
  const index = Math.max(0, images.findIndex((f) => f.id === id))
  const item = images[index]
  const opts = useMemo(() => ({ ...DEFAULT_IMAGE_OPTS, ...options }), [options])
  const unit = opts.unit ?? 'cm'
  const [lock, setLock] = useState(true)
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] })

  // ukuran tampilan foto penuh (bukan thumbnail) untuk editor
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    if (!item) return
    const url = URL.createObjectURL(item.file)
    setSrc(url)
    return () => URL.revokeObjectURL(url)
  }, [item])

  useEffect(() => {
    const d = dialog.current!
    if (!d.open) d.showModal()
    const close = () => onClose()
    d.addEventListener('close', close)
    return () => d.removeEventListener('close', close)
  }, [onClose])

  // skala tampilan: halaman dimuat ke dalam area panggung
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

  const iw = (item?.imgW ?? 1) * 0.75
  const ih = (item?.imgH ?? 1) * 0.75
  const manual = item ? opts.layouts?.[item.id] ?? null : null
  const L = imageLayout(iw, ih, opts, manual)
  const { pw, ph } = L
  const m = opts.margin
  const s = Math.max(0.05, Math.min(avail.w / pw, avail.h / ph))
  const box: Box = { l: L.x, t: ph - L.y - L.h, w: L.w, h: L.h }

  const setPlacement = useCallback((p: ManualPlacement | null, forId = item?.id) => {
    if (!forId) return
    const layouts = { ...(options.layouts ?? {}) }
    if (p) layouts[forId] = p
    else delete layouts[forId]
    onChange({ ...options, layouts })
  }, [item?.id, onChange, options])

  const commitBox = (b: Box) => setPlacement({ cx: (b.l + b.w / 2) / pw, cy: (b.t + b.h / 2) / ph, wf: b.w / pw, ratio: b.h / b.w })

  /* ---------- tempel otomatis ke tepi, margin, dan tengah ---------- */
  const snap = (b: Box, axes: { x: boolean; y: boolean }, off: boolean) => {
    const tol = SNAP_PX / s
    const v: number[] = []
    const h: number[] = []
    const out = { ...b }
    if (!off && axes.x) {
      const targets = [0, m, pw / 2, pw - m, pw].filter((x, i, a) => a.indexOf(x) === i)
      let best: { d: number; shift: number; line: number } | null = null
      for (const [edge, val] of [['l', b.l], ['c', b.l + b.w / 2], ['r', b.l + b.w]] as const) {
        for (const tx of targets) {
          if (edge === 'c' && tx !== pw / 2) continue
          const d = Math.abs(val - tx)
          if (d < tol && (!best || d < best.d)) best = { d, shift: tx - val, line: tx }
        }
      }
      if (best) {
        out.l += best.shift
        v.push(best.line)
      }
    }
    if (!off && axes.y) {
      const targets = [0, m, ph / 2, ph - m, ph].filter((y, i, a) => a.indexOf(y) === i)
      let best: { d: number; shift: number; line: number } | null = null
      for (const [edge, val] of [['t', b.t], ['c', b.t + b.h / 2], ['b', b.t + b.h]] as const) {
        for (const ty of targets) {
          if (edge === 'c' && ty !== ph / 2) continue
          const d = Math.abs(val - ty)
          if (d < tol && (!best || d < best.d)) best = { d, shift: ty - val, line: ty }
        }
      }
      if (best) {
        out.t += best.shift
        h.push(best.line)
      }
    }
    setGuides({ v, h })
    return out
  }

  /* ---------- geser & tarik ---------- */
  const drag = useRef<{ kind: 'move' | Handle; x: number; y: number; start: Box } | null>(null)

  const onPointerDown = (kind: 'move' | Handle) => (e: React.PointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { kind, x: e.clientX, y: e.clientY, start: box }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = (e.clientX - d.x) / s
    const dy = (e.clientY - d.y) / s
    const b0 = d.start
    if (d.kind === 'move') {
      const b = snap({ ...b0, l: b0.l + dx, t: b0.t + dy }, { x: true, y: true }, e.altKey)
      // sisakan sedikit foto di atas kertas supaya tidak hilang dari pandangan
      const keepX = Math.min(b.w, KEEP_PT), keepY = Math.min(b.h, KEEP_PT)
      b.l = Math.min(pw - keepX, Math.max(keepX - b.w, b.l))
      b.t = Math.min(ph - keepY, Math.max(keepY - b.h, b.t))
      commitBox(b)
      return
    }
    const free = !lock || e.shiftKey
    const ratio = b0.h / b0.w
    const [hx, hy] = HANDLE_POS[d.kind]
    let { l, t: top, w, h } = b0
    if (CORNERS.includes(d.kind)) {
      // sudut: titik seberang jadi jangkar
      const ax = hx === 0 ? b0.l + b0.w : b0.l
      const ay = hy === 0 ? b0.t + b0.h : b0.t
      const px = (hx === 0 ? b0.l : b0.l + b0.w) + dx
      const py = (hy === 0 ? b0.t : b0.t + b0.h) + dy
      w = Math.max(MIN_PT, hx === 0 ? ax - px : px - ax)
      h = Math.max(MIN_PT, hy === 0 ? ay - py : py - ay)
      if (!free) {
        // ikuti arah tarikan yang paling jauh, rasio tetap
        if (w * ratio > h) h = w * ratio
        else w = h / ratio
      }
      l = hx === 0 ? ax - w : ax
      top = hy === 0 ? ay - h : ay
    } else if (d.kind === 'e' || d.kind === 'w') {
      w = Math.max(MIN_PT, d.kind === 'e' ? b0.w + dx : b0.w - dx)
      l = d.kind === 'w' ? b0.l + b0.w - w : b0.l
      if (!free) {
        h = w * ratio
        top = b0.t + (b0.h - h) / 2
      }
    } else {
      h = Math.max(MIN_PT, d.kind === 's' ? b0.h + dy : b0.h - dy)
      top = d.kind === 'n' ? b0.t + b0.h - h : b0.t
      if (!free) {
        w = h / ratio
        l = b0.l + (b0.w - w) / 2
      }
    }
    commitBox({ l, t: top, w, h })
  }

  const onPointerUp = () => {
    drag.current = null
    setGuides({ v: [], h: [] })
  }

  /* ---------- keyboard ---------- */
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = toPt(e.shiftKey ? 10 : 1, 'mm')
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    if (moves[e.key]) {
      e.preventDefault()
      commitBox({ ...box, l: box.l + moves[e.key][0], t: box.t + moves[e.key][1] })
    } else if (e.key === '+' || e.key === '=' || e.key === '-') {
      e.preventDefault()
      const f = e.key === '-' ? 1 / 1.05 : 1.05
      const w = Math.max(MIN_PT, box.w * f)
      const h = w * (box.h / box.w)
      commitBox({ l: box.l + (box.w - w) / 2, t: box.t + (box.h - h) / 2, w, h })
    }
  }

  /* ---------- tombol cepat ---------- */
  const fitPlacement = (f: FileItem) => {
    const o = { ...opts, imageSize: 'fit' as const, position: 'center' as const }
    return toPlacement(imageLayout(f.imgW! * 0.75, f.imgH! * 0.75, o))
  }
  const coverPlacement = (f: FileItem): ManualPlacement => {
    const w = f.imgW! * 0.75
    const h = f.imgH! * 0.75
    const P = imageLayout(w, h, opts)
    const k = Math.max(P.pw / w, P.ph / h)
    return { cx: 0.5, cy: 0.5, wf: (w * k) / P.pw, ratio: h / w }
  }
  const applyToAll = () => {
    const cur = toPlacement(L)
    const layouts = { ...(options.layouts ?? {}) }
    for (const f of images) {
      const natural = f.imgH! / f.imgW!
      const stretched = Math.abs(cur.ratio - ih / iw) > 0.01
      layouts[f.id] = { ...cur, ratio: stretched ? cur.ratio : natural }
    }
    onChange({ ...options, layouts })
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

  if (!item) return null
  const go = (d: number) => setId(images[(index + d + images.length) % images.length].id)

  return (
    <dialog
      ref={dialog}
      aria-labelledby="layout-editor-title"
      className="m-auto w-[calc(100%-1.5rem)] max-w-6xl rounded-card bg-surface-raised p-0 text-ink shadow-lift backdrop:bg-ink/50"
    >
      <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
        <h2 id="layout-editor-title" className="text-lg font-bold">{t('layout.title')}</h2>
        <span className="min-w-0 truncate text-sm text-ink-muted">{item.name}</span>
        <button type="button" className="btn-ghost ml-auto !p-2" onClick={() => dialog.current?.close()} aria-label={t('layout.close')}>
          <Icon name="x" />
        </button>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_17rem]">
        {/* panggung */}
        <div className="min-w-0 overflow-hidden bg-surface-sunken">
          <div ref={stage} className="flex items-center justify-center p-6" style={{ height: Math.min(window.innerHeight * 0.62, 680, ph * s + 48 + (avail.w < 500 ? 0 : 160)) }}>
            <div
              className="relative bg-white shadow-lift ring-1 ring-line-strong"
              style={{ width: pw * s, height: ph * s, touchAction: 'none' }}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              {/* area cetak (margin) */}
              {m > 0 && (
                <div className="pointer-events-none absolute border border-dashed border-line-strong" style={{ left: m * s, top: m * s, right: m * s, bottom: m * s }} />
              )}
              {/* foto (bagian di luar kertas tampak samar, seperti di aplikasi desain) */}
              {src && (
                <img src={src} alt="" draggable={false} className="pointer-events-none absolute max-w-none opacity-25"
                  style={{ left: box.l * s, top: box.t * s, width: box.w * s, height: box.h * s }} />
              )}
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                {src && (
                  <img src={src} alt="" draggable={false} className="absolute max-w-none"
                    style={{ left: box.l * s, top: box.t * s, width: box.w * s, height: box.h * s }} />
                )}
              </div>
              {/* garis bantu tempel */}
              {guides.v.map((x) => <div key={`v${x}`} className="pointer-events-none absolute inset-y-0 w-px bg-cat-media" style={{ left: x * s }} />)}
              {guides.h.map((y) => <div key={`h${y}`} className="pointer-events-none absolute inset-x-0 h-px bg-cat-media" style={{ top: y * s }} />)}
              {/* bingkai pilihan + pegangan */}
              <div
                role="slider"
                tabIndex={0}
                aria-label={t('layout.photoHandle')}
                aria-valuetext={`${num(box.w)} × ${num(box.h)} ${UNIT_LABEL[unit]}`}
                aria-valuenow={Math.round(box.w)}
                data-testid="layout-photo"
                className="absolute cursor-move outline outline-2 outline-brand-600 focus-visible:outline-4"
                style={{ left: box.l * s, top: box.t * s, width: box.w * s, height: box.h * s }}
                onPointerDown={onPointerDown('move')}
                onKeyDown={onKeyDown}
              >
                {[...CORNERS, ...(lock ? [] : EDGES)].map((hd) => (
                  <span
                    key={hd}
                    data-handle={hd}
                    onPointerDown={onPointerDown(hd)}
                    className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-[3px] border-2 border-brand-600 bg-white shadow-card"
                    style={{ left: `${HANDLE_POS[hd][0] * 100}%`, top: `${HANDLE_POS[hd][1] * 100}%`, cursor: CURSOR[hd], touchAction: 'none' }}
                  />
                ))}
                {lock && EDGES.map((hd) => (
                  <span
                    key={hd}
                    data-handle={hd}
                    onPointerDown={onPointerDown(hd)}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-card ring-2 ring-brand-600 ${hd === 'n' || hd === 's' ? 'h-1.5 w-5' : 'h-5 w-1.5'}`}
                    style={{ left: `${HANDLE_POS[hd][0] * 100}%`, top: `${HANDLE_POS[hd][1] * 100}%`, cursor: CURSOR[hd], touchAction: 'none' }}
                  />
                ))}
              </div>
            </div>
          </div>
          <p className="px-6 pb-4 text-xs leading-relaxed text-ink-muted">{t('layout.help')}</p>
        </div>

        {/* panel samping */}
        <div className="border-t border-line p-5 lg:border-l lg:border-t-0">
          <p className="mb-4 text-sm text-ink-muted">
            {t('layout.page')} <span className="whitespace-nowrap font-semibold text-ink">{String(num(pw)).replace('.', ',')} × {String(num(ph)).replace('.', ',')} {UNIT_LABEL[unit]}</span>
          </p>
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
            <button type="button" className="btn-secondary !justify-start" onClick={() => commitBox({ ...box, l: (pw - box.w) / 2, t: (ph - box.h) / 2 })}>
              <Icon name="organize" size={18} /> {t('layout.center')}
            </button>
            <button type="button" className="btn-secondary !justify-start" onClick={() => setPlacement(fitPlacement(item))}>
              <Icon name="compress" size={18} /> {t('layout.fit')}
            </button>
            <button type="button" className="btn-secondary !justify-start" onClick={() => setPlacement(coverPlacement(item))}>
              <Icon name="image" size={18} /> {t('layout.cover')}
            </button>
            <button type="button" className="btn-ghost !justify-start" onClick={() => setPlacement(null)} disabled={!manual}>
              <Icon name="rotLeft" size={18} /> {t('layout.reset')}
            </button>
            {images.length > 1 && (
              <button type="button" className="btn-ghost !justify-start" onClick={applyToAll}>
                <Icon name="copy" size={18} /> {t('layout.applyAll', { count: images.length })}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-3">
        {images.length > 1 && (
          <div className="flex items-center gap-2">
            <button type="button" className="btn-ghost !p-2" onClick={() => go(-1)} aria-label={t('layout.prev')}><Icon name="left" /></button>
            <span className="text-sm tabular-nums text-ink-muted">{t('layout.counter', { n: index + 1, total: images.length })}</span>
            <button type="button" className="btn-ghost !p-2" onClick={() => go(1)} aria-label={t('layout.next')}><Icon name="left" className="rotate-180" /></button>
            <div className="ml-2 hidden gap-1.5 sm:flex">
              {images.map((f, i) => (
                <button key={f.id} type="button" onClick={() => setId(f.id)} aria-label={t('layout.counter', { n: i + 1, total: images.length })}
                  aria-current={f.id === item.id}
                  className={`h-10 w-10 overflow-hidden rounded-[4px] ring-2 ${f.id === item.id ? 'ring-brand-600' : 'ring-transparent opacity-70 hover:opacity-100'}`}>
                  <img src={f.thumb} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          </div>
        )}
        <button type="button" className="btn-primary ml-auto px-6" onClick={() => dialog.current?.close()}>{t('layout.done')}</button>
      </div>
    </dialog>
  )
}
