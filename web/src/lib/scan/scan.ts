/**
 * Inti pemindai dokumen: deteksi tepi kertas, luruskan perspektif, dan filter
 * ala aplikasi scanner. Semua fungsi murni di atas buffer RGBA, jadi bisa diuji
 * tanpa DOM dan dipakai di canvas mana pun.
 */

export interface Pt { x: number; y: number }
/** Empat sudut: kiri atas, kanan atas, kanan bawah, kiri bawah. */
export type Quad = [Pt, Pt, Pt, Pt]
export interface Img { data: Uint8ClampedArray; width: number; height: number }
export type ScanFilter = 'original' | 'magic' | 'gray' | 'bw'

const newImg = (width: number, height: number): Img => ({ data: new Uint8ClampedArray(width * height * 4), width, height })
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

/** Sudut bawaan: seluruh foto, sedikit masuk dari tepi. */
export function insetQuad(w: number, h: number, f = 0): Quad {
  const dx = w * f, dy = h * f
  return [{ x: dx, y: dy }, { x: w - dx, y: dy }, { x: w - dx, y: h - dy }, { x: dx, y: h - dy }]
}

/** Urutkan 4 titik sembarang menjadi kiri atas, kanan atas, kanan bawah, kiri bawah. */
export function orderQuad(p: Pt[]): Quad {
  const s = [...p].sort((a, b) => a.x + a.y - (b.x + b.y))
  const d = [...p].sort((a, b) => a.y - a.x - (b.y - b.x))
  return [s[0], d[0], s[3], d[3]]
}

/** Ukuran keluaran (px) dari panjang sisi sudut, dibatasi sisi terpanjang `max`. */
export function outputSize(q: Quad, max = 2480): [number, number] {
  let w = Math.max(dist(q[0], q[1]), dist(q[3], q[2]))
  let h = Math.max(dist(q[0], q[3]), dist(q[1], q[2]))
  const s = Math.min(1, max / Math.max(w, h))
  w = Math.max(1, Math.round(w * s)); h = Math.max(1, Math.round(h * s))
  return [w, h]
}

/** Homografi yang memetakan persegi panjang 0..w × 0..h ke segi empat q (dari titik keluaran ke titik sumber). */
export function homography(w: number, h: number, q: Quad): number[] {
  const src = [[0, 0], [w, 0], [w, h], [0, h]]
  const A: number[][] = []
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], { x: u, y: v } = q[i]
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u])
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v])
  }
  // eliminasi Gauss dengan pivot parsial (8 persamaan, 8 bilangan tak diketahui)
  for (let c = 0; c < 8; c++) {
    let piv = c
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r
    ;[A[c], A[piv]] = [A[piv], A[c]]
    const d = A[c][c] || 1e-12
    for (let r = 0; r < 8; r++) {
      if (r === c) continue
      const f = A[r][c] / d
      for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]
    }
  }
  const hm = A.map((r, i) => r[8] / (A[i][i] || 1e-12))
  return [...hm, 1]
}

/** Luruskan segi empat q dari src menjadi gambar w × h (interpolasi bilinear). */
export function warp(src: Img, q: Quad, w: number, h: number): Img {
  const out = newImg(w, h)
  const H = homography(w, h, q)
  const sw = src.width, sh = src.height, sd = src.data, od = out.data
  let o = 0
  for (let y = 0; y < h; y++) {
    const yy = y + 0.5
    for (let x = 0; x < w; x++, o += 4) {
      const xx = x + 0.5
      const z = H[6] * xx + H[7] * yy + H[8]
      let u = (H[0] * xx + H[1] * yy + H[2]) / z - 0.5
      let v = (H[3] * xx + H[4] * yy + H[5]) / z - 0.5
      if (u < 0) u = 0; else if (u > sw - 1) u = sw - 1
      if (v < 0) v = 0; else if (v > sh - 1) v = sh - 1
      const x0 = u | 0, y0 = v | 0, x1 = Math.min(x0 + 1, sw - 1), y1 = Math.min(y0 + 1, sh - 1)
      const fx = u - x0, fy = v - y0
      const i00 = (y0 * sw + x0) * 4, i10 = (y0 * sw + x1) * 4, i01 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4
      for (let c = 0; c < 3; c++) {
        const a = sd[i00 + c] + (sd[i10 + c] - sd[i00 + c]) * fx
        const b = sd[i01 + c] + (sd[i11 + c] - sd[i01 + c]) * fx
        od[o + c] = a + (b - a) * fy
      }
      od[o + 3] = 255
    }
  }
  return out
}

/** Kecilkan (rata-rata kotak) supaya sisi terpanjang ≤ max. */
export function downscale(src: Img, max: number): { img: Img; scale: number } {
  const s = Math.min(1, max / Math.max(src.width, src.height))
  if (s === 1) return { img: src, scale: 1 }
  const w = Math.max(1, Math.round(src.width * s)), h = Math.max(1, Math.round(src.height * s))
  const out = newImg(w, h)
  const rx = src.width / w, ry = src.height / h
  for (let y = 0; y < h; y++) {
    const ya = Math.floor(y * ry), yb = Math.max(ya + 1, Math.floor((y + 1) * ry))
    for (let x = 0; x < w; x++) {
      const xa = Math.floor(x * rx), xb = Math.max(xa + 1, Math.floor((x + 1) * rx))
      let r = 0, g = 0, b = 0, n = 0
      for (let yy = ya; yy < yb; yy++) for (let xx = xa; xx < xb; xx++) {
        const i = (yy * src.width + xx) * 4
        r += src.data[i]; g += src.data[i + 1]; b += src.data[i + 2]; n++
      }
      const o = (y * w + x) * 4
      out.data[o] = r / n; out.data[o + 1] = g / n; out.data[o + 2] = b / n; out.data[o + 3] = 255
    }
  }
  return { img: out, scale: s }
}

const luma = (d: Uint8ClampedArray, i: number) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]

/** Ambang Otsu dari histogram 256 tingkat. */
function otsu(hist: Uint32Array, total: number): number {
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * hist[i]
  let sumB = 0, wB = 0, best = 0, th = 128
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue
    const wF = total - wB; if (!wF) break
    sumB += t * hist[t]
    const mB = sumB / wB, mF = (sum - sumB) / wF
    const between = wB * wF * (mB - mF) ** 2
    if (between > best) { best = between; th = t }
  }
  return th
}

/**
 * Cari kertas di foto: kertas biasanya bagian terang terbesar. Ambil komponen
 * terang terbesar setelah ambang Otsu, lalu sudutnya = titik ekstrem pada arah
 * diagonal. Hasilkan null bila tidak meyakinkan (terlalu kecil / hampir seluruh foto).
 */
export function detectQuad(src: Img): Quad | null {
  const { img, scale } = downscale(src, 360)
  const w = img.width, h = img.height, n = w * h
  const g = new Uint8Array(n), hist = new Uint32Array(256)
  for (let i = 0; i < n; i++) { const v = luma(img.data, i * 4) | 0; g[i] = v; hist[v]++ }
  const th = otsu(hist, n)
  const mask = new Uint8Array(n)
  for (let i = 0; i < n; i++) mask[i] = g[i] > th ? 1 : 0
  // komponen terhubung terbesar (4-tetangga)
  const label = new Int32Array(n).fill(-1)
  const stack = new Int32Array(n)
  let bestId = -1, bestSize = 0, id = 0
  for (let s = 0; s < n; s++) {
    if (!mask[s] || label[s] >= 0) continue
    let top = 0, size = 0
    stack[top++] = s; label[s] = id
    while (top) {
      const p = stack[--top]; size++
      const x = p % w, y = (p / w) | 0
      if (x > 0 && mask[p - 1] && label[p - 1] < 0) { label[p - 1] = id; stack[top++] = p - 1 }
      if (x < w - 1 && mask[p + 1] && label[p + 1] < 0) { label[p + 1] = id; stack[top++] = p + 1 }
      if (y > 0 && mask[p - w] && label[p - w] < 0) { label[p - w] = id; stack[top++] = p - w }
      if (y < h - 1 && mask[p + w] && label[p + w] < 0) { label[p + w] = id; stack[top++] = p + w }
    }
    if (size > bestSize) { bestSize = size; bestId = id }
    id++
  }
  if (bestId < 0 || bestSize < n * 0.08 || bestSize > n * 0.97) return null
  let tl = { x: 0, y: 0, v: Infinity }, br = { x: 0, y: 0, v: -Infinity }, tr = { x: 0, y: 0, v: -Infinity }, bl = { x: 0, y: 0, v: Infinity }
  for (let p = 0; p < n; p++) {
    if (label[p] !== bestId) continue
    const x = p % w, y = (p / w) | 0
    if (x + y < tl.v) tl = { x, y, v: x + y }
    if (x + y > br.v) br = { x, y, v: x + y }
    if (x - y > tr.v) tr = { x, y, v: x - y }
    if (x - y < bl.v) bl = { x, y, v: x - y }
  }
  const k = 1 / scale
  const q: Quad = [
    { x: tl.x * k, y: tl.y * k }, { x: (tr.x + 1) * k, y: tr.y * k },
    { x: (br.x + 1) * k, y: (br.y + 1) * k }, { x: bl.x * k, y: (bl.y + 1) * k },
  ]
  // tolak bentuk yang terlalu gepeng
  const [ow, oh] = outputSize(q, 1e9)
  if (ow < src.width * 0.15 || oh < src.height * 0.15) return null
  return q
}

/** Blur kotak terpisah (horizontal lalu vertikal) pada kanal tunggal. */
function boxBlur(ch: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    let acc = 0
    const row = y * w
    for (let x = -r; x <= r; x++) acc += ch[row + Math.min(w - 1, Math.max(0, x))]
    for (let x = 0; x < w; x++) {
      tmp[row + x] = acc / (2 * r + 1)
      acc += ch[row + Math.min(w - 1, x + r + 1)] - ch[row + Math.max(0, x - r)]
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / (2 * r + 1)
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]
    }
  }
  return out
}

/** Perkiraan terang kertas (latar) per piksel: blur besar di gambar kecil, lalu dibaca bilinear. */
function background(src: Img): (x: number, y: number) => number {
  const { img } = downscale(src, 160)
  const w = img.width, h = img.height
  const ch = new Float32Array(w * h)
  // ambil nilai terang (maks kanal) supaya tinta berwarna tidak dianggap latar
  for (let i = 0; i < w * h; i++) ch[i] = Math.max(img.data[i * 4], img.data[i * 4 + 1], img.data[i * 4 + 2])
  // "tutup" tinta: maks lokal dulu, baru blur
  const mx = new Float32Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let m = 0
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = Math.min(w - 1, Math.max(0, x + dx)), yy = Math.min(h - 1, Math.max(0, y + dy))
      m = Math.max(m, ch[yy * w + xx])
    }
    mx[y * w + x] = m
  }
  const bg = boxBlur(mx, w, h, Math.max(2, Math.round(Math.max(w, h) / 16)))
  const sx = w / src.width, sy = h / src.height
  return (x, y) => {
    const u = Math.min(w - 1, Math.max(0, x * sx - 0.5)), v = Math.min(h - 1, Math.max(0, y * sy - 0.5))
    const x0 = u | 0, y0 = v | 0, x1 = Math.min(x0 + 1, w - 1), y1 = Math.min(y0 + 1, h - 1)
    const fx = u - x0, fy = v - y0
    const a = bg[y0 * w + x0] + (bg[y0 * w + x1] - bg[y0 * w + x0]) * fx
    const b = bg[y1 * w + x0] + (bg[y1 * w + x1] - bg[y1 * w + x0]) * fx
    return Math.max(24, a + (b - a) * fy)
  }
}

/**
 * Filter ala scanner.
 * - magic: ratakan bayangan (bagi dengan perkiraan latar), putihkan kertas, tinta lebih pekat, warna tetap.
 * - gray: seperti magic, tapi abu-abu.
 * - bw: hitam-putih tajam dengan ambang adaptif.
 */
export function applyFilter(src: Img, f: ScanFilter): Img {
  if (f === 'original') return src
  const w = src.width, h = src.height, sd = src.data
  const out = newImg(w, h), od = out.data
  const bg = background(src)
  // kurva: nilai ≥ 0.92 dari latar jadi putih, sisanya diregangkan dengan gamma supaya tinta pekat
  const curve = (r: number) => (r >= 0.92 ? 255 : 255 * Math.pow(Math.max(0, r / 0.92), 1.6))
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4
    const b = bg(x, y)
    if (f === 'magic') {
      for (let c = 0; c < 3; c++) od[i + c] = curve(sd[i + c] / b)
    } else {
      const v = curve(luma(sd, i) / b)
      if (f === 'gray') od[i] = od[i + 1] = od[i + 2] = v
      else od[i] = od[i + 1] = od[i + 2] = v > 150 ? 255 : 0
    }
    od[i + 3] = 255
  }
  return out
}

/** Putar 90° searah jarum jam (turns = 1..3). */
export function rotate90(src: Img, turns: number): Img {
  turns = ((turns % 4) + 4) % 4
  if (!turns) return src
  const sw = src.width, sh = src.height
  const w = turns % 2 ? sh : sw, h = turns % 2 ? sw : sh
  const out = newImg(w, h)
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    let nx = x, ny = y
    if (turns === 1) { nx = sh - 1 - y; ny = x } else if (turns === 2) { nx = sw - 1 - x; ny = sh - 1 - y } else { nx = y; ny = sw - 1 - x }
    const i = (y * sw + x) * 4, o = (ny * w + nx) * 4
    out.data[o] = src.data[i]; out.data[o + 1] = src.data[i + 1]; out.data[o + 2] = src.data[i + 2]; out.data[o + 3] = 255
  }
  return out
}

/** Proses lengkap satu halaman: luruskan → putar → filter. */
export function processPage(src: Img, q: Quad, filter: ScanFilter, turns: number, max = 2480): Img {
  const [w, h] = outputSize(q, max)
  return applyFilter(rotate90(warp(src, q, w, h), turns), filter)
}
