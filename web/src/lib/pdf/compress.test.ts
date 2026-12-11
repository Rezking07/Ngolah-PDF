import { PDFDocument, PDFName, PDFNumber, PDFRawStream, StandardFonts } from '@cantoo/pdf-lib'
import { readFileSync } from 'node:fs'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { describe, expect, it } from 'vitest'
import { compressPdfImages, type ImageEncoder, readImage } from './compress'

const FOTO = new Uint8Array(readFileSync(new URL('../../../e2e/fixtures/foto-besar.jpg', import.meta.url)))
const SMALL_JPEG = new Uint8Array(readFileSync(new URL('../../../e2e/fixtures/foto.jpg', import.meta.url)))

/** PDF berisi teks, satu JPEG besar, dan satu gambar RGB mentah (Flate) bertransparansi. */
async function makePdf() {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const page = doc.addPage([600, 800])
  page.drawText('Teks tetap ada', { x: 40, y: 760, size: 18, font })
  const jpg = await doc.embedJpg(FOTO)
  page.drawImage(jpg, { x: 40, y: 380, width: 520, height: 360 })

  // gambar mentah 200x150 dengan pola acak (sulit dikompres Flate)
  const w = 200, h = 150
  const rgb = new Uint8Array(w * h * 3)
  let seed = 7
  for (let i = 0; i < rgb.length; i++) rgb[i] = (seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 23
  const ctx = doc.context
  const mask = ctx.register(ctx.flateStream(new Uint8Array(w * h).fill(200), {
    Type: 'XObject', Subtype: 'Image', Width: w, Height: h, ColorSpace: 'DeviceGray', BitsPerComponent: 8,
  }))
  const raw = ctx.register(ctx.flateStream(rgb, {
    Type: 'XObject', Subtype: 'Image', Width: w, Height: h, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, SMask: mask,
  }))
  page.node.setXObject(PDFName.of('Raw'), raw)
  page.pushOperators() // tidak perlu digambar untuk tes struktur
  return doc.save()
}

const fakeEncoder = (calls: string[]): ImageEncoder => async (img, maxSide) => {
  calls.push(`${img.type}:${img.width}x${img.height}`)
  const s = Math.min(1, maxSide / Math.max(img.width, img.height))
  return { jpeg: SMALL_JPEG.slice(0, 2000), width: Math.round(img.width * s), height: Math.round(img.height * s) }
}

function images(doc: PDFDocument) {
  const out: PDFRawStream[] = []
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFRawStream && obj.dict.lookup(PDFName.of('Subtype')) === PDFName.of('Image')) out.push(obj)
  }
  return out
}

describe('compressPdfImages', () => {
  it('mengganti JPEG besar dan gambar mentah, tetapi mempertahankan teks dan soft mask', async () => {
    const src = await makePdf()
    const calls: string[] = []
    const { bytes, stats } = await compressPdfImages(src, 'high', fakeEncoder(calls))
    expect(calls.sort()).toEqual(['jpeg:1600x1100', 'pixels:200x150'].sort())
    expect(stats.replaced).toBe(2)
    expect(bytes.length).toBeLessThan(src.length / 3)

    const out = await PDFDocument.load(bytes)
    const imgs = images(out)
    const big = imgs.find((s) => (s.dict.lookup(PDFName.of('Width')) as PDFNumber).asNumber() === 1100)
    expect(big).toBeTruthy()
    expect(big!.dict.lookup(PDFName.of('Filter'))).toBe(PDFName.of('DCTDecode'))
    const raw = imgs.find((s) => s.dict.has(PDFName.of('SMask')))
    expect(raw?.dict.lookup(PDFName.of('Filter'))).toBe(PDFName.of('DCTDecode'))

    const pdf = await getDocument({ data: bytes.slice() }).promise
    const tc = await (await pdf.getPage(1)).getTextContent()
    expect(tc.items.map((x) => ('str' in x ? x.str : '')).join('')).toContain('Teks tetap ada')
  })

  it('tidak mengganti gambar bila hasil encode tidak lebih kecil', async () => {
    const src = await makePdf()
    const bloated: ImageEncoder = async (img) => ({ jpeg: new Uint8Array(5_000_000), width: img.width, height: img.height })
    const { stats } = await compressPdfImages(src, 'high', bloated)
    expect(stats.replaced).toBe(0)
  })

  it('melewati gambar yang tidak didukung (CMYK) dan PDF tanpa gambar', async () => {
    const doc = await PDFDocument.create()
    doc.addPage()
    const cmyk = doc.context.flateStream(new Uint8Array(100 * 100 * 4), {
      Type: 'XObject', Subtype: 'Image', Width: 100, Height: 100, ColorSpace: 'DeviceCMYK', BitsPerComponent: 8,
    })
    expect(readImage(cmyk)).toBeNull()
    const calls: string[] = []
    const { stats } = await compressPdfImages(await doc.save(), 'medium', fakeEncoder(calls))
    expect(stats).toEqual({ images: 0, replaced: 0 })
    expect(calls).toEqual([])
  })
})
