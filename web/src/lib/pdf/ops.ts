/**
 * Semua operasi PDF yang berjalan di browser.
 * Dipakai oleh registry alat (src/tools/registry.ts) dan diuji di ops.test.ts.
 */
import {
  degrees,
  EncryptedPDFError,
  PDFDict,
  PDFDocument,
  PDFName,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  rgb,
  StandardFonts,
} from '@cantoo/pdf-lib'

/* ------------------------------------------------------------------ */
/* Membuka PDF                                                         */
/* ------------------------------------------------------------------ */

export class WrongPasswordError extends Error {}
export class LockedPdfError extends Error {}

/** Hapus sisa objek enkripsi (xref stream lama / dict Encrypt) setelah dibuka dengan kata sandi. */
function stripEncryptionLeftovers(doc: PDFDocument) {
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    const dict = obj instanceof PDFDict ? obj : (obj as { dict?: PDFDict }).dict
    if (!dict || !(dict instanceof PDFDict)) continue
    const type = dict.get(PDFName.of('Type'))
    const looksLikeEncryptDict =
      dict.has(PDFName.of('Filter')) && dict.has(PDFName.of('O')) && dict.has(PDFName.of('U'))
    if (type === PDFName.of('XRef') || dict.has(PDFName.of('Encrypt')) || looksLikeEncryptDict) {
      doc.context.delete(ref)
    }
  }
}

/**
 * Buka PDF. PDF yang hanya "dibatasi" (punya owner password, user password kosong)
 * dibuka otomatis. PDF yang butuh kata sandi untuk dibuka melempar LockedPdfError.
 */
export async function loadPdf(bytes: Uint8Array, password?: string): Promise<PDFDocument> {
  if (password !== undefined) return openWithPassword(bytes, password)
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false })
  } catch (e) {
    if (!(e instanceof EncryptedPDFError)) throw e
    try {
      return await openWithPassword(bytes, '')
    } catch {
      throw new LockedPdfError('locked')
    }
  }
}

async function openWithPassword(bytes: Uint8Array, password: string) {
  try {
    const doc = await PDFDocument.load(bytes, { password, updateMetadata: false })
    stripEncryptionLeftovers(doc)
    return doc
  } catch (e) {
    if (e instanceof Error && /password/i.test(e.message)) throw new WrongPasswordError(e.message)
    throw e
  }
}

export async function isEncrypted(bytes: Uint8Array): Promise<boolean> {
  try {
    await PDFDocument.load(bytes, { updateMetadata: false })
    return false
  } catch (e) {
    if (e instanceof EncryptedPDFError) return true
    throw e
  }
}

const save = (doc: PDFDocument) => doc.save({ useObjectStreams: true })

/* ------------------------------------------------------------------ */
/* Koordinat: halaman yang tampil (sudah diputar) -> koordinat PDF     */
/* ------------------------------------------------------------------ */

export interface PageFrame {
  /** rotasi /Rotate halaman (0, 90, 180, 270) */
  r: number
  /** lebar dan tinggi tampilan (setelah rotasi), dalam point */
  dw: number
  dh: number
  /** u, v = pecahan dari kiri dan dari atas pada tampilan. Hasil: titik PDF. */
  toPdf(u: number, v: number): { x: number; y: number }
}

export function pageFrame(page: PDFPage): PageFrame {
  const box = page.getCropBox()
  const W = box.width
  const H = box.height
  const r = (((page.getRotation().angle % 360) + 360) % 360) as 0 | 90 | 180 | 270
  const swap = r === 90 || r === 270
  const toPdf = (u: number, v: number) => {
    let x: number
    let y: number
    if (r === 90) [x, y] = [v * W, u * H]
    else if (r === 180) [x, y] = [(1 - u) * W, v * H]
    else if (r === 270) [x, y] = [W - v * W, H - u * H]
    else [x, y] = [u * W, H - v * H]
    return { x: x + box.x, y: y + box.y }
  }
  return { r, dw: swap ? H : W, dh: swap ? W : H, toPdf }
}

/* ------------------------------------------------------------------ */
/* Gambar                                                              */
/* ------------------------------------------------------------------ */

export type { ImagePageOptions, OrientationOpt, PageSizeOpt } from './imageLayout'
export { DEFAULT_IMAGE_OPTS } from './imageLayout'

/** Baca tag orientasi EXIF dari JPEG (1 = normal). */
export function jpegOrientation(bytes: Uint8Array): number {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return 1
  let i = 2
  while (i + 4 < bytes.length) {
    if (bytes[i] !== 0xff) return 1
    const marker = bytes[i + 1]
    const len = (bytes[i + 2] << 8) | bytes[i + 3]
    if (marker === 0xe1 && String.fromCharCode(...bytes.slice(i + 4, i + 8)) === 'Exif') {
      const t = i + 10
      const le = bytes[t] === 0x49
      const u16 = (o: number) => (le ? bytes[o] | (bytes[o + 1] << 8) : (bytes[o] << 8) | bytes[o + 1])
      const u32 = (o: number) =>
        le
          ? (bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) >>> 0
          : ((bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3]) >>> 0
      const ifd = t + u32(t + 4)
      const n = u16(ifd)
      for (let k = 0; k < n; k++) {
        const e = ifd + 2 + k * 12
        if (u16(e) === 0x0112) return u16(e + 8)
      }
      return 1
    }
    if (marker === 0xda) return 1
    i += 2 + len
  }
  return 1
}

/** Siapkan gambar untuk ditanam: JPEG normal & PNG langsung, selain itu lewat canvas. */
async function prepareImage(file: Blob): Promise<{ type: 'jpg' | 'png'; bytes: Uint8Array }> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50
  if (isJpeg && jpegOrientation(bytes) === 1) return { type: 'jpg', bytes }
  if (isPng) return { type: 'png', bytes }
  // WebP atau JPEG dengan rotasi EXIF: browser menerapkan orientasi saat decode
  const bmp = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = bmp.width
  canvas.height = bmp.height
  const ctx = canvas.getContext('2d')!
  if (isJpeg) {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.drawImage(bmp, 0, 0)
  bmp.close()
  const type = isJpeg ? 'image/jpeg' : 'image/png'
  const blob: Blob = await new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), type, 0.92),
  )
  return { type: isJpeg ? 'jpg' : 'png', bytes: new Uint8Array(await blob.arrayBuffer()) }
}

/**
 * Gambar foto yang diputar searah jarum jam `rot` derajat sehingga mengisi kotak X, Y, W, H (koordinat PDF, dari kiri-bawah).
 * pdf-lib memutar berlawanan jarum jam di sekitar titik (x, y), jadi titik itu digeser ke sudut yang tepat. Tanpa encode ulang.
 */
function drawRotated(page: PDFPage, img: PDFImage, X: number, Y: number, W: number, H: number, rot: Rotation) {
  if (rot === 90) page.drawImage(img, { x: X, y: Y + H, width: H, height: W, rotate: degrees(-90) })
  else if (rot === 180) page.drawImage(img, { x: X + W, y: Y + H, width: W, height: H, rotate: degrees(180) })
  else if (rot === 270) page.drawImage(img, { x: X + W, y: Y, width: H, height: W, rotate: degrees(90) })
  else page.drawImage(img, { x: X, y: Y, width: W, height: H })
}

export async function addImagePage(doc: PDFDocument, file: Blob, opts: ImagePageOptions, manual?: ManualPlacement | null, rot: Rotation = 0) {
  const prepared = await prepareImage(file)
  const img = prepared.type === 'jpg' ? await doc.embedJpg(prepared.bytes) : await doc.embedPng(prepared.bytes)
  // 1 px gambar = 0.75 pt (96 dpi)
  const { pw, ph, x, y, w, h } = imageLayout(...rotDims(img.width * 0.75, img.height * 0.75, rot), opts, manual)
  const page = doc.addPage([pw, ph])
  drawRotated(page, img, x, y, w, h, rot)
}

/* ------------------------------------------------------------------ */
/* Gabung                                                              */
/* ------------------------------------------------------------------ */

export type MergeInput =
  | {
    kind: 'pdf' | 'image'
    blob: Blob
    /** letak foto manual dari editor (khusus gambar) */
    layout?: ManualPlacement | null
    rot?: Rotation
  }
  | {
    /** satu lembar berisi beberapa foto; kotak dalam pt dari kiri-atas */
    kind: 'sheet'
    pw: number
    ph: number
    items: { blob: Blob; l: number; t: number; w: number; h: number; rot?: Rotation }[]
  }

async function addSheetPage(doc: PDFDocument, sheet: Extract<MergeInput, { kind: 'sheet' }>) {
  const page = doc.addPage([sheet.pw, sheet.ph])
  for (const it of sheet.items) {
    const prepared = await prepareImage(it.blob)
    const img = prepared.type === 'jpg' ? await doc.embedJpg(prepared.bytes) : await doc.embedPng(prepared.bytes)
    drawRotated(page, img, it.l, sheet.ph - it.t - it.h, it.w, it.h, it.rot ?? 0)
  }
}

export async function mergeInputs(
  inputs: MergeInput[],
  imageOpts: ImagePageOptions = DEFAULT_IMAGE_OPTS,
  onProgress?: (done: number, total: number) => void,
): Promise<Uint8Array> {
  const out = await PDFDocument.create()
  for (let i = 0; i < inputs.length; i++) {
    const it = inputs[i]
    if (it.kind === 'sheet') {
      await addSheetPage(out, it)
    } else if (it.kind === 'pdf') {
      const src = await loadPdf(new Uint8Array(await it.blob.arrayBuffer()))
      const pages = await out.copyPages(src, src.getPageIndices())
      pages.forEach((p) => out.addPage(p))
    } else {
      await addImagePage(out, it.blob, imageOpts, it.layout, it.rot)
    }
    onProgress?.(i + 1, inputs.length)
  }
  return save(out)
}

/* ------------------------------------------------------------------ */
/* Pisah                                                               */
/* ------------------------------------------------------------------ */

export { parseRanges } from './ranges'
import { DEFAULT_IMAGE_OPTS, imageLayout, type ImagePageOptions, type ManualPlacement, rotDims, type Rotation } from './imageLayout'
import { parseRanges } from './ranges'

export async function extractPages(src: PDFDocument, pages1: number[]): Promise<Uint8Array> {
  const out = await PDFDocument.create()
  const copied = await out.copyPages(src, pages1.map((n) => n - 1))
  copied.forEach((p) => out.addPage(p))
  return save(out)
}

export type SplitMode = 'ranges' | 'every' | 'extract'

export async function splitPdf(
  bytes: Uint8Array,
  mode: SplitMode,
  rangeText: string,
): Promise<{ label: string; bytes: Uint8Array }[]> {
  const src = await loadPdf(bytes)
  const n = src.getPageCount()
  if (mode === 'every') {
    const res = []
    for (let i = 1; i <= n; i++) res.push({ label: `${i}`, bytes: await extractPages(src, [i]) })
    return res
  }
  const groups = parseRanges(rangeText, n)
  if (!groups) throw new Error('invalid-range')
  if (mode === 'extract') {
    const flat = [...new Set(groups.flat())]
    return [{ label: flat.length === 1 ? `${flat[0]}` : 'extract', bytes: await extractPages(src, flat) }]
  }
  const res = []
  for (const g of groups) {
    const label = g.length === 1 ? `${g[0]}` : `${g[0]}-${g[g.length - 1]}`
    res.push({ label, bytes: await extractPages(src, g) })
  }
  return res
}

/* ------------------------------------------------------------------ */
/* Atur halaman & putar                                               */
/* ------------------------------------------------------------------ */

export interface PageInstruction {
  src: number // indeks 0-based, -1 = halaman kosong
  rotate: number
}

export async function rebuildPages(bytes: Uint8Array, pages: PageInstruction[]): Promise<Uint8Array> {
  const src = await loadPdf(bytes)
  const out = await PDFDocument.create()
  const firstSize = src.getPageCount() ? src.getPage(0).getSize() : { width: 595.28, height: 841.89 }
  for (const p of pages) {
    let page: PDFPage
    if (p.src < 0) {
      page = out.addPage([firstSize.width, firstSize.height])
    } else {
      ;[page] = await out.copyPages(src, [p.src])
      out.addPage(page)
    }
    const angle = (((page.getRotation().angle + p.rotate) % 360) + 360) % 360
    page.setRotation(degrees(angle))
  }
  return save(out)
}

/* ------------------------------------------------------------------ */
/* Teks: watermark & nomor halaman                                    */
/* ------------------------------------------------------------------ */

export function hexToRgb(hex: string) {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16)
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}

/** Font standar hanya mendukung WinAnsi; ganti karakter lain supaya tidak error. */
export function safeText(font: PDFFont, text: string): string {
  return [...text]
    .map((ch) => {
      try {
        font.encodeText(ch)
        return ch
      } catch {
        return '?'
      }
    })
    .join('')
}

export interface WatermarkOptions {
  text: string
  fontSize: number
  color: string
  opacity: number // 0..1
  rotation: number // derajat, berlawanan jarum jam
  layout: 'center' | 'tile'
}

export async function watermarkPdf(bytes: Uint8Array, o: WatermarkOptions): Promise<Uint8Array> {
  const doc = await loadPdf(bytes)
  const font = await doc.embedFont(StandardFonts.HelveticaBold)
  const text = safeText(font, o.text.trim() || ' ')
  const tw = font.widthOfTextAtSize(text, o.fontSize)
  const th = font.heightAtSize(o.fontSize, { descender: false })
  const color = hexToRgb(o.color)
  const t = (o.rotation * Math.PI) / 180
  for (const page of doc.getPages()) {
    const f = pageFrame(page)
    const draw = (cx: number, cyUp: number) => {
      // titik jangkar supaya teks berputar di sekitar pusatnya
      const ax = cx - ((tw / 2) * Math.cos(t) - (th / 2) * Math.sin(t))
      const ay = cyUp - ((tw / 2) * Math.sin(t) + (th / 2) * Math.cos(t))
      const p = f.toPdf(ax / f.dw, 1 - ay / f.dh)
      page.drawText(text, {
        x: p.x,
        y: p.y,
        size: o.fontSize,
        font,
        color,
        opacity: o.opacity,
        rotate: degrees(o.rotation + f.r),
      })
    }
    if (o.layout === 'center') {
      draw(f.dw / 2, f.dh / 2)
    } else {
      const stepX = Math.max(tw * Math.abs(Math.cos(t)) + o.fontSize * 3, o.fontSize * 6)
      const stepY = Math.max(tw * Math.abs(Math.sin(t)) + o.fontSize * 3, o.fontSize * 4)
      for (let y = stepY / 2; y < f.dh + stepY; y += stepY)
        for (let x = stepX / 2; x < f.dw + stepX; x += stepX) draw(x, y)
    }
  }
  return save(doc)
}

export type NumberPosition = 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right' | 'top-left'
export interface PageNumberOptions {
  position: NumberPosition
  format: 'n' | 'n-of' | 'page-n-of'
  startAt: number
  skipFirst: boolean
  fontSize: number
  /** dipakai untuk format "Halaman n dari N" sesuai bahasa */
  wordTemplate: (n: number, total: number) => string
}

export async function addPageNumbers(bytes: Uint8Array, o: PageNumberOptions): Promise<Uint8Array> {
  const doc = await loadPdf(bytes)
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const pages = doc.getPages()
  const numbered = o.skipFirst ? pages.length - 1 : pages.length
  const total = numbered + o.startAt - 1
  const margin = 28
  pages.forEach((page, i) => {
    if (o.skipFirst && i === 0) return
    const n = o.startAt + (o.skipFirst ? i - 1 : i)
    const label = safeText(
      font,
      o.format === 'n' ? `${n}` : o.format === 'n-of' ? `${n} / ${total}` : o.wordTemplate(n, total),
    )
    const f = pageFrame(page)
    const tw = font.widthOfTextAtSize(label, o.fontSize)
    const [vert, horiz] = o.position.split('-') as ['top' | 'bottom', 'left' | 'center' | 'right']
    const dx = horiz === 'left' ? margin : horiz === 'right' ? f.dw - margin - tw : (f.dw - tw) / 2
    const dyTop = vert === 'top' ? margin + o.fontSize * 0.8 : f.dh - margin
    const p = f.toPdf(dx / f.dw, dyTop / f.dh)
    page.drawText(label, { x: p.x, y: p.y, size: o.fontSize, font, color: rgb(0.15, 0.15, 0.15), rotate: degrees(f.r) })
  })
  return save(doc)
}

/* ------------------------------------------------------------------ */
/* Tempel gambar (tanda tangan, teks yang dirender, gambar)           */
/* ------------------------------------------------------------------ */

export interface StampInput {
  page: number // 0-based
  png: Uint8Array
  x: number
  y: number
  w: number
  h: number
}

export async function stampImages(bytes: Uint8Array, stamps: StampInput[]): Promise<Uint8Array> {
  const doc = await loadPdf(bytes)
  const cache = new Map<Uint8Array, Awaited<ReturnType<PDFDocument['embedPng']>>>()
  for (const s of stamps) {
    const page = doc.getPage(s.page)
    let img = cache.get(s.png)
    if (!img) {
      img = await doc.embedPng(s.png)
      cache.set(s.png, img)
    }
    const f = pageFrame(page)
    const p = f.toPdf(s.x, s.y + s.h) // pojok kiri bawah objek di tampilan
    page.drawImage(img, { x: p.x, y: p.y, width: s.w * f.dw, height: s.h * f.dh, rotate: degrees(f.r) })
  }
  return save(doc)
}

/* ------------------------------------------------------------------ */
/* Keamanan                                                            */
/* ------------------------------------------------------------------ */

export async function protectPdf(bytes: Uint8Array, password: string): Promise<Uint8Array> {
  const doc = await loadPdf(bytes)
  doc.encrypt({
    userPassword: password,
    ownerPassword: password,
    algorithm: 'AES-256',
    permissions: {
      printing: 'highResolution',
      modifying: true,
      copying: true,
      annotating: true,
      fillingForms: true,
      contentAccessibility: true,
      documentAssembly: true,
    },
  })
  return save(doc)
}

export async function unlockPdf(bytes: Uint8Array, password: string): Promise<Uint8Array> {
  if (!(await isEncrypted(bytes))) throw new Error('not-encrypted')
  const doc = await loadPdf(bytes, password)
  return save(doc)
}
