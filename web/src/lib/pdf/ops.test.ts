import { PDFDocument, StandardFonts, degrees } from '@cantoo/pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { describe, expect, it } from 'vitest'
import {
  addPageNumbers, isEncrypted, jpegOrientation, LockedPdfError, loadPdf, mergeInputs, pageFrame,
  parseRanges, protectPdf, rebuildPages, splitPdf, unlockPdf, watermarkPdf, WrongPasswordError,
} from './ops'

async function makePdf(pages: number, label = 'P', rotate = 0) {
  const d = await PDFDocument.create()
  const f = await d.embedFont(StandardFonts.Helvetica)
  for (let i = 1; i <= pages; i++) {
    const p = d.addPage([400, 600])
    p.drawText(`${label}${i}`, { x: 40, y: 540, size: 20, font: f })
    if (rotate) p.setRotation(degrees(rotate))
  }
  return d.save()
}
async function texts(bytes: Uint8Array, password?: string) {
  const doc = await getDocument({ data: bytes.slice(), password }).promise
  const out: string[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent()
    out.push(tc.items.map((x) => ('str' in x ? x.str : '')).join(' ').trim())
  }
  return out
}
const blob = (b: Uint8Array) => new Blob([b as BlobPart])

describe('parseRanges', () => {
  it('parses lists and ranges', () => {
    expect(parseRanges('1-3, 5 ,8-9', 10)).toEqual([[1, 2, 3], [5], [8, 9]])
    expect(parseRanges('2-end', 4)).toEqual([[2, 3, 4]])
  })
  it('rejects bad input', () => {
    for (const bad of ['', '0', '5-2', '11', 'a', '1--2', '3-11']) expect(parseRanges(bad, 10)).toBeNull()
  })
})

describe('merge', () => {
  it('keeps order across files', async () => {
    const a = await makePdf(2, 'A')
    const b = await makePdf(1, 'B')
    const out = await mergeInputs([{ kind: 'pdf', blob: blob(b) }, { kind: 'pdf', blob: blob(a) }])
    expect(await texts(out)).toEqual(['B1', 'A1', 'A2'])
  })
})

describe('split', () => {
  it('splits by ranges, every page, and extract', async () => {
    const src = await makePdf(5)
    const r = await splitPdf(src, 'ranges', '1-2, 4')
    expect(r.map((x) => x.label)).toEqual(['1-2', '4'])
    expect(await texts(r[0].bytes)).toEqual(['P1', 'P2'])
    expect((await splitPdf(src, 'every', '')).length).toBe(5)
    const e = await splitPdf(src, 'extract', '5, 1')
    expect(await texts(e[0].bytes)).toEqual(['P5', 'P1'])
    await expect(splitPdf(src, 'ranges', '9')).rejects.toThrow('invalid-range')
  })
})

describe('rebuildPages', () => {
  it('reorders, deletes, rotates, inserts blanks', async () => {
    const src = await makePdf(3)
    const out = await rebuildPages(src, [{ src: 2, rotate: 90 }, { src: -1, rotate: 0 }, { src: 0, rotate: 0 }])
    expect(await texts(out)).toEqual(['P3', '', 'P1'])
    const doc = await PDFDocument.load(out)
    expect(doc.getPage(0).getRotation().angle).toBe(90)
  })
})

describe('text stamps', () => {
  it('adds a watermark on every page', async () => {
    const out = await watermarkPdf(await makePdf(2), { text: 'RAHASIA ✓', fontSize: 40, color: '#ff0000', opacity: 0.3, rotation: 45, layout: 'center' })
    const t = await texts(out)
    expect(t[0]).toContain('RAHASIA ?')
    expect(t[1]).toContain('RAHASIA')
  })
  it('numbers pages, skipping the cover', async () => {
    const out = await addPageNumbers(await makePdf(3), {
      position: 'bottom-center', format: 'page-n-of', startAt: 1, skipFirst: true, fontSize: 11,
      wordTemplate: (n, t) => `Halaman ${n} dari ${t}`,
    })
    const t = await texts(out)
    expect(t[0]).toBe('P1')
    expect(t[1]).toContain('Halaman 1 dari 2')
    expect(t[2]).toContain('Halaman 2 dari 2')
  })
})

describe('pageFrame', () => {
  it('maps display corners for each rotation', async () => {
    for (const r of [0, 90, 180, 270]) {
      const doc = await PDFDocument.load(await makePdf(1, 'P', r))
      const f = pageFrame(doc.getPage(0))
      expect([f.dw, f.dh]).toEqual(r % 180 ? [600, 400] : [400, 600])
      // pusat tampilan selalu pusat halaman
      expect(f.toPdf(0.5, 0.5)).toEqual({ x: 200, y: 300 })
    }
    const d0 = await PDFDocument.load(await makePdf(1))
    expect(pageFrame(d0.getPage(0)).toPdf(0, 0)).toEqual({ x: 0, y: 600 })
    const d90 = await PDFDocument.load(await makePdf(1, 'P', 90))
    // halaman diputar 90° searah jarum jam: kiri-atas tampilan = kiri-bawah halaman asli
    expect(pageFrame(d90.getPage(0)).toPdf(0, 0)).toEqual({ x: 0, y: 0 })
  })
})

describe('protect / unlock', () => {
  it('round-trips with the right password', async () => {
    const src = await makePdf(2, 'S')
    const locked = await protectPdf(src, 'rahasia123')
    expect(await isEncrypted(locked)).toBe(true)
    await expect(loadPdf(locked)).rejects.toBeInstanceOf(LockedPdfError)
    expect(await texts(locked, 'rahasia123')).toEqual(['S1', 'S2'])
    await expect(unlockPdf(locked, 'salah')).rejects.toBeInstanceOf(WrongPasswordError)
    const open = await unlockPdf(locked, 'rahasia123')
    expect(await isEncrypted(open)).toBe(false)
    expect(await texts(open)).toEqual(['S1', 'S2'])
  })
  it('refuses to unlock a plain PDF', async () => {
    await expect(unlockPdf(await makePdf(1), '')).rejects.toThrow('not-encrypted')
  })
})

describe('jpegOrientation', () => {
  it('returns 1 for non-jpeg and reads tag 0x0112', () => {
    expect(jpegOrientation(new Uint8Array([0x89, 0x50]))).toBe(1)
    // JPEG minimal dengan APP1 Exif (big-endian), orientasi 6
    const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]
    const app1 = [0xff, 0xe1, 0, exif.length + 2, ...exif]
    expect(jpegOrientation(new Uint8Array([0xff, 0xd8, ...app1, 0xff, 0xda]))).toBe(6)
  })
})
