import { decodePDFRawStream, PDFArray, PDFDict, PDFName, PDFNumber, PDFRawStream, type PDFRef } from '@cantoo/pdf-lib'
import { loadPdf } from './ops'

/**
 * Kompres PDF di browser: gambar di dalam PDF di-encode ulang sebagai JPEG yang lebih kecil
 * (dan diperkecil resolusinya). Teks, vektor, dan font tidak disentuh, jadi teks tetap bisa dipilih.
 * Sebuah gambar hanya diganti bila hasilnya memang lebih kecil.
 */

export type CompressLevel = 'low' | 'medium' | 'high'

export const LEVELS: Record<CompressLevel, { maxSide: number; quality: number }> = {
  low: { maxSide: 2400, quality: 0.8 },
  medium: { maxSide: 1600, quality: 0.65 },
  high: { maxSide: 1100, quality: 0.45 },
}

/** Gambar mentah yang perlu di-encode ulang. */
export type SourceImage =
  | { type: 'jpeg'; bytes: Uint8Array; width: number; height: number }
  | { type: 'pixels'; rgba: Uint8ClampedArray; width: number; height: number }

export interface EncodedImage {
  jpeg: Uint8Array
  width: number
  height: number
}

/** Pengubah gambar → JPEG. Di browser memakai canvas; di tes bisa diganti. */
export type ImageEncoder = (img: SourceImage, maxSide: number, quality: number) => Promise<EncodedImage | null>

export interface CompressStats {
  images: number
  replaced: number
}

// Gambar yang lebih kecil dari ini tidak sepadan untuk diproses.
const MIN_STREAM_BYTES = 12 * 1024

const nameOf = (v: unknown) => (v instanceof PDFName ? v.decodeText() : undefined)
const numOf = (v: unknown) => (v instanceof PDFNumber ? v.asNumber() : undefined)

/** Jumlah komponen warna yang bisa kita tangani (1 = abu-abu, 3 = RGB), selain itu null. */
function colorComponents(dict: PDFDict): 1 | 3 | null {
  let cs = dict.lookup(PDFName.of('ColorSpace'))
  const n = nameOf(cs)
  if (n === 'DeviceRGB' || n === 'CalRGB') return 3
  if (n === 'DeviceGray' || n === 'CalGray') return 1
  if (cs instanceof PDFArray) {
    const kind = nameOf(cs.lookup(0))
    if (kind === 'ICCBased') {
      cs = cs.lookup(1)
      const comps = cs instanceof PDFRawStream ? numOf(cs.dict.lookup(PDFName.of('N'))) : undefined
      if (comps === 3) return 3
      if (comps === 1) return 1
    }
    if (kind === 'CalRGB') return 3
    if (kind === 'CalGray') return 1
  }
  return null // CMYK, Indexed, Lab, Separation, ... dibiarkan apa adanya
}

/** Baca satu image XObject menjadi SourceImage, atau null bila jenisnya tidak didukung. */
export function readImage(stream: PDFRawStream): SourceImage | null {
  const d = stream.dict
  if (nameOf(d.lookup(PDFName.of('Subtype'))) !== 'Image') return null
  if (d.has(PDFName.of('ImageMask')) || d.has(PDFName.of('Mask')) || d.has(PDFName.of('Decode'))) return null
  if (numOf(d.lookup(PDFName.of('BitsPerComponent'))) !== 8) return null
  if (stream.contents.length < MIN_STREAM_BYTES) return null
  const width = numOf(d.lookup(PDFName.of('Width')))
  const height = numOf(d.lookup(PDFName.of('Height')))
  if (!width || !height) return null
  const comps = colorComponents(d)
  if (!comps) return null

  let filter = d.lookup(PDFName.of('Filter'))
  if (filter instanceof PDFArray) {
    if (filter.size() !== 1) return null
    filter = filter.lookup(0)
  }
  const f = nameOf(filter)
  if (f === 'DCTDecode') return { type: 'jpeg', bytes: stream.contents, width, height }
  if (f !== 'FlateDecode' || d.has(PDFName.of('DecodeParms'))) return null

  let raw: Uint8Array
  try {
    raw = decodePDFRawStream(stream).decode()
  } catch {
    return null
  }
  if (raw.length < width * height * comps) return null
  const rgba = new Uint8ClampedArray(width * height * 4)
  for (let i = 0, j = 0; i < width * height; i++, j += comps) {
    const o = i * 4
    if (comps === 3) {
      rgba[o] = raw[j]
      rgba[o + 1] = raw[j + 1]
      rgba[o + 2] = raw[j + 2]
    } else {
      rgba[o] = rgba[o + 1] = rgba[o + 2] = raw[j]
    }
    rgba[o + 3] = 255
  }
  return { type: 'pixels', rgba, width, height }
}

export async function compressPdfImages(
  bytes: Uint8Array,
  level: CompressLevel,
  encode: ImageEncoder,
  onProgress?: (done: number, total: number) => void,
): Promise<{ bytes: Uint8Array; stats: CompressStats }> {
  const doc = await loadPdf(bytes)
  const ctx = doc.context
  const { maxSide, quality } = LEVELS[level]

  const targets: [PDFRef, PDFRawStream][] = []
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (obj instanceof PDFRawStream && nameOf(obj.dict.lookup(PDFName.of('Subtype'))) === 'Image') targets.push([ref, obj])
  }

  let replaced = 0
  for (let i = 0; i < targets.length; i++) {
    const [ref, stream] = targets[i]
    const src = readImage(stream)
    const out = src ? await encode(src, maxSide, quality).catch(() => null) : null
    if (out && out.jpeg.length < stream.contents.length * 0.9) {
      const d = stream.dict
      const entries: Record<string, unknown> = {
        Type: 'XObject', Subtype: 'Image', Width: out.width, Height: out.height,
        ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode',
      }
      // Soft mask (transparansi) tetap dipakai; ukurannya boleh berbeda dari gambar.
      const smask = d.get(PDFName.of('SMask'))
      if (smask) entries.SMask = smask
      const interp = d.get(PDFName.of('Interpolate'))
      if (interp) entries.Interpolate = interp
      ctx.assign(ref, ctx.stream(out.jpeg, entries as never))
      replaced++
    }
    onProgress?.(i + 1, targets.length)
  }

  const saved = await doc.save({ useObjectStreams: true })
  return { bytes: saved, stats: { images: targets.length, replaced } }
}

/** Encoder memakai canvas browser. */
export const canvasEncoder: ImageEncoder = async (img, maxSide, quality) => {
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
  const w = Math.max(1, Math.round(img.width * scale))
  const h = Math.max(1, Math.round(img.height * scale))
  let bitmap: ImageBitmap
  if (img.type === 'jpeg') {
    const blob = new Blob([img.bytes as BlobPart], { type: 'image/jpeg' })
    // PDF mengabaikan orientasi EXIF, jadi jangan diputar. Browser lama belum mengenal 'none'.
    bitmap = await createImageBitmap(blob, { imageOrientation: 'none' } as ImageBitmapOptions).catch(() => createImageBitmap(blob))
  } else {
    bitmap = await createImageBitmap(new ImageData(img.rgba as Uint8ClampedArray<ArrayBuffer>, img.width, img.height))
  }
  try {
    const canvas = new OffscreenCanvas(w, h)
    const g = canvas.getContext('2d')
    if (!g) return null
    g.fillStyle = '#fff'
    g.fillRect(0, 0, w, h)
    g.imageSmoothingQuality = 'high'
    g.drawImage(bitmap, 0, 0, w, h)
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality })
    return { jpeg: new Uint8Array(await blob.arrayBuffer()), width: w, height: h }
  } finally {
    bitmap.close()
  }
}
