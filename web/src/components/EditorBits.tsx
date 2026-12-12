import { useTranslation } from 'react-i18next'
import type { LengthUnit } from '../lib/pdf/imageLayout'
import { fmtLen, UNIT_LABEL } from './boxMath'
import { Icon } from './Icons'

/** Label ukuran asli di bawah foto terpilih. */
export function SizeBadge({ w, h, unit }: { w: number; h: number; unit: LengthUnit }) {
  return (
    <span
      data-testid="size-badge"
      className="pointer-events-none absolute left-1/2 top-full z-20 mt-2 -translate-x-1/2 whitespace-nowrap rounded-[4px] bg-ink px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white shadow-card"
    >
      {fmtLen(w, unit)} × {fmtLen(h, unit)} {UNIT_LABEL[unit]}
    </span>
  )
}

/** Ukuran cetak dan perkiraan ketajaman foto terpilih. */
export function RealSizeNote({ w, h, unit, dpi }: { w: number; h: number; unit: LengthUnit; dpi: number }) {
  const { t } = useTranslation()
  const level = dpi >= 250 ? 'good' : dpi >= 150 ? 'ok' : 'low'
  const color = level === 'good' ? 'text-ok' : level === 'ok' ? 'text-ink' : 'text-warn'
  return (
    <div className="mb-4 rounded-control bg-surface-sunken p-3 text-xs leading-relaxed text-ink-muted" data-testid="real-size">
      <p>
        {t('layout.realSize')}{' '}
        <strong className="whitespace-nowrap font-semibold text-ink">{fmtLen(w, unit)} × {fmtLen(h, unit)} {UNIT_LABEL[unit]}</strong>
      </p>
      <p className="mt-0.5">
        {t('layout.sharpness')} <strong className={`font-semibold ${color}`}>≈ {dpi} dpi · {t(`layout.dpi_${level}`)}</strong>
      </p>
      {level === 'low' && <p className="mt-1">{t('layout.dpiLowHint')}</p>}
    </div>
  )
}

/** Tombol putar kiri & kanan. */
export function RotateButtons({ onRotate }: { onRotate: (dir: 1 | -1) => void }) {
  const { t } = useTranslation()
  return (
    <div className="mb-4 grid grid-cols-2 gap-2">
      <button type="button" className="btn-secondary !gap-1.5 !px-2 whitespace-nowrap text-sm" onClick={() => onRotate(-1)}>
        <Icon name="rotLeft" size={18} className="shrink-0" /> {t('layout.rotLeft')}
      </button>
      <button type="button" className="btn-secondary !gap-1.5 !px-2 whitespace-nowrap text-sm" onClick={() => onRotate(1)}>
        <Icon name="rotRight" size={18} className="shrink-0" /> {t('layout.rotRight')}
      </button>
    </div>
  )
}

/** Tombol "Ukuran asli (100%)" di bawah editor. */
export function RealZoomToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const { t } = useTranslation()
  return (
    <button type="button" className={`btn-ghost text-sm ${on ? '!bg-brand-50 !text-brand-700' : ''}`} aria-pressed={on} onClick={onToggle}
      title={t('layout.realZoomHint')}>
      <Icon name="search" size={18} /> {on ? t('layout.fitZoom') : t('layout.realZoom')}
    </button>
  )
}
