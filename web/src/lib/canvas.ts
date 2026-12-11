export interface PngResult {
  url: string
  width: number
  height: number
}

/** Potong area transparan di tepi canvas. */
export function trimCanvas(src: HTMLCanvasElement, pad = 8): HTMLCanvasElement | null {
  const ctx = src.getContext('2d')!
  const { width, height } = src
  const data = ctx.getImageData(0, 0, width, height).data
  let top = height, left = width, right = -1, bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < left) left = x
        if (x > right) right = x
        if (y < top) top = y
        if (y > bottom) bottom = y
      }
    }
  }
  if (right < 0) return null
  left = Math.max(0, left - pad)
  top = Math.max(0, top - pad)
  right = Math.min(width - 1, right + pad)
  bottom = Math.min(height - 1, bottom + pad)
  const out = document.createElement('canvas')
  out.width = right - left + 1
  out.height = bottom - top + 1
  out.getContext('2d')!.drawImage(src, left, top, out.width, out.height, 0, 0, out.width, out.height)
  return out
}

export const toPng = (c: HTMLCanvasElement): PngResult => ({ url: c.toDataURL('image/png'), width: c.width, height: c.height })

/** Render teks ke PNG transparan resolusi tinggi. */
export async function textToPng(text: string, color: string, family: string, weight = 'normal'): Promise<PngResult | null> {
  const size = 120
  const font = `${weight} ${size}px ${family}`
  try {
    await document.fonts.load(font, text)
  } catch {
    /* pakai font cadangan */
  }
  const lines = text.split('\n')
  const c = document.createElement('canvas')
  const ctx = c.getContext('2d')!
  ctx.font = font
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width), 1)
  c.width = Math.ceil(w + size)
  c.height = Math.ceil(lines.length * size * 1.35 + size * 0.6)
  ctx.font = font
  ctx.fillStyle = color
  ctx.textBaseline = 'top'
  lines.forEach((l, i) => ctx.fillText(l, size / 2, size * 0.3 + i * size * 1.35))
  const trimmed = trimCanvas(c, 6)
  return trimmed ? toPng(trimmed) : null
}

/** Ubah file gambar apa pun menjadi PNG (maks. 1600 px). */
export async function fileToPng(file: Blob, max = 1600): Promise<PngResult> {
  const bmp = await createImageBitmap(file)
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * s)
  c.height = Math.round(bmp.height * s)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return toPng(c)
}
