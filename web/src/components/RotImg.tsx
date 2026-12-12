import type { CSSProperties } from 'react'
import type { Rotation } from '../lib/pdf/imageLayout'

/**
 * Foto yang diputar `rot` derajat searah jarum jam sehingga mengisi kotak l, t, w, h.
 * `x`/`y` mengubah angka (pt) menjadi nilai CSS (px atau % halaman).
 */
export function RotImg({ src, rot = 0, l, t, w, h, x, y, className = '', style }: {
  src: string
  rot?: Rotation
  l: number
  t: number
  w: number
  h: number
  x: (v: number) => string
  y: (v: number) => string
  className?: string
  style?: CSSProperties
}) {
  // ukuran foto sebelum diputar: lebar dan tinggi bertukar pada 90° dan 270°
  const side = rot % 180 !== 0
  const iw = side ? h : w
  const ih = side ? w : h
  const cx = l + w / 2
  const cy = t + h / 2
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      className={`absolute max-w-none ${className}`}
      style={{
        left: x(cx - iw / 2),
        top: y(cy - ih / 2),
        // kotak sebelum diputar (CSS memutar di sekitar titik tengahnya)
        width: x(iw),
        height: y(ih),
        transform: rot ? `rotate(${rot}deg)` : undefined,
        ...style,
      }}
    />
  )
}
