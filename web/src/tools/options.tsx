import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '../components/Icons'
import type { ImagePageOptions, NumberPosition, SplitMode, WatermarkOptions } from '../lib/pdf/ops'
import { parseRanges } from '../lib/pdf/ranges'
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
  label, value, options, onChange,
}: { label: string; value: V; options: { value: V; label: string; hint?: string }[]; onChange: (v: V) => void }) {
  const name = useId()
  return (
    <fieldset className="mb-5">
      <legend className="label">{label}</legend>
      <div className="grid gap-2">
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

export function ImageOptionsPanel({ value, onChange, heading }: OptionsProps<ImagePageOptions> & { heading?: boolean }) {
  const { t } = useTranslation()
  return (
    <div>
      {heading && <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-ink-subtle">{t('opt.imagesHeading')}</p>}
      <Select label={t('opt.pageSize')} value={value.pageSize} onChange={(pageSize) => onChange({ ...value, pageSize })}
        options={[{ value: 'A4', label: 'A4' }, { value: 'Letter', label: 'Letter' }, { value: 'fit', label: t('opt.pageSizeFit') }]} />
      {value.pageSize !== 'fit' && (
        <Select label={t('opt.orientation')} value={value.orientation} onChange={(orientation) => onChange({ ...value, orientation })}
          options={[{ value: 'auto', label: t('opt.auto') }, { value: 'portrait', label: t('opt.portrait') }, { value: 'landscape', label: t('opt.landscape') }]} />
      )}
      <Select label={t('opt.margin')} value={String(value.margin) as '0' | '20' | '40'} onChange={(m) => onChange({ ...value, margin: Number(m) })}
        options={[{ value: '0', label: t('opt.marginNone') }, { value: '20', label: t('opt.marginSmall') }, { value: '40', label: t('opt.marginBig') }]} />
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
