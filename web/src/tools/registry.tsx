import type { TFunction } from 'i18next'
import type { ComponentType } from 'react'
import type { IconName } from '../components/Icons'
import { GB, SERVER_URL } from '../config'
import { baseName, pdfBlob, readBytes } from '../lib/files'
import { customImageError, customPageError, DEFAULT_IMAGE_OPTS, type ImagePageOptions, rotDims } from '../lib/pdf/imageLayout'
import type { MergeInput, WatermarkOptions } from '../lib/pdf/ops'
import { postFile } from '../lib/server'
import type { Category, FileItem, FileKind, OutputFile, PageState, Placement, RunResult } from '../lib/types'
import {
  CompressOptionsPanel, ImageOptionsPanel, Mp3OptionsPanel, VideoCompressOptionsPanel, type OptionsProps, PageNumberOptionsPanel, type PageNumberOpts,
  PdfToJpgOptionsPanel, ProtectOptionsPanel, SplitOptionsPanel, type SplitOpts, UnlockOptionsPanel,
  WatermarkOptionsPanel,
} from './options'

export interface RunContext<O> {
  files: FileItem[]
  options: O
  pages: PageState[]
  placements: Placement[]
  t: TFunction
  onProgress: (fraction: number) => void
}

export interface ToolDef<O = unknown> {
  id: string
  category: Category
  icon: IconName
  accepts: FileKind[]
  multiple: boolean
  minFiles: number
  runsOn: 'browser' | 'server'
  /** batas ukuran per file (byte); bawaan mengikuti runsOn */
  maxSize?: number
  workspace: 'files' | 'pages' | 'editor'
  /** halaman dari foto bisa diatur letaknya lewat editor geser & tarik */
  imageLayout?: boolean
  /** untuk workspace 'pages': fitur yang diaktifkan */
  pageFeatures?: { reorder: boolean; delete: boolean; duplicate: boolean; blank: boolean }
  defaults?: O
  Options?: ComponentType<OptionsProps<O>>
  /** kunci i18n catatan yang tampil di panel pengaturan */
  note?: string
  /** kembalikan [kunci i18n, params] bila belum bisa diproses */
  validate?: (o: O, files: FileItem[], pages: PageState[], placements: Placement[]) => [string, Record<string, unknown>?] | null
  run: (ctx: RunContext<O>) => Promise<RunResult>
}

// Library PDF (pdf-lib, pdf.js) dimuat hanya saat alat dijalankan, supaya beranda ringan.
const ops = () => import('../lib/pdf/ops')
const render = () => import('../lib/pdf/render')
const media = () => import('../lib/media/convert')
const HAS_SERVER = SERVER_URL !== ''

/** Ubah galat Mediabunny menjadi kunci i18n yang bisa dibaca pengguna. */
function mediaError(e: unknown): never {
  if (e instanceof Error && e.name === 'MediaUnsupportedError') {
    const key = { 'no-video': 'noVideo', 'no-audio': 'noAudio', 'no-encoder': 'noEncoder', format: 'format' }[(e as Error & { reason: string }).reason]
    throw new Error(`media.${key ?? 'format'}`)
  }
  throw e
}

const validateImageOpts = (o: ImagePageOptions): [string] | null => {
  const e = customPageError(o) ?? customImageError(o)
  return e ? [e] : null
}

const sumSize = (files: FileItem[]) => files.reduce((a, f) => a + f.size, 0)
const one = async (name: string, bytes: Uint8Array, before: number): Promise<RunResult> => {
  const blob = pdfBlob(bytes)
  return { files: [{ name, blob }], sizeBefore: before, sizeAfter: blob.size }
}

/* ---------------- runner server ---------------- */

function serverTool(
  id: string,
  icon: IconName,
  category: Category,
  accepts: FileKind[],
  path: string,
  outExt: string,
  note: string,
): ToolDef<Record<string, never>> {
  return {
    id, icon, category, accepts, multiple: true, minFiles: 1, runsOn: 'server', workspace: 'files', note,
    async run({ files, onProgress }) {
      const out: OutputFile[] = []
      for (let i = 0; i < files.length; i++) {
        const f = files[i]
        const res = await postFile(path, f.file, {}, `${baseName(f.name)}.${outExt}`)
        out.push({ name: `${baseName(f.name)}.${outExt}`, blob: res.blob })
        onProgress((i + 1) / files.length)
      }
      return { files: out }
    },
  }
}

/* ---------------- daftar alat ---------------- */

/** Ukuran foto (px); dari hasil inspeksi, atau dibaca ulang bila belum ada. */
async function imageDims(f: FileItem): Promise<[number, number]> {
  if (f.imgW && f.imgH) return [f.imgW, f.imgH]
  const bmp = await createImageBitmap(f.file)
  const d: [number, number] = [bmp.width, bmp.height]
  bmp.close()
  return d
}

/** Mode banyak foto per lembar: foto berurutan disusun ke lembar, PDF tetap di tempatnya. */
async function sheetInputs(files: FileItem[], options: ImagePageOptions): Promise<MergeInput[]> {
  const { drawOrder, packSheets } = await import('../lib/pdf/sheetLayout')
  const out: MergeInput[] = []
  let i = 0
  while (i < files.length) {
    if (files[i].kind !== 'image') {
      out.push({ kind: 'pdf', blob: files[i].file })
      i++
      continue
    }
    const group: FileItem[] = []
    while (i < files.length && files[i].kind === 'image') group.push(files[i++])
    const sized = await Promise.all(group.map(async (f) => {
      const [w, h] = rotDims(...(await imageDims(f)), options.rotations?.[f.id])
      return { id: f.id, iw: w * 0.75, ih: h * 0.75 }
    }))
    const P = packSheets(sized, options)
    for (let p = 0; p < P.pages; p++) {
      out.push({
        kind: 'sheet', pw: P.pw, ph: P.ph,
        items: drawOrder(group.filter((f) => P.rects[f.id].page === p), P.rects).map((f) => ({ blob: f.file, ...P.rects[f.id], rot: options.rotations?.[f.id] })),
      })
    }
  }
  return out
}

const mergeRun = async ({ files, options, onProgress }: RunContext<ImagePageOptions>): Promise<RunResult> => {
  const { mergeInputs } = await ops()
  const inputs: MergeInput[] = options.multi
    ? await sheetInputs(files, options)
    : files.map((f) => ({ kind: f.kind === 'image' ? 'image' : 'pdf', blob: f.file, layout: options.layouts?.[f.id], rot: options.rotations?.[f.id] }))
  const bytes = await mergeInputs(inputs, options, (d, n) => onProgress(d / n))
  return one('olahpdf-gabungan.pdf', bytes, sumSize(files))
}

export const TOOLS: ToolDef<any>[] = [
  /* ===== Atur ===== */
  {
    id: 'merge-pdf', category: 'organize', icon: 'merge', accepts: ['pdf'], multiple: true, minFiles: 2,
    runsOn: 'browser', workspace: 'files', defaults: DEFAULT_IMAGE_OPTS, run: mergeRun,
  } satisfies ToolDef<ImagePageOptions>,
  {
    id: 'combine', category: 'organize', icon: 'combine', accepts: ['pdf', 'image'], multiple: true, minFiles: 1,
    runsOn: 'browser', workspace: 'files', imageLayout: true, defaults: DEFAULT_IMAGE_OPTS,
    Options: (p) => <ImageOptionsPanel {...p} heading />,
    validate: validateImageOpts,
    run: mergeRun,
  } satisfies ToolDef<ImagePageOptions>,
  {
    id: 'split-pdf', category: 'organize', icon: 'split', accepts: ['pdf'], multiple: false, minFiles: 1,
    runsOn: 'browser', workspace: 'files', defaults: { mode: 'ranges', ranges: '' }, Options: SplitOptionsPanel,
    validate: (o) => (o.mode !== 'every' && !o.ranges.trim() ? ['opt.splitRangesHint'] : null),
    async run({ files, options }) {
      const { splitPdf } = await ops()
      const f = files[0]
      try {
        const parts = await splitPdf(await readBytes(f), options.mode, options.ranges)
        return { files: parts.map((p) => ({ name: `${baseName(f.name)}_${p.label}.pdf`, blob: pdfBlob(p.bytes) })) }
      } catch (e) {
        if (e instanceof Error && e.message === 'invalid-range') throw new Error('opt.rangeInvalid')
        throw e
      }
    },
  } satisfies ToolDef<SplitOpts>,
  {
    id: 'rotate-pdf', category: 'organize', icon: 'rotate', accepts: ['pdf'], multiple: false, minFiles: 1,
    runsOn: 'browser', workspace: 'pages', pageFeatures: { reorder: false, delete: false, duplicate: false, blank: false },
    async run({ files, pages }) {
      const { rebuildPages } = await ops()
      const f = files[0]
      return one(`${baseName(f.name)}_diputar.pdf`, await rebuildPages(await readBytes(f), pages.map((p) => ({ src: p.src, rotate: p.rotate }))), f.size)
    },
  },
  {
    id: 'organize-pdf', category: 'organize', icon: 'organize', accepts: ['pdf'], multiple: false, minFiles: 1,
    runsOn: 'browser', workspace: 'pages', pageFeatures: { reorder: true, delete: true, duplicate: true, blank: true },
    validate: (_o, _f, pages) => (pages.length && pages.every((p) => p.deleted) ? ['opt.pagesKept', { kept: 0, total: pages.length }] : null),
    async run({ files, pages }) {
      const { rebuildPages } = await ops()
      const f = files[0]
      const keep = pages.filter((p) => !p.deleted).map((p) => ({ src: p.src, rotate: p.rotate }))
      return one(`${baseName(f.name)}_disusun.pdf`, await rebuildPages(await readBytes(f), keep), f.size)
    },
  },

  /* ===== Optimasi ===== */
  {
    // Dengan server: Ghostscript (hasil terbaik). Tanpa server: gambar di dalam PDF dikompres di browser.
    id: 'compress-pdf', category: 'optimize', icon: 'compress', accepts: ['pdf'], multiple: true, minFiles: 1,
    runsOn: HAS_SERVER ? 'server' : 'browser', workspace: 'files', defaults: { level: 'medium' }, Options: CompressOptionsPanel,
    note: HAS_SERVER ? undefined : 'opt.compressBrowserNote',
    async run({ files, options, onProgress }) {
      const out: OutputFile[] = []
      let after = 0
      let noSaving = false
      const browser = HAS_SERVER ? null : await import('../lib/pdf/compress')
      for (let i = 0; i < files.length; i++) {
        const f = files[i]
        const name = `${baseName(f.name)}_kecil.pdf`
        let blob: Blob
        if (browser) {
          const { bytes } = await browser.compressPdfImages(await readBytes(f), options.level, browser.canvasEncoder,
            (d, n) => onProgress((i + d / Math.max(n, 1)) / files.length))
          // Hasil tidak lebih kecil: kembalikan file asli.
          if (bytes.length < f.size) blob = pdfBlob(bytes)
          else {
            blob = f.file
            noSaving = true
          }
        } else {
          const res = await postFile('/compress', f.file, { level: options.level }, name)
          noSaving ||= res.headers.get('X-Compressed') === 'false'
          blob = res.blob
        }
        out.push({ name, blob })
        after += blob.size
        onProgress((i + 1) / files.length)
      }
      return { files: out, sizeBefore: sumSize(files), sizeAfter: after, note: noSaving ? 'result.noSaving' : undefined }
    },
  } satisfies ToolDef<{ level: 'low' | 'medium' | 'high' }>,

  /* ===== Konversi ===== */
  {
    // halaman sendiri (pages/ScanPage.tsx); entri ini untuk beranda & pencarian
    id: 'scan-doc', category: 'convert', icon: 'scan', accepts: ['image'], multiple: true, minFiles: 1,
    runsOn: 'browser', workspace: 'files',
    async run() { throw new Error('scan-doc punya halaman sendiri') },
  },
  {
    id: 'jpg-to-pdf', category: 'convert', icon: 'image', accepts: ['image'], multiple: true, minFiles: 1,
    runsOn: 'browser', workspace: 'files', imageLayout: true, defaults: DEFAULT_IMAGE_OPTS, Options: ImageOptionsPanel,
    validate: validateImageOpts,
    async run(ctx) {
      const r = await mergeRun(ctx)
      r.files[0].name = ctx.files.length === 1 ? `${baseName(ctx.files[0].name)}.pdf` : 'olahpdf-gambar.pdf'
      return r
    },
  } satisfies ToolDef<ImagePageOptions>,
  {
    id: 'pdf-to-jpg', category: 'convert', icon: 'imageOut', accepts: ['pdf'], multiple: true, minFiles: 1,
    runsOn: 'browser', workspace: 'files', defaults: { dpi: 150 }, Options: PdfToJpgOptionsPanel,
    async run({ files, options, onProgress }) {
      const { canvasToBlob, closePdf, openPdf, renderPage } = await render()
      const total = files.reduce((a, f) => a + (f.pageCount ?? 1), 0)
      let done = 0
      const out: OutputFile[] = []
      for (const f of files) {
        const doc = await openPdf(await readBytes(f))
        for (let i = 1; i <= doc.numPages; i++) {
          const { canvas } = await renderPage(doc, i, { scale: options.dpi / 72 })
          out.push({ name: `${baseName(f.name)}_hal-${String(i).padStart(2, '0')}.jpg`, blob: await canvasToBlob(canvas, 'image/jpeg', 0.9) })
          canvas.width = canvas.height = 0
          onProgress(++done / total)
        }
        await closePdf(doc)
      }
      return { files: out }
    },
  } satisfies ToolDef<{ dpi: number }>,
  serverTool('word-to-pdf', 'word', 'convert', ['word'], '/convert/office-to-pdf', 'pdf', 'opt.officeNote'),
  serverTool('ppt-to-pdf', 'ppt', 'convert', ['ppt'], '/convert/office-to-pdf', 'pdf', 'opt.officeNote'),
  serverTool('excel-to-pdf', 'excel', 'convert', ['excel'], '/convert/office-to-pdf', 'pdf', 'opt.officeNote'),
  serverTool('pdf-to-word', 'word', 'convert', ['pdf'], '/convert/pdf-to-word', 'docx', 'opt.pdfToOfficeNote'),
  serverTool('pdf-to-excel', 'excel', 'convert', ['pdf'], '/convert/pdf-to-excel', 'xlsx', 'opt.pdfToOfficeNote'),
  serverTool('pdf-to-ppt', 'ppt', 'convert', ['pdf'], '/convert/pdf-to-ppt', 'pptx', 'opt.pdfToOfficeNote'),

  /* ===== Video & Audio ===== */
  {
    id: 'compress-video', category: 'media', icon: 'videoSmall', accepts: ['video'], multiple: true, minFiles: 1,
    runsOn: 'browser', workspace: 'files', maxSize: 2 * GB, defaults: { level: 'medium' },
    Options: VideoCompressOptionsPanel, note: 'opt.videoNote',
    async run({ files, options, onProgress }) {
      const { compressVideo } = await media()
      const out: OutputFile[] = []
      let after = 0
      let noSaving = false
      for (let i = 0; i < files.length; i++) {
        const f = files[i]
        let blob = await compressVideo(f.file, options.level, (p) => onProgress((i + p) / files.length)).catch(mediaError)
        if (blob.size >= f.size) {
          blob = f.file
          noSaving = true
        }
        out.push({ name: `${baseName(f.name)}_kecil.mp4`, blob })
        after += blob.size
      }
      return { files: out, sizeBefore: sumSize(files), sizeAfter: after, note: noSaving ? 'result.noSaving' : undefined }
    },
  } satisfies ToolDef<{ level: 'low' | 'medium' | 'high' }>,
  {
    id: 'video-to-mp3', category: 'media', icon: 'audio', accepts: ['video'], multiple: true, minFiles: 1,
    runsOn: 'browser', workspace: 'files', maxSize: 2 * GB, defaults: { bitrate: 192_000 }, Options: Mp3OptionsPanel,
    async run({ files, options, onProgress }) {
      const { extractMp3 } = await media()
      const out: OutputFile[] = []
      for (let i = 0; i < files.length; i++) {
        const f = files[i]
        const blob = await extractMp3(f.file, options.bitrate, (p) => onProgress((i + p) / files.length)).catch(mediaError)
        out.push({ name: `${baseName(f.name)}.mp3`, blob })
      }
      return { files: out }
    },
  } satisfies ToolDef<{ bitrate: number }>,

  /* ===== Edit ===== */
  {
    id: 'edit-pdf', category: 'edit', icon: 'text', accepts: ['pdf'], multiple: false, minFiles: 1,
    runsOn: 'browser', workspace: 'editor',
    validate: (_o, _f, _p, placements) => (placements.length ? null : ['editor.empty']),
    run: stampRun('_diedit'),
  },
  {
    id: 'watermark-pdf', category: 'edit', icon: 'watermark', accepts: ['pdf'], multiple: true, minFiles: 1,
    runsOn: 'browser', workspace: 'files',
    defaults: { text: '', fontSize: 60, color: '#c81e1e', opacity: 0.25, rotation: 45, layout: 'center' },
    Options: WatermarkOptionsPanel,
    validate: (o) => (o.text.trim() ? null : ['opt.text']),
    async run({ files, options, onProgress }) {
      const { watermarkPdf } = await ops()
      const out: OutputFile[] = []
      for (let i = 0; i < files.length; i++) {
        const f = files[i]
        out.push({ name: `${baseName(f.name)}_watermark.pdf`, blob: pdfBlob(await watermarkPdf(await readBytes(f), options)) })
        onProgress((i + 1) / files.length)
      }
      return { files: out }
    },
  } satisfies ToolDef<WatermarkOptions>,
  {
    id: 'page-numbers', category: 'edit', icon: 'numbers', accepts: ['pdf'], multiple: true, minFiles: 1,
    runsOn: 'browser', workspace: 'files',
    defaults: { position: 'bottom-center', format: 'n', startAt: 1, skipFirst: false }, Options: PageNumberOptionsPanel,
    async run({ files, options, t, onProgress }) {
      const { addPageNumbers } = await ops()
      const out: OutputFile[] = []
      for (let i = 0; i < files.length; i++) {
        const f = files[i]
        const bytes = await addPageNumbers(await readBytes(f), {
          ...options, fontSize: 11, wordTemplate: (n, total) => t('opt.pageWord', { n, total }),
        })
        out.push({ name: `${baseName(f.name)}_bernomor.pdf`, blob: pdfBlob(bytes) })
        onProgress((i + 1) / files.length)
      }
      return { files: out }
    },
  } satisfies ToolDef<PageNumberOpts>,

  /* ===== Keamanan ===== */
  {
    id: 'sign-pdf', category: 'security', icon: 'sign', accepts: ['pdf'], multiple: false, minFiles: 1,
    runsOn: 'browser', workspace: 'editor',
    validate: (_o, _f, _p, placements) => (placements.length ? null : ['editor.empty']),
    run: stampRun('_ditandatangani'),
  },
  {
    id: 'protect-pdf', category: 'security', icon: 'lock', accepts: ['pdf'], multiple: true, minFiles: 1,
    runsOn: 'browser', workspace: 'files', defaults: { password: '', confirm: '' }, Options: ProtectOptionsPanel,
    validate: (o) => (o.password.length < 4 ? ['opt.passwordShort'] : o.password !== o.confirm ? ['opt.passwordMismatch'] : null),
    async run({ files, options, onProgress }) {
      const { protectPdf } = await ops()
      const out: OutputFile[] = []
      for (let i = 0; i < files.length; i++) {
        const f = files[i]
        out.push({ name: `${baseName(f.name)}_terkunci.pdf`, blob: pdfBlob(await protectPdf(await readBytes(f), options.password)) })
        onProgress((i + 1) / files.length)
      }
      return { files: out }
    },
  } satisfies ToolDef<{ password: string; confirm: string }>,
  {
    id: 'unlock-pdf', category: 'security', icon: 'unlock', accepts: ['pdf'], multiple: false, minFiles: 1,
    runsOn: 'browser', workspace: 'files', defaults: { password: '' }, Options: UnlockOptionsPanel,
    async run({ files, options }) {
      const { unlockPdf } = await ops()
      const f = files[0]
      try {
        return await one(`${baseName(f.name)}_terbuka.pdf`, await unlockPdf(await readBytes(f), options.password), f.size)
      } catch (e) {
        if (e instanceof Error && e.message === 'not-encrypted') throw new Error('opt.notEncrypted')
        if (e instanceof Error && e.name === 'WrongPasswordError') throw new Error('opt.wrongPassword')
        if (e instanceof Error && /password/i.test(e.message)) throw new Error('opt.wrongPassword')
        throw e
      }
    },
  } satisfies ToolDef<{ password: string }>,
]

function dataUrlToBytes(url: string): Uint8Array {
  const b64 = url.split(',')[1]
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function stampRun(suffix: string) {
  return async ({ files, placements }: RunContext<unknown>): Promise<RunResult> => {
    const { stampImages } = await ops()
    const f = files[0]
    const cache = new Map<string, Uint8Array>()
    const stamps = placements.map((p) => {
      let png = cache.get(p.src)
      if (!png) {
        png = dataUrlToBytes(p.src)
        cache.set(p.src, png)
      }
      return { page: p.page, png, x: p.x, y: p.y, w: p.w, h: p.h }
    })
    return one(`${baseName(f.name)}${suffix}.pdf`, await stampImages(await readBytes(f), stamps), f.size)
  }
}

export const getTool = (id: string | undefined) => TOOLS.find((t) => t.id === id)

/** Alat server disembunyikan bila build tidak punya VITE_SERVER_URL (mode tanpa server). */
export const SERVER_ENABLED = SERVER_URL !== ''
export const VISIBLE_TOOLS = TOOLS.filter((t) => t.runsOn === 'browser' || SERVER_ENABLED)

const ALL_CATEGORIES: Category[] = ['organize', 'optimize', 'convert', 'media', 'edit', 'security']
export const CATEGORIES = ALL_CATEGORIES.filter((c) => VISIBLE_TOOLS.some((t) => t.category === c))
