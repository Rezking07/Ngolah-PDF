import { describe, expect, it } from 'vitest'
import { customImageError, customPageError, DEFAULT_IMAGE_OPTS, imageLayout, toPlacement, toPt, type ImagePageOptions } from './imageLayout'

const opts = (o: Partial<ImagePageOptions>): ImagePageOptions => ({ ...DEFAULT_IMAGE_OPTS, ...o })
const cm = (v: number) => toPt(v, 'cm')
const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 1)

// foto lanskap 1200x900 px = 900x675 pt; foto potret 900x1200 px
const LAND = [900, 675] as const
const PORT = [675, 900] as const

describe('imageLayout', () => {
  it('A4 otomatis: foto lanskap membuat halaman lanskap, foto memenuhi area', () => {
    const L = imageLayout(...LAND, opts({ pageSize: 'A4', margin: 20 }))
    close(L.pw, 841.89)
    close(L.ph, 595.28)
    close(L.h, 595.28 - 40) // 4:3 mentok di tinggi
    close(L.w, (595.28 - 40) * 4 / 3)
  })

  it('F4 tersedia (21,5 × 33 cm)', () => {
    const L = imageLayout(...PORT, opts({ pageSize: 'F4' }))
    close(L.pw, cm(21.5))
    close(L.ph, cm(33))
  })

  it('kertas custom 10 × 15 cm mengikuti orientasi foto', () => {
    const p = imageLayout(...PORT, opts({ pageSize: 'custom', unit: 'cm', customW: 10, customH: 15, margin: 0 }))
    close(p.pw, cm(10))
    close(p.ph, cm(15))
    const l = imageLayout(...LAND, opts({ pageSize: 'custom', unit: 'cm', customW: 10, customH: 15, margin: 0 }))
    close(l.pw, cm(15))
    close(l.ph, cm(10))
    const forced = imageLayout(...LAND, opts({ pageSize: 'custom', unit: 'mm', customW: 100, customH: 150, orientation: 'portrait', margin: 0 }))
    close(forced.pw, cm(10))
  })

  it('persentase memperkecil foto dari ukuran pas halaman, tetap di tengah', () => {
    const full = imageLayout(...PORT, opts({ pageSize: 'A4' }))
    const half = imageLayout(...PORT, opts({ pageSize: 'A4', imageSize: 'percent', percent: 50 }))
    close(half.w, full.w / 2)
    close(half.x + half.w / 2, half.pw / 2)
    close(half.y + half.h / 2, half.ph / 2)
  })

  it('ukuran tertentu 3 × 4 cm di kiri atas (pas foto)', () => {
    const L = imageLayout(...PORT, opts({ pageSize: 'A4', imageSize: 'custom', unit: 'cm', imageW: 3, imageH: 4, position: 'top-left', margin: 20 }))
    close(L.w, cm(3))
    close(L.h, cm(4))
    close(L.x, 20)
    close(L.y + L.h, L.ph - 20)
    expect(L.clamped).toBe(false)
  })

  it('tinggi kosong mengikuti rasio foto', () => {
    const L = imageLayout(...LAND, opts({ pageSize: 'A4', imageSize: 'custom', unit: 'cm', imageW: 8, imageH: null }))
    close(L.w, cm(8))
    close(L.h, cm(6))
  })

  it('foto lebih besar dari area cetak dikecilkan dan ditandai', () => {
    const L = imageLayout(...PORT, opts({ pageSize: 'A5', imageSize: 'custom', unit: 'cm', imageW: 30, imageH: null }))
    expect(L.clamped).toBe(true)
    expect(L.w).toBeLessThanOrEqual(L.pw - 40 + 0.01)
    expect(L.h).toBeLessThanOrEqual(L.ph - 40 + 0.01)
  })

  it('halaman "sesuai gambar" dengan ukuran tertentu: halaman = foto + margin', () => {
    const L = imageLayout(...LAND, opts({ pageSize: 'fit', imageSize: 'custom', unit: 'cm', imageW: 10, imageH: null, margin: 20 }))
    close(L.pw, cm(10) + 40)
    close(L.w, cm(10))
  })

  it('validasi kertas dan foto custom', () => {
    expect(customPageError(opts({ pageSize: 'custom', unit: 'cm', customW: 1, customH: 10 }))).toBe('opt.customPageInvalid')
    expect(customPageError(opts({ pageSize: 'custom', unit: 'cm', customW: NaN, customH: 10 }))).toBe('opt.customPageInvalid')
    expect(customPageError(opts({ pageSize: 'custom', unit: 'cm', customW: 2.5, customH: 3, margin: 40 }))).toBe('opt.marginTooBig')
    expect(customPageError(opts({ pageSize: 'custom', unit: 'cm', customW: 10, customH: 15 }))).toBeNull()
    expect(customImageError(opts({ imageSize: 'custom', imageW: 0 }))).toBe('opt.imageSizeInvalid')
    expect(customImageError(opts({ imageSize: 'custom', imageW: 3, imageH: null }))).toBeNull()
  })

  it('letak manual: posisi & ukuran pecahan halaman, bolak-balik dengan toPlacement', () => {
    const auto = imageLayout(...LAND, opts({}))
    const back = imageLayout(...LAND, opts({}), toPlacement(auto))
    close(back.x, auto.x); close(back.y, auto.y); close(back.w, auto.w); close(back.h, auto.h)
    // foto selebar setengah kertas, pusat di seperempat kiri-atas, boleh keluar kertas
    const L = imageLayout(...LAND, opts({}), { cx: 0.25, cy: 0.25, wf: 0.5, ratio: 0.75 })
    close(L.w, L.pw / 2); close(L.h, L.pw / 2 * 0.75)
    close(L.x, 0)
    close(L.ph - L.y - L.h, L.ph / 4 - L.h / 2)
    expect(L.clamped).toBe(false)
  })
})
