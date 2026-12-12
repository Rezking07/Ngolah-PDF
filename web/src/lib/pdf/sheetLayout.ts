/**
 * Mode "banyak foto per lembar": beberapa foto disusun di satu kertas (mis. HVS A4),
 * dan lembar baru ditambah otomatis bila foto tidak muat lagi.
 * Fungsi murni, dipakai pembuat PDF, pratinjau, dan editor.
 * Semua ukuran dalam pt; kotak diukur dari kiri-atas halaman.
 */
import { imageLayout, PAGE_SIZES, toPt, type ImagePageOptions, type SheetManual } from './imageLayout'

export type { SheetManual }

export interface SheetItem {
  id: string
  /** ukuran foto asli dalam pt (px × 0,75) */
  iw: number
  ih: number
}

export interface SheetRect {
  page: number
  /** urutan tumpukan (lebih besar = di atas) */
  z: number
  l: number
  t: number
  w: number
  h: number
}

export interface SheetPack {
  pw: number
  ph: number
  pages: number
  rects: Record<string, SheetRect>
  /** true bila ada foto yang lebih besar dari area cetak dan dikecilkan */
  clamped: boolean
}

export const DEFAULT_GAP_PT = toPt(2, 'mm')
const EPS = 0.01

/** Ukuran kertas di mode lembar. "Sesuai gambar" tidak masuk akal di sini, jadi dipakai A4; "otomatis" = potret. */
export function sheetPageSize(o: ImagePageOptions): [number, number] {
  const [a, b] = o.pageSize === 'custom'
    ? [toPt(o.customW ?? 10, o.unit ?? 'cm'), toPt(o.customH ?? 15, o.unit ?? 'cm')]
    : PAGE_SIZES[o.pageSize === 'fit' ? 'A4' : o.pageSize]
  const p: [number, number] = [Math.min(a, b), Math.max(a, b)]
  return o.orientation === 'landscape' ? [p[1], p[0]] : p
}

/** Opsi yang dipakai untuk menghitung ukuran tiap foto di kertas lembar. */
function sheetOpts(o: ImagePageOptions): ImagePageOptions {
  return {
    ...o,
    pageSize: o.pageSize === 'fit' ? 'A4' : o.pageSize,
    orientation: o.orientation === 'landscape' ? 'landscape' : 'portrait',
  }
}

type Area = Pick<SheetRect, 'l' | 't' | 'w' | 'h'>
const overlaps = (a: Area, b: Area, gap: number) =>
  a.l < b.l + b.w + gap - EPS && b.l < a.l + a.w + gap - EPS && a.t < b.t + b.h + gap - EPS && b.t < a.t + a.h + gap - EPS

/** Cari tempat kosong paling atas lalu paling kiri (titik kandidat dari tepi foto yang sudah ada). */
function findSpot(placed: Area[], w: number, h: number, pw: number, ph: number, m: number, gap: number) {
  const cands: [number, number][] = [[m, m]]
  for (const r of placed) {
    cands.push([r.l + r.w + gap, r.t], [r.l, r.t + r.h + gap], [m, r.t + r.h + gap], [r.l + r.w + gap, m])
  }
  cands.sort((a, b) => a[1] - b[1] || a[0] - b[0])
  for (const [l, t] of cands) {
    if (l < m - EPS || t < m - EPS || l + w > pw - m + EPS || t + h > ph - m + EPS) continue
    const r = { l, t, w, h }
    if (!placed.some((p) => overlaps(r, p, gap))) return r
  }
  return null
}

/**
 * Susun foto ke lembar-lembar. Foto yang punya letak manual dipasang dulu di lembarnya;
 * foto lain mengisi tempat kosong berurutan, dan lembar baru dibuat bila tidak muat.
 * Lembar kosong di tengah dibuang.
 */
export function packSheets(items: SheetItem[], o: ImagePageOptions, manual: Record<string, SheetManual> = o.sheetLayouts ?? {}): SheetPack {
  const [pw, ph] = sheetPageSize(o)
  const m = Math.max(0, o.margin)
  const gap = o.gap ?? DEFAULT_GAP_PT
  const so = sheetOpts(o)
  const pages: Area[][] = []
  const rects: Record<string, SheetRect> = {}
  let clamped = false

  const put = (id: string, page: number, r: Area, z = 0) => {
    while (pages.length <= page) pages.push([])
    pages[page].push(r)
    rects[id] = { page, z, ...r }
  }

  for (const it of items) {
    const mp = manual[it.id]
    if (!mp) continue
    const w = mp.wf * pw
    const h = w * mp.ratio
    put(it.id, Math.max(0, Math.floor(mp.page)), { l: mp.cx * pw - w / 2, t: mp.cy * ph - h / 2, w, h }, mp.z ?? 0)
  }
  for (const it of items) {
    if (manual[it.id]) continue
    const L = imageLayout(it.iw, it.ih, { ...so, layouts: undefined })
    clamped ||= L.clamped
    let done = false
    for (let p = 0; p < pages.length && !done; p++) {
      const r = findSpot(pages[p], L.w, L.h, pw, ph, m, gap)
      if (r) {
        put(it.id, p, r)
        done = true
      }
    }
    if (!done) put(it.id, pages.length, findSpot([], L.w, L.h, pw, ph, m, gap) ?? { l: m, t: m, w: L.w, h: L.h })
  }

  // buang lembar kosong (mis. foto terakhir dipindah dari lembar itu)
  const used = [...new Set(Object.values(rects).map((r) => r.page))].sort((a, b) => a - b)
  const remap = new Map(used.map((p, i) => [p, i]))
  for (const r of Object.values(rects)) r.page = remap.get(r.page)!
  return { pw, ph, pages: used.length, rects, clamped }
}

/** Ubah kotak (pt, kiri-atas) menjadi letak manual lembar. */
export function rectToManual(r: SheetRect, pw: number, ph: number): SheetManual {
  return { page: r.page, z: r.z, cx: (r.l + r.w / 2) / pw, cy: (r.t + r.h / 2) / ph, wf: r.w / pw, ratio: r.h / r.w }
}

/** Urutan gambar di satu lembar: yang terakhir diubah di atas; sisanya mengikuti urutan file. */
export function drawOrder<T extends { id: string }>(items: T[], rects: Record<string, SheetRect>): T[] {
  return items.map((f, i) => ({ f, i })).sort((a, b) => rects[a.f.id].z - rects[b.f.id].z || a.i - b.i).map((x) => x.f)
}

/** Kelompok foto berurutan (di Gabung, PDF di antara foto memisahkan kelompok). */
export function imageGroups<T extends { kind: string }>(files: T[]): T[][] {
  const out: T[][] = []
  let cur: T[] = []
  for (const f of files) {
    if (f.kind === 'image') cur.push(f)
    else if (cur.length) {
      out.push(cur)
      cur = []
    }
  }
  if (cur.length) out.push(cur)
  return out
}

/** Tempat kosong untuk kotak w × h di antara kotak lain di satu lembar, atau null bila tidak muat. */
export function freeSpot(others: Area[], w: number, h: number, o: ImagePageOptions) {
  const [pw, ph] = sheetPageSize(o)
  return findSpot(others, w, h, pw, ph, Math.max(0, o.margin), o.gap ?? DEFAULT_GAP_PT)
}
