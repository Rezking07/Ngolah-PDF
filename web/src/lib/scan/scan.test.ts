import { describe, expect, it } from 'vitest'
import { applyFilter, detectQuad, homography, type Img, orderQuad, outputSize, processPage, type Quad, rotate90, warp } from './scan'

/** Meja gelap dengan kertas putih miring (segi empat q) bertinta satu garis hitam. */
function scene(w: number, h: number, q: Quad): Img {
  const data = new Uint8ClampedArray(w * h * 4)
  const inside = (x: number, y: number) => {
    let s = 0
    for (let i = 0; i < 4; i++) {
      const a = q[i], b = q[(i + 1) % 4]
      const c = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)
      if (c !== 0) { const sg = Math.sign(c); if (s && sg !== s) return false; s = sg }
    }
    return true
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4
    const v = inside(x + 0.5, y + 0.5) ? 235 : 60
    data[i] = v; data[i + 1] = v; data[i + 2] = v - 10; data[i + 3] = 255
  }
  return { data, width: w, height: h }
}

const near = (a: number, b: number, tol: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol)

describe('scan', () => {
  it('homografi memetakan sudut keluaran tepat ke sudut sumber', () => {
    const q: Quad = [{ x: 30, y: 20 }, { x: 410, y: 50 }, { x: 380, y: 560 }, { x: 10, y: 520 }]
    const H = homography(200, 300, q)
    const map = (x: number, y: number) => {
      const z = H[6] * x + H[7] * y + H[8]
      return [(H[0] * x + H[1] * y + H[2]) / z, (H[3] * x + H[4] * y + H[5]) / z]
    }
    ;([[0, 0], [200, 0], [200, 300], [0, 300]] as const).forEach(([x, y], i) => {
      const [u, v] = map(x, y)
      near(u, q[i].x, 1e-6); near(v, q[i].y, 1e-6)
    })
  })

  it('orderQuad mengurutkan titik acak jadi kiri atas, kanan atas, kanan bawah, kiri bawah', () => {
    const q = orderQuad([{ x: 90, y: 95 }, { x: 5, y: 10 }, { x: 8, y: 92 }, { x: 95, y: 3 }])
    expect(q).toEqual([{ x: 5, y: 10 }, { x: 95, y: 3 }, { x: 90, y: 95 }, { x: 8, y: 92 }])
  })

  it('mendeteksi kertas miring di atas meja gelap', () => {
    const q: Quad = [{ x: 60, y: 40 }, { x: 330, y: 70 }, { x: 300, y: 420 }, { x: 40, y: 380 }]
    const found = detectQuad(scene(400, 480, q))
    expect(found).not.toBeNull()
    found!.forEach((p, i) => { near(p.x, q[i].x, 6); near(p.y, q[i].y, 6) })
  })

  it('tidak menebak bila foto tidak berisi kertas', () => {
    const flat: Img = { data: new Uint8ClampedArray(100 * 100 * 4).fill(128), width: 100, height: 100 }
    expect(detectQuad(flat)).toBeNull()
  })

  it('pelurusan menghasilkan halaman putih bersih tanpa meja', () => {
    const q: Quad = [{ x: 60, y: 40 }, { x: 330, y: 70 }, { x: 300, y: 420 }, { x: 40, y: 380 }]
    const src = scene(400, 480, q)
    const [w, h] = outputSize(q)
    const out = warp(src, q, w, h)
    // sampel di dalam (menjauh 4 px dari tepi) semuanya kertas
    let dark = 0
    for (let y = 4; y < h - 4; y += 5) for (let x = 4; x < w - 4; x += 5) if (out.data[(y * w + x) * 4] < 200) dark++
    expect(dark).toBe(0)
  })

  it('filter ajaib memutihkan kertas yang bayangannya tidak rata, tinta tetap gelap', () => {
    const w = 200, h = 100, data = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const paper = 230 - x * 0.5 // kiri terang, kanan ada bayangan
      const ink = x > 95 && x < 105 && y > 30 && y < 70
      const v = ink ? 40 : paper
      data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255
    }
    const out = applyFilter({ data, width: w, height: h }, 'magic')
    expect(out.data[(10 * w + 10) * 4]).toBe(255)
    expect(out.data[(10 * w + 190) * 4]).toBe(255)
    expect(out.data[(50 * w + 100) * 4]).toBeLessThan(80)
    const bw = applyFilter({ data, width: w, height: h }, 'bw')
    expect(bw.data[(50 * w + 100) * 4]).toBe(0)
    expect(bw.data[(10 * w + 190) * 4]).toBe(255)
  })

  it('putar 90° menukar lebar dan tinggi, piksel kiri atas pindah ke kanan atas', () => {
    const data = new Uint8ClampedArray(3 * 2 * 4).fill(0)
    data[0] = 255 // piksel (0,0) merah
    const r = rotate90({ data, width: 3, height: 2 }, 1)
    expect([r.width, r.height]).toEqual([2, 3])
    expect(r.data[1 * 4]).toBe(255)
  })

  it('processPage membatasi sisi terpanjang', () => {
    const q: Quad = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 480 }, { x: 0, y: 480 }]
    const out = processPage(scene(400, 480, q), q, 'gray', 0, 240)
    expect(Math.max(out.width, out.height)).toBe(240)
  })
})
