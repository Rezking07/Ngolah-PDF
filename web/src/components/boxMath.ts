/** Perhitungan geser, tarik ukuran, dan tempel garis bantu untuk editor letak (pt, dari kiri-atas). */
import { fromPt, type LengthUnit, type Rotation, toPt } from '../lib/pdf/imageLayout'

export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
export const CORNERS: Handle[] = ['nw', 'ne', 'se', 'sw']
export const EDGES: Handle[] = ['n', 'e', 's', 'w']
export const CURSOR: Record<Handle, string> = {
  nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize',
}
export const HANDLE_POS: Record<Handle, [number, number]> = {
  nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5],
}
export const MIN_PT = toPt(5, 'mm')
export const SNAP_PX = 7
export const KEEP_PT = toPt(10, 'mm')

export interface Box { l: number; t: number; w: number; h: number }

/** Ubah ukuran kotak dari pegangan `kind` sejauh dx, dy. free = rasio tidak dikunci. */
export function resizeBox(b0: Box, kind: Handle, dx: number, dy: number, free: boolean): Box {
  const ratio = b0.h / b0.w
  const [hx, hy] = HANDLE_POS[kind]
  let { l, t, w, h } = b0
  if (CORNERS.includes(kind)) {
    // sudut: titik seberang jadi jangkar
    const ax = hx === 0 ? b0.l + b0.w : b0.l
    const ay = hy === 0 ? b0.t + b0.h : b0.t
    const px = (hx === 0 ? b0.l : b0.l + b0.w) + dx
    const py = (hy === 0 ? b0.t : b0.t + b0.h) + dy
    w = Math.max(MIN_PT, hx === 0 ? ax - px : px - ax)
    h = Math.max(MIN_PT, hy === 0 ? ay - py : py - ay)
    if (!free) {
      // ikuti arah tarikan yang paling jauh, rasio tetap
      if (w * ratio > h) h = w * ratio
      else w = h / ratio
    }
    l = hx === 0 ? ax - w : ax
    t = hy === 0 ? ay - h : ay
  } else if (kind === 'e' || kind === 'w') {
    w = Math.max(MIN_PT, kind === 'e' ? b0.w + dx : b0.w - dx)
    l = kind === 'w' ? b0.l + b0.w - w : b0.l
    if (!free) {
      h = w * ratio
      t = b0.t + (b0.h - h) / 2
    }
  } else {
    h = Math.max(MIN_PT, kind === 's' ? b0.h + dy : b0.h - dy)
    t = kind === 'n' ? b0.t + b0.h - h : b0.t
    if (!free) {
      w = h / ratio
      l = b0.l + (b0.w - w) / 2
    }
  }
  return { l, t, w, h }
}

/**
 * Tempelkan tepi kiri/tengah/kanan (atau atas/tengah/bawah) kotak ke garis terdekat.
 * `centers` = garis yang juga boleh ditempeli titik tengah kotak.
 */
export function snapBox(b: Box, xs: number[], ys: number[], centers: { x: number[]; y: number[] }, tol: number) {
  const out = { ...b }
  const v: number[] = []
  const h: number[] = []
  const pick = (vals: [string, number][], targets: number[], cs: number[]) => {
    let best: { d: number; shift: number; line: number } | null = null
    for (const [edge, val] of vals) {
      for (const tx of edge === 'c' ? cs : targets) {
        const d = Math.abs(val - tx)
        if (d < tol && (!best || d < best.d)) best = { d, shift: tx - val, line: tx }
      }
    }
    return best
  }
  const bx = pick([['l', b.l], ['c', b.l + b.w / 2], ['r', b.l + b.w]], xs, centers.x)
  if (bx) {
    out.l += bx.shift
    v.push(bx.line)
  }
  const by = pick([['t', b.t], ['c', b.t + b.h / 2], ['b', b.t + b.h]], ys, centers.y)
  if (by) {
    out.t += by.shift
    h.push(by.line)
  }
  return { box: out, guides: { v, h } }
}

/** Sisakan sedikit kotak di atas kertas supaya tidak hilang dari pandangan. */
export function keepOnPage(b: Box, pw: number, ph: number): Box {
  const kx = Math.min(b.w, KEEP_PT)
  const ky = Math.min(b.h, KEEP_PT)
  return { ...b, l: Math.min(pw - kx, Math.max(kx - b.w, b.l)), t: Math.min(ph - ky, Math.max(ky - b.h, b.t)) }
}

export const UNIT_LABEL: Record<LengthUnit, string> = { mm: 'mm', cm: 'cm', in: 'inci' }

/** px layar per pt untuk tampilan "ukuran asli": CSS menganggap 1 inci = 96 px, 1 inci = 72 pt. */
export const REAL_SCALE = 96 / 72

export const roundUnit = (v: number, unit: LengthUnit) => {
  const f = unit === 'mm' ? 1 : unit === 'cm' ? 10 : 100
  return Math.round(v * f) / f
}
export const fmtLen = (pt: number, unit: LengthUnit) => String(roundUnit(fromPt(pt, unit), unit)).replace('.', ',')

/**
 * Perkiraan ketajaman cetak (dpi): jumlah piksel foto dibagi ukuran cetaknya dalam inci.
 * Kotak w × h adalah ukuran setelah diputar, jadi pada 90°/270° lebar foto tercetak sepanjang tinggi kotak.
 */
export function printDpi(pxW: number, pxH: number, w: number, h: number, rot: Rotation = 0) {
  const [fw, fh] = rot % 180 ? [h, w] : [w, h]
  return Math.round(Math.min(pxW / (fw / 72), pxH / (fh / 72)))
}
