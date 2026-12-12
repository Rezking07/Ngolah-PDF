import * as pdfjs from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { FileItem } from '../types'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export type { PDFDocumentProxy }

/** pdf.js memindahkan buffer ke worker, jadi selalu kirim salinan. */
export function openPdf(bytes: Uint8Array, password?: string): Promise<PDFDocumentProxy> {
  return pdfjs.getDocument({ data: bytes.slice(), password }).promise
}

export function isPasswordError(e: unknown): boolean {
  return !!e && typeof e === 'object' && (e as { name?: string }).name === 'PasswordException'
}

/** Render satu halaman (1-based) ke canvas dengan lebar tertentu (px CSS). */
export async function renderPage(
  doc: PDFDocumentProxy,
  pageNumber: number,
  opts: { width?: number; scale?: number; rotate?: number; type?: 'image/png' | 'image/jpeg'; quality?: number; background?: string } = {},
): Promise<{ url: string; width: number; height: number; canvas: HTMLCanvasElement }> {
  const page = await doc.getPage(pageNumber)
  const rotation = (((page.rotate + (opts.rotate ?? 0)) % 360) + 360) % 360
  const base = page.getViewport({ scale: 1, rotation })
  let scale = opts.scale ?? (opts.width ? opts.width / base.width : 1)
  // batasi ukuran canvas agar browser mobile tidak kehabisan memori
  const maxSide = 5000
  scale = Math.min(scale, maxSide / Math.max(base.width, base.height))
  const viewport = page.getViewport({ scale, rotation })
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = opts.background ?? '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  await page.render({ canvas, canvasContext: ctx, viewport }).promise
  const url = canvas.toDataURL(opts.type ?? 'image/jpeg', opts.quality ?? 0.8)
  page.cleanup()
  return { url, width: base.width, height: base.height, canvas }
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/jpeg', quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas.toBlob failed'))), type, quality),
  )
}

async function imageThumb(file: File, size = 240): Promise<{ url: string; w: number; h: number }> {
  const bmp = await createImageBitmap(file)
  const s = Math.min(1, size / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(bmp.width * s))
  c.height = Math.max(1, Math.round(bmp.height * s))
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  const dims = { w: bmp.width, h: bmp.height }
  bmp.close()
  return { url: c.toDataURL('image/jpeg', 0.8), ...dims }
}

/** Baca info file: jumlah halaman, status terkunci, thumbnail. */
export async function inspectFile(item: FileItem): Promise<Partial<FileItem>> {
  if (item.kind === 'image') {
    try {
      const t = await imageThumb(item.file)
      return { thumb: t.url, imgW: t.w, imgH: t.h, pageCount: 1 }
    } catch {
      return { broken: true }
    }
  }
  if (item.kind === 'video') {
    const { probeDuration } = await import('../media/convert')
    const duration = await probeDuration(item.file)
    return duration ? { duration } : { broken: true }
  }
  if (item.kind !== 'pdf') return {}
  try {
    const doc = await openPdf(new Uint8Array(await item.file.arrayBuffer()))
    const { url } = await renderPage(doc, 1, { width: 240 })
    const pageCount = doc.numPages
    await closePdf(doc)
    return { pageCount, thumb: url }
  } catch (e) {
    if (isPasswordError(e)) return { encrypted: true }
    return { broken: true }
  }
}

/** Tutup dokumen dan bebaskan worker/memori. */
export function closePdf(doc: PDFDocumentProxy): Promise<void> {
  return doc.loadingTask.destroy()
}
