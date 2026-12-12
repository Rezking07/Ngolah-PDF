import { useEffect, useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '../components/Icons'
import {
  customImageError, customPageError, DEFAULT_IMAGE_OPTS, fromPt, imageLayout, type ImagePageOptions, type LengthUnit, rotDims, toPt,
} from '../lib/pdf/imageLayout'
import type { NumberPosition, SplitMode, WatermarkOptions } from '../lib/pdf/ops'
import { parseRanges } from '../lib/pdf/ranges'
import { DEFAULT_GAP_PT, imageGroups, packSheets, type SheetPack } from '../lib/pdf/sheetLayout'
import type { FileItem } from '../lib/types'

export interface OptionsProps<T> {
  value: T
  onChange: (v: T) => void
  files: FileItem[]
}

/* ---------- primitif kecil ---------- */

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-5">
      <span className="label">{label}</span>
      {children}
      {hint && <p className="hint">{hint}</p>}
    </div>
  )
}

export function Segmented<V extends string | number>({
  label, value, options, onChange, inline,
}: { label: string; value: V; options: { value: V; label: string; hint?: string }[]; onChange: (v: V) => void; inline?: boolean }) {
  const name = useId()
  return (
    <fieldset className="mb-5">
      <legend className="label">{label}</legend>
      <div className={inline ? 'grid grid-flow-col gap-2' : 'grid gap-2'}>
        {options.map((o) => (
          <label
            key={String(o.value)}
            className={`flex cursor-pointer items-start gap-3 rounded-control border px-3 py-2.5 text-sm transition ${
              value === o.value ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-line-strong hover:bg-surface-sunken'
            }`}
          >
            <input
              type="radio"
              name={name}
              className="mt-0.5 accent-[rgb(var(--brand-700))]"
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            <span>
              <span className="font-semibold">{o.label}</span>
              {o.hint && <span className="block text-xs text-ink-subtle">{o.hint}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Select<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void }) {
  const id = useId()
  return (
    <div className="mb-5">
      <label className="label" htmlFor={id}>{label}</label>
      <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value as V)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  )
}

function Range({ label, value, min, max, step = 1, format, onChange }: { label: string; value: number; min: number; max: number; step?: number; format?: (v: number) => string; onChange: (v: number) => void }) {
  const id = useId()
  return (
    <div className="mb-5">
      <label className="label flex justify-between" htmlFor={id}>
        <span>{label}</span>
        <span className="font-normal text-ink-muted">{format ? format(value) : value}</span>
      </label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[rgb(var(--brand-700))]" />
    </div>
  )
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <p className="mb-5 flex gap-2 rounded-control bg-warn-soft p-3 text-xs text-ink-muted">
      <Icon name="alert" size={16} className="mt-0.5 shrink-0 text-warn" />
      <span>{children}</span>
    </p>
  )
}

/* ---------- gambar ---------- */

/** Input angka yang menerima koma maupun titik desimal (mis. "21,5"). */
export function NumberInput({ id, value, onChange, label, placeholder }: { id?: string; value: number | null | undefined; onChange: (v: number | null) => void; label: string; placeholder?: string }) {
  const [text, setText] = useState(value == null ? '' : String(value).replace('.', ','))
  const [last, setLast] = useState(value)
  if (value !== last) {
    // nilai berubah dari luar (ganti satuan): tampilkan ulang
    setLast(value)
    setText(value == null ? '' : String(value).replace('.', ','))
  }
  return (
    <input
      id={id}
      aria-label={label}
      className="field text-right tabular-nums"
      inputMode="decimal"
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        const raw = e.target.value
        setText(raw)
        const n = raw.trim() === '' ? null : Number(raw.replace(',', '.'))
        const next = n === null || Number.isFinite(n) ? n : NaN
        setLast(next as number)
        onChange(next as number | null)
      }}
    />
  )
}

const UNIT_LABEL: Record<LengthUnit, string> = { mm: 'mm', cm: 'cm', in: 'inci' }
const round = (v: number, unit: LengthUnit) => Math.round(v * (unit === 'mm' ? 1 : unit === 'cm' ? 10 : 100)) / (unit === 'mm' ? 1 : unit === 'cm' ? 10 : 100)
const fmt = (pt: number, unit: LengthUnit) => String(round(fromPt(pt, unit), unit)).replace('.', ',')

/** Ukuran asli (px) foto pertama, untuk pratinjau. */
function useFirstImageSize(files: FileItem[]) {
  const first = files.find((f) => f.kind === 'image' && !f.broken)
  const [size, setSize] = useState<{ id: string; w: number; h: number } | null>(null)
  useEffect(() => {
    if (!first || size?.id === first.id) return
    let alive = true
    createImageBitmap(first.file)
      .then((b) => {
        if (alive) setSize({ id: first.id, w: b.width, h: b.height })
        b.close()
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [first, size?.id])
  return first && size?.id === first.id ? size : null
}

function LayoutPreview({ value, files }: { value: ImagePageOptions; files: FileItem[] }) {
  const { t } = useTranslation()
  const img = useFirstImageSize(files)
  if (!img) return null
  if (customPageError(value) || customImageError(value)) return null
  const unit = value.unit ?? 'cm'
  const L = imageLayout(...rotDims(img.w * 0.75, img.h * 0.75, value.rotations?.[img.id]), value)
  const box = 112
  const s = box / Math.max(L.pw, L.ph)
  const W = L.pw * s
  const H = L.ph * s
  return (
    <figure className="mb-5 flex items-center gap-4 rounded-control bg-surface-sunken p-3">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="shrink-0" role="img" aria-label={t('opt.previewLabel')}>
        <rect x="0.5" y="0.5" width={W - 1} height={H - 1} fill="rgb(var(--surface-raised))" stroke="rgb(var(--line-strong))" />
        {value.margin > 0 && (
          <rect x={value.margin * s} y={value.margin * s} width={Math.max(0, W - 2 * value.margin * s)} height={Math.max(0, H - 2 * value.margin * s)}
            fill="none" stroke="rgb(var(--line))" strokeDasharray="3 3" />
        )}
        <rect x={L.x * s} y={(L.ph - L.y - L.h) * s} width={L.w * s} height={L.h * s} fill="rgb(var(--brand-500) / 0.25)" stroke="rgb(var(--brand-700))" strokeWidth="1.5" />
      </svg>
      <figcaption className="text-xs leading-relaxed text-ink-muted">
        <span className="block"><strong className="font-semibold text-ink">{t('opt.previewPage')}</strong> <span className="whitespace-nowrap">{fmt(L.pw, unit)} × {fmt(L.ph, unit)} {UNIT_LABEL[unit]}</span></span>
        <span className="block"><strong className="font-semibold text-ink">{t('opt.previewPhoto')}</strong> <span className="whitespace-nowrap">{fmt(L.w, unit)} × {fmt(L.h, unit)} {UNIT_LABEL[unit]}</span></span>
        {files.filter((f) => f.kind === 'image').length > 1 && <span className="mt-1 block text-ink-subtle">{t('opt.previewFirst')}</span>}
        {L.clamped && <span className="mt-1 block text-warn">{t('opt.imageClamped')}</span>}
      </figcaption>
    </figure>
  )
}

/** Susunan lembar untuk tiap kelompok foto (Gabung: PDF di antara foto memisahkan kelompok). */
export function sheetPacks(files: FileItem[], o: ImagePageOptions): { group: FileItem[]; pack: SheetPack }[] {
  return imageGroups(files.filter((f) => f.kind !== 'image' || (f.imgW && f.imgH && !f.broken))).map((group) => ({
    group,
    pack: packSheets(group.map((f) => {
      const [w, h] = rotDims(f.imgW! * 0.75, f.imgH! * 0.75, o.rotations?.[f.id])
      return { id: f.id, iw: w, ih: h }
    }), o),
  }))
}

function SheetPreview({ value, files }: { value: ImagePageOptions; files: FileItem[] }) {
  const { t } = useTranslation()
  if (customPageError(value) || customImageError(value)) return null
  const packs = sheetPacks(files, value)
  if (!packs.length) return null
  const { pack: P, group } = packs[0]
  const photos = packs.reduce((n, x) => n + x.group.length, 0)
  const sheets = packs.reduce((n, x) => n + x.pack.pages, 0)
  const unit = value.unit ?? 'cm'
  const box = 112
  const s = box / Math.max(P.pw, P.ph)
  const W = P.pw * s
  const H = P.ph * s
  return (
    <figure className="mb-5 flex items-center gap-4 rounded-control bg-surface-sunken p-3" data-testid="sheet-preview">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="shrink-0" role="img" aria-label={t('opt.previewLabel')}>
        <rect x="0.5" y="0.5" width={W - 1} height={H - 1} fill="rgb(var(--surface-raised))" stroke="rgb(var(--line-strong))" />
        {group.filter((f) => P.rects[f.id]?.page === 0).map((f) => {
          const r = P.rects[f.id]
          return <rect key={f.id} x={r.l * s} y={r.t * s} width={r.w * s} height={r.h * s} fill="rgb(var(--brand-500) / 0.25)" stroke="rgb(var(--brand-700))" strokeWidth="1" />
        })}
      </svg>
      <figcaption className="text-xs leading-relaxed text-ink-muted">
        <span className="block text-sm font-semibold text-ink">{t('opt.sheetCount', { photos, sheets })}</span>
        <span className="block"><strong className="font-semibold text-ink">{t('opt.previewPage')}</strong> <span className="whitespace-nowrap">{fmt(P.pw, unit)} × {fmt(P.ph, unit)} {UNIT_LABEL[unit]}</span></span>
        {sheets > 1 && <span className="mt-1 block text-ink-subtle">{t('opt.sheetFirst')}</span>}
        {P.clamped && <span className="mt-1 block text-warn">{t('opt.imageClamped')}</span>}
      </figcaption>
    </figure>
  )
}

function SizePair({ label, w, h, unit, onW, onH, hPlaceholder, hint, error }: {
  label: string; w: number | null | undefined; h: number | null | undefined; unit: LengthUnit
  onW: (v: number | null) => void; onH: (v: number | null) => void; hPlaceholder?: string; hint?: string; error?: string | null
}) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <fieldset className="mb-5">
      <legend className="label">{label}</legend>
      <div className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2">
        <NumberInput id={id} value={w} onChange={onW} label={`${label}: ${t('opt.width')} (${UNIT_LABEL[unit]})`} placeholder={t('opt.width')} />
        <span aria-hidden="true" className="text-ink-subtle">×</span>
        <NumberInput value={h} onChange={onH} label={`${label}: ${t('opt.height')} (${UNIT_LABEL[unit]})`} placeholder={hPlaceholder ?? t('opt.height')} />
        <span className="text-sm text-ink-muted">{UNIT_LABEL[unit]}</span>
      </div>
      {(error || hint) && <p className={`hint ${error ? '!text-danger' : ''}`}>{error ?? hint}</p>}
    </fieldset>
  )
}

export function ImageOptionsPanel({ value, onChange, heading, files }: OptionsProps<ImagePageOptions> & { heading?: boolean }) {
  const { t } = useTranslation()
  const v = { ...DEFAULT_IMAGE_OPTS, ...value }
  const set = (patch: Partial<ImagePageOptions>) => onChange({ ...v, ...patch })
  const unit = v.unit ?? 'cm'
  const needsUnit = v.pageSize === 'custom' || v.imageSize === 'custom'
  const changeUnit = (u: LengthUnit) => {
    // ubah angka supaya ukuran fisiknya tetap sama
    const conv = (n: number | null | undefined) => (n == null ? n : round(fromPt(toPt(n, unit), u), u))
    set({ unit: u, customW: conv(v.customW) ?? undefined, customH: conv(v.customH) ?? undefined, imageW: conv(v.imageW) ?? undefined, imageH: conv(v.imageH) ?? null })
  }
  const pageErr = customPageError(v)
  const imgErr = customImageError(v)
  const smallerThanArea = v.imageSize === 'custom' || (v.imageSize === 'percent' && v.pageSize !== 'fit')
  const multi = !!v.multi
  const manualCount = Object.keys((multi ? v.sheetLayouts : v.layouts) ?? {}).length
  const setMulti = (on: boolean) => {
    if (!on) return set({ multi: false })
    // "pas halaman" dan kertas "sesuai gambar" tidak cocok untuk banyak foto: mulai dari foto 9 cm di A4 potret
    set({
      multi: true,
      pageSize: v.pageSize === 'fit' ? 'A4' : v.pageSize,
      orientation: v.orientation === 'auto' ? 'portrait' : v.orientation,
      ...(v.imageSize === 'fit' ? { imageSize: 'custom' as const, imageW: round(fromPt(toPt(9, 'cm'), unit), unit), imageH: null } : {}),
    })
  }
  return (
    <div>
      {heading && <p className="mb-4 text-[13px] font-semibold text-ink-muted">{t('opt.imagesHeading')}</p>}
      <Segmented label={t('opt.arrange')} value={multi ? 'many' : 'one'} onChange={(a) => setMulti(a === 'many')}
        options={[
          { value: 'one', label: t('opt.arrangeOne'), hint: t('opt.arrangeOneHint') },
          { value: 'many', label: t('opt.arrangeMany'), hint: t('opt.arrangeManyHint') },
        ]} />
      {manualCount > 0 && (
        <div className="mb-5 rounded-control bg-brand-50 p-3 text-xs text-ink-muted">
          <p>{t(multi ? 'layout.sheetManualNote' : 'layout.manualNote', { count: manualCount })}</p>
          <button type="button" className="mt-1.5 font-semibold text-brand-700 underline underline-offset-2"
            onClick={() => set(multi ? { sheetLayouts: {} } : { layouts: {} })}>
            {t(multi ? 'layout.rearrange' : 'layout.resetAll')}
          </button>
        </div>
      )}
      {multi ? <SheetPreview value={v} files={files} /> : <LayoutPreview value={v} files={files} />}
      <Select label={t('opt.pageSize')} value={v.pageSize} onChange={(pageSize) => set({ pageSize })}
        options={[
          { value: 'A4', label: 'A4 (21 × 29,7 cm)' },
          { value: 'F4', label: t('opt.sizeF4') },
          { value: 'Letter', label: 'Letter (8,5 × 11 in)' },
          { value: 'Legal', label: 'Legal (8,5 × 14 in)' },
          { value: 'A5', label: 'A5 (14,8 × 21 cm)' },
          ...(multi ? [] : [{ value: 'fit' as const, label: t('opt.pageSizeFit') }]),
          { value: 'custom', label: t('opt.pageSizeCustom') },
        ]} />
      {needsUnit && (
        <Segmented label={t('opt.unit')} value={unit} onChange={changeUnit} inline
          options={[{ value: 'mm', label: 'mm' }, { value: 'cm', label: 'cm' }, { value: 'in', label: 'inci' }]} />
      )}
      {v.pageSize === 'custom' && (
        <SizePair label={t('opt.customPage')} w={v.customW} h={v.customH} unit={unit}
          onW={(n) => set({ customW: n ?? NaN })} onH={(n) => set({ customH: n ?? NaN })}
          hint={t('opt.customPageHint')} error={pageErr ? t(pageErr) : null} />
      )}
      {v.pageSize !== 'fit' && (
        <Select label={t('opt.orientation')} value={v.orientation} onChange={(orientation) => set({ orientation })}
          options={[...(multi ? [] : [{ value: 'auto' as const, label: t('opt.auto') }]), { value: 'portrait', label: t('opt.portrait') }, { value: 'landscape', label: t('opt.landscape') }]} />
      )}
      <Select label={t('opt.margin')} value={String(v.margin) as '0' | '20' | '40'} onChange={(m) => set({ margin: Number(m) })}
        options={[{ value: '0', label: t('opt.marginNone') }, { value: '20', label: t('opt.marginSmall') }, { value: '40', label: t('opt.marginBig') }]} />

      <Segmented label={t('opt.imageSize')} value={v.imageSize ?? 'fit'} onChange={(imageSize) => set({ imageSize })}
        options={[
          { value: 'fit', label: t('opt.imageFit'), hint: t(v.pageSize === 'fit' ? 'opt.imageFitOriginalHint' : 'opt.imageFitHint') },
          { value: 'percent', label: t('opt.imagePercent'), hint: t(v.pageSize === 'fit' ? 'opt.imagePercentOriginalHint' : 'opt.imagePercentHint') },
          { value: 'custom', label: t('opt.imageCustom'), hint: t('opt.imageCustomHint') },
        ]} />
      {v.imageSize === 'percent' && (
        <Range label={t('opt.imagePercent')} value={v.percent ?? 50} min={5} max={100} step={5} format={(n) => `${n}%`} onChange={(percent) => set({ percent })} />
      )}
      {v.imageSize === 'custom' && (
        <SizePair label={t('opt.photoSize')} w={v.imageW} h={v.imageH} unit={unit} hPlaceholder={t('opt.auto')}
          onW={(n) => set({ imageW: n ?? NaN })} onH={(n) => set({ imageH: n })}
          hint={t('opt.photoSizeHint')} error={imgErr ? t(imgErr) : null} />
      )}
      {multi && (
        <Select label={t('opt.gap')} value={String(Math.round(fromPt(v.gap ?? DEFAULT_GAP_PT, 'mm')))} onChange={(g) => set({ gap: toPt(Number(g), 'mm') })}
          options={[{ value: '0', label: t('opt.gapNone') }, { value: '2', label: '2 mm' }, { value: '5', label: '5 mm' }, { value: '10', label: '1 cm' }]} />
      )}
      {!multi && smallerThanArea && v.pageSize !== 'fit' && (
        <Select label={t('opt.position')} value={v.position ?? 'center'} onChange={(position) => set({ position })}
          options={[{ value: 'center', label: t('opt.posCenter') }, { value: 'top', label: t('opt.posTop') }, { value: 'top-left', label: t('opt.posTopLeft') }]} />
      )}
    </div>
  )
}

/* ---------- pisah ---------- */

export interface SplitOpts { mode: SplitMode; ranges: string }

export function SplitOptionsPanel({ value, onChange, files }: OptionsProps<SplitOpts>) {
  const { t } = useTranslation()
  const id = useId()
  const max = files[0]?.pageCount ?? 0
  const invalid = value.mode !== 'every' && max > 0 && value.ranges.trim() !== '' && !parseRanges(value.ranges, max)
  return (
    <div>
      <Segmented label={t('opt.splitMode')} value={value.mode} onChange={(mode) => onChange({ ...value, mode })}
        options={[
          { value: 'ranges', label: t('opt.splitRanges') },
          { value: 'every', label: t('opt.splitEvery') },
          { value: 'extract', label: t('opt.splitExtract') },
        ]} />
      {value.mode !== 'every' && (
        <div className="mb-5">
          <label className="label" htmlFor={id}>{t('opt.ranges')}</label>
          <input id={id} className="field" value={value.ranges} inputMode="numeric" aria-invalid={invalid} aria-describedby={`${id}-h`}
            onChange={(e) => onChange({ ...value, ranges: e.target.value })} placeholder={value.mode === 'ranges' ? '1-3, 5' : '1, 3, 5-7'} />
          <p id={`${id}-h`} className={`hint ${invalid ? '!text-danger' : ''}`}>
            {invalid ? t('opt.rangeInvalid', { max }) : value.mode === 'ranges' ? t('opt.splitRangesHint') : t('opt.splitExtractHint')}
          </p>
        </div>
      )}
    </div>
  )
}

/* ---------- kompres ---------- */

export function CompressOptionsPanel({ value, onChange }: OptionsProps<{ level: 'low' | 'medium' | 'high' }>) {
  const { t } = useTranslation()
  return (
    <Segmented label={t('opt.level')} value={value.level} onChange={(level) => onChange({ level })}
      options={[
        { value: 'low', label: t('opt.levelLow'), hint: t('opt.levelLowHint') },
        { value: 'medium', label: t('opt.levelMedium'), hint: t('opt.levelMediumHint') },
        { value: 'high', label: t('opt.levelHigh'), hint: t('opt.levelHighHint') },
      ]} />
  )
}

/* ---------- video ---------- */

export function VideoCompressOptionsPanel({ value, onChange }: OptionsProps<{ level: 'low' | 'medium' | 'high' }>) {
  const { t } = useTranslation()
  return (
    <Segmented label={t('opt.level')} value={value.level} onChange={(level) => onChange({ level })}
      options={[
        { value: 'low', label: t('opt.levelLow'), hint: t('opt.videoLowHint') },
        { value: 'medium', label: t('opt.levelMedium'), hint: t('opt.videoMediumHint') },
        { value: 'high', label: t('opt.levelHigh'), hint: t('opt.videoHighHint') },
      ]} />
  )
}

export function Mp3OptionsPanel({ value, onChange }: OptionsProps<{ bitrate: number }>) {
  const { t } = useTranslation()
  return (
    <Segmented label={t('opt.audioQuality')} value={value.bitrate} onChange={(bitrate) => onChange({ bitrate })}
      options={[
        { value: 128_000, label: '128 kbps', hint: t('opt.mp3SmallHint') },
        { value: 192_000, label: '192 kbps', hint: t('opt.mp3NormalHint') },
        { value: 320_000, label: '320 kbps', hint: t('opt.mp3BestHint') },
      ]} />
  )
}

/* ---------- PDF ke JPG ---------- */

export function PdfToJpgOptionsPanel({ value, onChange }: OptionsProps<{ dpi: number }>) {
  const { t } = useTranslation()
  return (
    <Segmented label={t('opt.quality')} value={value.dpi} onChange={(dpi) => onChange({ dpi })}
      options={[{ value: 150, label: t('opt.qualityNormal') }, { value: 300, label: t('opt.qualityHigh') }]} />
  )
}

/* ---------- watermark ---------- */

export function WatermarkOptionsPanel({ value, onChange }: OptionsProps<WatermarkOptions>) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <div>
      <div className="mb-5">
        <label className="label" htmlFor={id}>{t('opt.text')}</label>
        <input id={id} className="field" value={value.text} maxLength={80} placeholder={t('opt.textPlaceholder')} onChange={(e) => onChange({ ...value, text: e.target.value })} />
      </div>
      <Segmented label={t('opt.layout')} value={value.layout} onChange={(layout) => onChange({ ...value, layout })}
        options={[{ value: 'center', label: t('opt.layoutCenter') }, { value: 'tile', label: t('opt.layoutTile') }]} />
      <Range label={t('opt.fontSize')} value={value.fontSize} min={12} max={120} onChange={(fontSize) => onChange({ ...value, fontSize })} format={(v) => `${v} pt`} />
      <Range label={t('opt.opacity')} value={value.opacity} min={0.05} max={1} step={0.05} onChange={(opacity) => onChange({ ...value, opacity })} format={(v) => `${Math.round(v * 100)}%`} />
      <Range label={t('opt.rotation')} value={value.rotation} min={-90} max={90} step={5} onChange={(rotation) => onChange({ ...value, rotation })} format={(v) => `${v}°`} />
      <ColorPicker label={t('opt.color')} value={value.color} onChange={(color) => onChange({ ...value, color })} />
    </div>
  )
}

export function ColorPicker({ label, value, onChange, colors = ['#c81e1e', '#111827', '#0f766e', '#1d4ed8', '#9ca3af'] }: { label: string; value: string; onChange: (c: string) => void; colors?: string[] }) {
  return (
    <fieldset className="mb-5">
      <legend className="label">{label}</legend>
      <div className="flex flex-wrap items-center gap-2">
        {colors.map((c) => (
          <button key={c} type="button" onClick={() => onChange(c)} aria-label={c} aria-pressed={value === c}
            className={`h-8 w-8 rounded-full border-2 ${value === c ? 'border-ink ring-2 ring-brand-500' : 'border-surface-raised shadow-card'}`} style={{ background: c }} />
        ))}
        <input type="color" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-line-strong bg-transparent" />
      </div>
    </fieldset>
  )
}

/* ---------- nomor halaman ---------- */

export interface PageNumberOpts { position: NumberPosition; format: 'n' | 'n-of' | 'page-n-of'; startAt: number; skipFirst: boolean }

export function PageNumberOptionsPanel({ value, onChange }: OptionsProps<PageNumberOpts>) {
  const { t } = useTranslation()
  const id = useId()
  const positions: NumberPosition[] = ['bottom-center', 'bottom-right', 'bottom-left', 'top-center', 'top-right', 'top-left']
  return (
    <div>
      <Select label={t('opt.position')} value={value.position} onChange={(position) => onChange({ ...value, position })}
        options={positions.map((p) => ({ value: p, label: t(`opt.pos-${p}`) }))} />
      <Select label={t('opt.format')} value={value.format} onChange={(format) => onChange({ ...value, format })}
        options={[{ value: 'n', label: t('opt.fmt-n') }, { value: 'n-of', label: t('opt.fmt-n-of') }, { value: 'page-n-of', label: t('opt.fmt-page-n-of') }]} />
      <div className="mb-5">
        <label className="label" htmlFor={id}>{t('opt.startAt')}</label>
        <input id={id} type="number" min={1} max={9999} className="field" value={value.startAt}
          onChange={(e) => onChange({ ...value, startAt: Math.max(1, Number(e.target.value) || 1) })} />
      </div>
      <label className="mb-5 flex items-center gap-2 text-sm">
        <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--brand-700))]" checked={value.skipFirst} onChange={(e) => onChange({ ...value, skipFirst: e.target.checked })} />
        {t('opt.skipFirst')}
      </label>
    </div>
  )
}

/* ---------- kata sandi ---------- */

export function passwordStrength(pw: string): 'weak' | 'ok' | 'strong' {
  let score = 0
  if (pw.length >= 8) score++
  if (pw.length >= 12) score++
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++
  if (/\d/.test(pw)) score++
  if (/[^A-Za-z0-9]/.test(pw)) score++
  return score >= 4 ? 'strong' : score >= 2 ? 'ok' : 'weak'
}

function PasswordInput({ label, value, onChange, autoComplete, describedBy, invalid }: { label: string; value: string; onChange: (v: string) => void; autoComplete: string; describedBy?: string; invalid?: boolean }) {
  const { t } = useTranslation()
  const id = useId()
  const [show, setShow] = useState(false)
  return (
    <div className="mb-4">
      <label className="label" htmlFor={id}>{label}</label>
      <div className="relative">
        <input id={id} type={show ? 'text' : 'password'} className="field pr-24" value={value} autoComplete={autoComplete}
          aria-describedby={describedBy} aria-invalid={invalid} onChange={(e) => onChange(e.target.value)} />
        <button type="button" className="absolute inset-y-0 right-2 my-auto h-7 rounded px-2 text-xs font-semibold text-brand-700 hover:bg-brand-50"
          aria-pressed={show} aria-label={t('opt.showPassword')} onClick={() => setShow((s) => !s)}>
          {t('opt.showPassword').split(' ')[0]}
        </button>
      </div>
    </div>
  )
}

export function ProtectOptionsPanel({ value, onChange }: OptionsProps<{ password: string; confirm: string }>) {
  const { t } = useTranslation()
  const strength = passwordStrength(value.password)
  const mismatch = value.confirm !== '' && value.confirm !== value.password
  const colors = { weak: 'bg-danger', ok: 'bg-warn', strong: 'bg-ok' }
  return (
    <div>
      <PasswordInput label={t('opt.password')} value={value.password} autoComplete="new-password" onChange={(password) => onChange({ ...value, password })} />
      {value.password && (
        <div className="-mt-2 mb-4">
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-sunken">
            <div className={`h-full ${colors[strength]}`} style={{ width: strength === 'weak' ? '33%' : strength === 'ok' ? '66%' : '100%' }} />
          </div>
          <p className="hint">{t('opt.passwordStrength', { level: t(`opt.strength${strength[0].toUpperCase()}${strength.slice(1)}`) })}</p>
        </div>
      )}
      <PasswordInput label={t('opt.passwordConfirm')} value={value.confirm} autoComplete="new-password" invalid={mismatch} onChange={(confirm) => onChange({ ...value, confirm })} />
      {mismatch && <p className="-mt-2 mb-4 text-xs text-danger" role="alert">{t('opt.passwordMismatch')}</p>}
    </div>
  )
}

export function UnlockOptionsPanel({ value, onChange }: OptionsProps<{ password: string }>) {
  const { t } = useTranslation()
  return (
    <div>
      <PasswordInput label={t('opt.password')} value={value.password} autoComplete="current-password" onChange={(password) => onChange({ password })} />
      <p className="hint -mt-2 mb-4">{t('opt.unlockHint')}</p>
    </div>
  )
}
