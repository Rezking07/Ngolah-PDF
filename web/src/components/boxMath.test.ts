import { describe, expect, it } from 'vitest'
import { rotDims, toPt, turn } from '../lib/pdf/imageLayout'
import { fmtLen, printDpi, resizeBox } from './boxMath'

describe('putar & ukuran asli', () => {
  it('putar 90° bertukar lebar-tinggi, kiri/kanan berputar penuh', () => {
    expect(rotDims(300, 200, 90)).toEqual([200, 300])
    expect(rotDims(300, 200, 180)).toEqual([300, 200])
    expect(turn(0, 1)).toBe(90)
    expect(turn(0, -1)).toBe(270)
    expect(turn(270, 1)).toBe(0)
  })

  it('perkiraan dpi: foto 1200 px selebar 4 inci = 300 dpi, juga saat diputar', () => {
    expect(printDpi(1200, 900, 4 * 72, 3 * 72)).toBe(300)
    // diputar 90°: kotak 3 × 4 inci memuat foto 1200 × 900 px
    expect(printDpi(1200, 900, 3 * 72, 4 * 72, 90)).toBe(300)
    expect(printDpi(600, 450, 4 * 72, 3 * 72)).toBe(150)
  })

  it('format panjang memakai koma', () => {
    expect(fmtLen(toPt(9.5, 'cm'), 'cm')).toBe('9,5')
  })

  it('tarik sudut kanan bawah dengan rasio terkunci', () => {
    const b = resizeBox({ l: 0, t: 0, w: 100, h: 50 }, 'se', 50, 0, false)
    expect(b.w).toBeCloseTo(150)
    expect(b.h).toBeCloseTo(75)
  })
})
