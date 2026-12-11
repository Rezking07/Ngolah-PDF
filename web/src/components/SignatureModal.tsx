import '@fontsource/caveat/600.css'
import '@fontsource/dancing-script/600.css'
import '@fontsource/homemade-apple/400.css'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { fileToPng, type PngResult, textToPng, toPng, trimCanvas } from '../lib/canvas'
import { ColorPicker } from '../tools/options'
import { Icon } from './Icons'

const FONTS = [
  { family: '"Dancing Script"', weight: '600' },
  { family: '"Homemade Apple"', weight: '400' },
  { family: 'Caveat', weight: '600' },
]
const INK = ['#111827', '#1d3fa8', '#0f766e']

function DrawPad({ color, onChange }: { color: string; onChange: (c: HTMLCanvasElement | null) => void }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLCanvasElement>(null)
  const last = useRef<{ x: number; y: number } | null>(null)
  const dirty = useRef(false)

  // ukur kanvas saat mulai menggambar: ketika dipasang, dialog masih tertutup (lebar 0)
  const ensureSize = () => {
    const c = ref.current!
    const ratio = (window.devicePixelRatio || 1) * 1.5
    const w = Math.round(c.clientWidth * ratio)
    const h = Math.round(c.clientHeight * ratio)
    if (!dirty.current && (c.width !== w || c.height !== h)) {
      c.width = w
      c.height = h
    }
  }

  const pos = (e: React.PointerEvent) => {
    const c = ref.current!
    const r = c.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height }
  }
  const down = (e: React.PointerEvent) => {
    ensureSize()
    ref.current!.setPointerCapture(e.pointerId)
    last.current = pos(e)
  }
  const move = (e: React.PointerEvent) => {
    if (!last.current) return
    const p = pos(e)
    const ctx = ref.current!.getContext('2d')!
    ctx.strokeStyle = color
    ctx.lineWidth = ref.current!.width / 140
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(last.current.x, last.current.y)
    const mid = { x: (last.current.x + p.x) / 2, y: (last.current.y + p.y) / 2 }
    ctx.quadraticCurveTo(last.current.x, last.current.y, mid.x, mid.y)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
    last.current = p
    dirty.current = true
  }
  const up = () => {
    last.current = null
    if (dirty.current) onChange(ref.current)
  }
  const clear = () => {
    const c = ref.current!
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
    dirty.current = false
    onChange(null)
  }
  return (
    <div>
      <canvas
        ref={ref}
        className="h-48 w-full touch-none rounded-card border border-line-strong bg-white"
        style={{ backgroundImage: 'linear-gradient(transparent calc(75% - 1px), rgb(var(--line-strong)) 75%, transparent calc(75% + 1px))' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        aria-label={t('signature.drawHint')}
        role="img"
      />
      <div className="mt-2 flex items-center justify-between">
        <p className="text-xs text-ink-subtle">{t('signature.drawHint')}</p>
        <button type="button" className="btn-ghost !px-2 !py-1 text-xs" onClick={clear}>{t('signature.clear')}</button>
      </div>
    </div>
  )
}

export default function SignatureModal({ open, onClose, onUse }: { open: boolean; onClose: () => void; onUse: (png: PngResult) => void }) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const [tab, setTab] = useState<'draw' | 'type' | 'upload'>('draw')
  const [color, setColor] = useState(INK[0])
  const [drawn, setDrawn] = useState<HTMLCanvasElement | null>(null)
  const [name, setName] = useState('')
  const [font, setFont] = useState(0)
  const [uploaded, setUploaded] = useState<PngResult | null>(null)
  const [busy, setBusy] = useState(false)
  const nameId = useId()

  useEffect(() => {
    const d = dialog.current!
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  const ready = tab === 'draw' ? !!drawn : tab === 'type' ? name.trim().length > 0 : !!uploaded

  const use = async () => {
    setBusy(true)
    try {
      let png: PngResult | null = null
      if (tab === 'draw' && drawn) {
        const trimmed = trimCanvas(drawn)
        png = trimmed ? toPng(trimmed) : null
      } else if (tab === 'type') {
        png = await textToPng(name.trim(), color, FONTS[font].family, FONTS[font].weight)
      } else png = uploaded
      if (png) onUse(png)
    } finally {
      setBusy(false)
    }
  }

  const tabs = ['draw', 'type', 'upload'] as const
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onCancel={onClose}
      aria-labelledby="sig-title"
      className="w-[min(36rem,calc(100vw-2rem))] rounded-[1.25rem] border border-line bg-surface-raised p-0 text-ink shadow-lift backdrop:bg-black/50"
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 id="sig-title" className="text-lg font-bold">{t('signature.title')}</h2>
        <button type="button" className="btn-ghost !p-2" onClick={onClose} aria-label={t('signature.cancel')}><Icon name="x" /></button>
      </div>
      <div className="px-5 pt-4">
        <div role="tablist" className="mb-4 grid grid-cols-3 gap-1 rounded-control bg-surface-sunken p-1">
          {tabs.map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`rounded-[calc(var(--radius-control)-2px)] py-2 text-sm font-semibold ${tab === k ? 'bg-surface-raised text-ink shadow-card' : 'text-ink-muted'}`}>
              {t(`signature.${k}`)}
            </button>
          ))}
        </div>
        <div role="tabpanel" className="min-h-64">
          {tab === 'draw' && <DrawPad color={color} onChange={setDrawn} />}
          {tab === 'type' && (
            <div>
              <label htmlFor={nameId} className="label">{t('signature.name')}</label>
              <input id={nameId} className="field mb-4" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="name" />
              <fieldset>
                <legend className="label">{t('signature.style')}</legend>
                <div className="grid gap-2">
                  {FONTS.map((f, i) => (
                    <label key={f.family} className={`flex cursor-pointer items-center gap-3 rounded-control border px-4 py-2 ${font === i ? 'border-brand-600 ring-1 ring-brand-600' : 'border-line-strong'}`}>
                      <input type="radio" name="sigfont" checked={font === i} onChange={() => setFont(i)} className="accent-[rgb(var(--brand-700))]" />
                      <span className="truncate text-3xl" style={{ fontFamily: f.family, fontWeight: Number(f.weight), color }}>{name || t('signature.name')}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          )}
          {tab === 'upload' && (
            <div>
              <label className="flex h-48 cursor-pointer flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-line-strong text-sm text-ink-muted hover:bg-surface-sunken">
                {uploaded ? <img src={uploaded.url} alt="" className="max-h-40 max-w-full object-contain" /> : <><Icon name="upload" size={28} />{t('upload.choose')}</>}
                <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={async (e) => {
                  const f = e.target.files?.[0]
                  if (f) setUploaded(await fileToPng(f, 1200))
                }} />
              </label>
              <p className="hint">{t('signature.uploadHint')}</p>
            </div>
          )}
          {tab !== 'upload' && <div className="mt-4"><ColorPicker label={t('signature.color')} value={color} onChange={setColor} colors={INK} /></div>}
        </div>
      </div>
      <div className="flex justify-end gap-2 border-t border-line px-5 py-4">
        <button type="button" className="btn-secondary" onClick={onClose}>{t('signature.cancel')}</button>
        <button type="button" className="btn-primary" disabled={!ready || busy} onClick={use}>{t('signature.use')}</button>
      </div>
    </dialog>
  )
}
