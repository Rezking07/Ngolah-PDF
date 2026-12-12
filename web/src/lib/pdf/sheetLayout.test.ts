import { describe, expect, it } from 'vitest'
import { DEFAULT_IMAGE_OPTS, toPt, type ImagePageOptions } from './imageLayout'
import { drawOrder, imageGroups, packSheets, rectToManual, sheetPageSize } from './sheetLayout'

const opts = (o: Partial<ImagePageOptions>): ImagePageOptions => ({ ...DEFAULT_IMAGE_OPTS, multi: true, orientation: 'portrait', ...o })
const cm = (v: number) => toPt(v, 'cm')
const items = (n: number, iw = 300, ih = 400) => Array.from({ length: n }, (_, i) => ({ id: `f${i}`, iw, ih }))

describe('packSheets', () => {
  it('pas foto 3 × 4 cm: banyak foto dalam satu lembar A4, baris dari kiri atas', () => {
    const P = packSheets(items(10), opts({ imageSize: 'custom', unit: 'cm', imageW: 3, imageH: 4, margin: 20, gap: cm(0.2) }))
    expect(P.pages).toBe(1)
    const r0 = P.rects.f0
    const r1 = P.rects.f1
    expect(r0.l).toBeCloseTo(20)
    expect(r0.t).toBeCloseTo(20)
    expect(r0.w).toBeCloseTo(cm(3))
    expect(r1.t).toBeCloseTo(20) // sebaris
    expect(r1.l).toBeCloseTo(20 + cm(3) + cm(0.2))
    // semua di dalam margin dan tidak bertumpuk
    const rs = Object.values(P.rects)
    for (const a of rs) {
      expect(a.l + a.w).toBeLessThanOrEqual(P.pw - 20 + 0.01)
      expect(a.t + a.h).toBeLessThanOrEqual(P.ph - 20 + 0.01)
      for (const b of rs) if (a !== b) expect(a.l + a.w <= b.l + 0.01 || b.l + b.w <= a.l + 0.01 || a.t + a.h <= b.t + 0.01 || b.t + b.h <= a.t + 0.01).toBe(true)
    }
  })

  it('lembar baru ditambah otomatis sesuai jumlah dan ukuran foto', () => {
    // 9,5 × 13,5 cm di A4 potret (area ±19,6 × 28,3 cm) → 2 kolom × 2 baris = 4 per lembar
    const o = opts({ imageSize: 'custom', unit: 'cm', imageW: 9.5, imageH: 13.5, margin: 20, gap: cm(0.2) })
    expect(packSheets(items(4), o).pages).toBe(1)
    expect(packSheets(items(5), o).pages).toBe(2)
    expect(packSheets(items(9), o).pages).toBe(3)
    // foto lebih kecil → lebih sedikit lembar
    expect(packSheets(items(9), { ...o, imageW: 6, imageH: 8 }).pages).toBe(1)
  })

  it('letak manual dipakai, foto lain mengisi tempat kosong tanpa menimpa', () => {
    const o = opts({ imageSize: 'custom', unit: 'cm', imageW: 9.5, imageH: 13.5, margin: 20, gap: 0 })
    const auto = packSheets(items(2), o)
    // foto pertama dipindah ke kanan bawah
    const moved = { ...auto.rects.f0, l: auto.pw - 20 - auto.rects.f0.w, t: auto.ph - 20 - auto.rects.f0.h }
    const P = packSheets(items(2), o, { f0: rectToManual(moved, auto.pw, auto.ph) })
    expect(P.rects.f0.l).toBeCloseTo(moved.l)
    expect(P.rects.f0.t).toBeCloseTo(moved.t)
    expect(P.rects.f1.l).toBeCloseTo(20)
    expect(P.rects.f1.t).toBeCloseTo(20)
  })

  it('lembar kosong dibuang dan foto pindah lembar', () => {
    const o = opts({ imageSize: 'custom', unit: 'cm', imageW: 3, margin: 20 })
    const P = packSheets(items(2), o, { f0: { page: 5, cx: 0.5, cy: 0.5, wf: 0.2, ratio: 1 } })
    expect(P.pages).toBe(2)
    expect(P.rects.f0.page).toBe(1)
    expect(P.rects.f1.page).toBe(0)
  })

  it('kertas: "sesuai gambar" jadi A4, otomatis = potret', () => {
    const [w, h] = sheetPageSize(opts({ pageSize: 'fit', orientation: 'auto' }))
    expect(w).toBeCloseTo(595.28)
    expect(h).toBeCloseTo(841.89)
    expect(sheetPageSize(opts({ orientation: 'landscape' }))[0]).toBeCloseTo(841.89)
  })

  it('kelompok foto berurutan', () => {
    const g = imageGroups([{ kind: 'image' }, { kind: 'image' }, { kind: 'pdf' }, { kind: 'image' }])
    expect(g.map((x) => x.length)).toEqual([2, 1])
  })

  it('foto yang terakhir diubah digambar paling atas', () => {
    const o = opts({ imageSize: 'custom', unit: 'cm', imageW: 3, margin: 20 })
    const P = packSheets(items(3), o, { f0: { page: 0, cx: 0.5, cy: 0.5, wf: 0.3, ratio: 1, z: 2 } })
    expect(drawOrder(items(3), P.rects).map((f) => f.id)).toEqual(['f1', 'f2', 'f0'])
  })
})
