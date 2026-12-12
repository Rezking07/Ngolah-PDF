import { customImageError, customPageError, imageLayout, type ImagePageOptions } from '../lib/pdf/imageLayout'
import { drawOrder, type SheetPack } from '../lib/pdf/sheetLayout'
import type { FileItem } from '../lib/types'

const pct = (v: number, of: number) => `${(v / of) * 100}%`

/** Pratinjau lembar berisi beberapa foto; foto milik kartu ini diberi bingkai. */
function SheetPreview({ item, packs }: { item: FileItem; packs: { group: FileItem[]; pack: SheetPack }[] }) {
  const entry = packs.find((p) => p.pack.rects[item.id])
  if (!entry) return null
  const { pack: P, group } = entry
  const page = P.rects[item.id].page
  return (
    <div
      className="relative overflow-hidden bg-white shadow-card ring-1 ring-line"
      style={{ aspectRatio: `${P.pw} / ${P.ph}`, ...(P.pw >= P.ph ? { width: '100%' } : { height: '100%' }) }}
      data-sheet={page + 1}
    >
      {drawOrder(group.filter((f) => P.rects[f.id].page === page), P.rects).map((f) => {
        const r = P.rects[f.id]
        const me = f.id === item.id
        return f.thumb ? (
          <img key={f.id} src={f.thumb} alt="" draggable={false}
            className={`absolute max-w-none ${me ? 'outline outline-2 outline-brand-600' : 'opacity-35'}`}
            style={{ left: pct(r.l, P.pw), top: pct(r.t, P.ph), width: pct(r.w, P.pw), height: pct(r.h, P.ph) }} />
        ) : null
      })}
      {P.pages > 1 && (
        <span className="absolute bottom-1 right-1 rounded-[3px] bg-ink/75 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
          {page + 1}/{P.pages}
        </span>
      )}
    </div>
  )
}

/** Pratinjau satu halaman hasil dari foto: kertas putih dengan foto di posisi akhirnya. */
export function PagePreview({ item, options, packs }: { item: FileItem; options: ImagePageOptions; packs?: { group: FileItem[]; pack: SheetPack }[] | null }) {
  if (packs && item.thumb && !customPageError(options) && !customImageError(options)) return <SheetPreview item={item} packs={packs} />
  if (!item.thumb || !item.imgW || !item.imgH || customPageError(options) || customImageError(options)) {
    return item.thumb ? <img src={item.thumb} alt="" className="max-h-full max-w-full object-contain shadow-card" draggable={false} /> : null
  }
  const L = imageLayout(item.imgW * 0.75, item.imgH * 0.75, options, options.layouts?.[item.id])
  const top = L.ph - L.y - L.h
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
