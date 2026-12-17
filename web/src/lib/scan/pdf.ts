import { PDFDocument } from '@cantoo/pdf-lib'
import { detectQuad, type Img, insetQuad, processPage, type Quad, type ScanFilter } from './scan'

export type ScanPaper = 'auto' | 'a4' | 'f4' | 'letter'
export const PAPER_PT: Record<Exclude<ScanPaper, 'auto'>, [number, number]> = {
  a4: [595.28, 841.89],
  f4: [609.45, 935.43],
  letter: [612, 792],
}

/** Sudut dalam pecahan (0..1) dari lebar/tinggi foto, supaya tidak bergantung resolusi. */
export type NQuad = [number, number][]
export const toQuad = (n: NQuad, w: number, h: number): Quad => n.map(([x, y]) => ({ x: x * w, y: y * h })) as Quad
export const fromQuad = (q: Quad, w: number, h: number): NQuad => q.map((p) => [p.x / w, p.y / h])

/** Buka foto (orientasi EXIF diikuti) sebagai buffer RGBA dengan sisi terpanjang ≤ max. */
export async function decode(file: Blob, max: number): Promise<Img> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const w = Math.max(1, Math.round(bmp.width * s)), h = Math.max(1, Math.round(bmp.height * s))
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  const d = ctx.getImageData(0, 0, w, h)
  return { data: d.data, width: w, height: h }
}

export function toCanvas(img: Img): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = img.width; c.height = img.height
  c.getContext('2d')!.putImageData(new ImageData(img.data as Uint8ClampedArray<ArrayBuffer>, img.width, img.height), 0, 0)
  return c
}

export const toJpeg = (c: HTMLCanvasElement, q: number) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', q))

/** Sudut otomatis untuk foto yang baru ditambahkan. */
export async function autoQuad(file: Blob): Promise<{ quad: NQuad; found: boolean }> {
  const img = await decode(file, 900)
  const q = detectQuad(img)
  return { quad: fromQuad(q ?? insetQuad(img.width, img.height), img.width, img.height), found: !!q }
}

export interface ScanItem {
  id: string
  file: Blob
  quad: NQuad
  filter: ScanFilter
  turns: number
}

/** Hasil satu halaman sebagai canvas. */
export async function renderItem(it: ScanItem, max: number): Promise<HTMLCanvasElement> {
  const src = await decode(it.file, Math.round(max * 1.25))
  return toCanvas(processPage(src, toQuad(it.quad, src.width, src.height), it.filter, it.turns, max))
}

/** Buat PDF dari halaman-halaman pindaian. */
export async function buildScanPdf(items: ScanItem[], paper: ScanPaper, hq: boolean, onProgress: (f: number) => void): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  pdf.setProducer('OlahPDF')
  pdf.setCreator('OlahPDF · Scan Dokumen')
  for (let i = 0; i < items.length; i++) {
    const c = await renderItem(items[i], hq ? 2800 : 2000)
    const jpg = await pdf.embedJpg(new Uint8Array(await (await toJpeg(c, hq ? 0.9 : 0.8)).arrayBuffer()))
    let pw: number, ph: number
    if (paper === 'auto') {
      // lebar seperti A4, tinggi mengikuti dokumen
      pw = c.width >= c.height ? PAPER_PT.a4[1] : PAPER_PT.a4[0]
      ph = (pw * c.height) / c.width
    } else {
      ;[pw, ph] = PAPER_PT[paper]
      if (c.width > c.height) [pw, ph] = [ph, pw]
    }
    const page = pdf.addPage([pw, ph])
    const s = Math.min(pw / c.width, ph / c.height)
    const w = c.width * s, h = c.height * s
    page.drawImage(jpg, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h })
    c.width = c.height = 0
    onProgress((i + 1) / items.length)
  }
  return pdf.save()
}
