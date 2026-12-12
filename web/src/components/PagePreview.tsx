import { customImageError, customPageError, imageLayout, type ImagePageOptions } from '../lib/pdf/imageLayout'
import type { FileItem } from '../lib/types'

/** Pratinjau satu halaman hasil dari foto: kertas putih dengan foto di posisi akhirnya. */
export function PagePreview({ item, options }: { item: FileItem; options: ImagePageOptions }) {
  if (!item.thumb || !item.imgW || !item.imgH || customPageError(options) || customImageError(options)) {
    return item.thumb ? <img src={item.thumb} alt="" className="max-h-full max-w-full object-contain shadow-card" draggable={false} /> : null
  }
  const L = imageLayout(item.imgW * 0.75, item.imgH * 0.75, options, options.layouts?.[item.id])
  const top = L.ph - L.y - L.h
  const pct = (v: number, of: number) => `${(v / of) * 100}%`
  return (
    <div
      className="relative overflow-hidden bg-white shadow-card ring-1 ring-line"
      style={{ aspectRatio: `${L.pw} / ${L.ph}`, ...(L.pw >= L.ph ? { width: '100%' } : { height: '100%' }) }}
    >
      <img
        src={item.thumb}
        alt=""
        draggable={false}
        className="absolute max-w-none"
        style={{ left: pct(L.x, L.pw), top: pct(top, L.ph), width: pct(L.w, L.pw), height: pct(L.h, L.ph) }}
      />
    </div>
  )
}
