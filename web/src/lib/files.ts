import JSZip from 'jszip'
import type { FileKind, FileItem, OutputFile } from './types'

let counter = 0
export const uid = (p = 'f') => `${p}${Date.now().toString(36)}${(counter++).toString(36)}`

/** Tentukan jenis file dari isi (magic bytes), bukan hanya dari ekstensi. */
export async function detectKind(file: File): Promise<FileKind | null> {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer())
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  const str = String.fromCharCode(...head.slice(0, 1024))
  if (str.includes('%PDF-')) return 'pdf'
  if (head[0] === 0xff && head[1] === 0xd8) return 'image' // JPEG
  if (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) return 'image' // PNG
  if (str.startsWith('RIFF') && str.slice(8, 12) === 'WEBP') return 'image'
  const isZip = head[0] === 0x50 && head[1] === 0x4b
  const isOle = head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0
  if (isZip || isOle) {
    if (['doc', 'docx', 'odt', 'rtf'].includes(ext)) return 'word'
    if (['xls', 'xlsx', 'ods'].includes(ext)) return 'excel'
    if (['ppt', 'pptx', 'odp'].includes(ext)) return 'ppt'
  }
  if (ext === 'rtf' && str.startsWith('{\\rtf')) return 'word'
  return null
}

export const ACCEPT_ATTR: Record<FileKind, string> = {
  pdf: '.pdf,application/pdf',
  image: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp',
  word: '.doc,.docx,.odt,.rtf',
  excel: '.xls,.xlsx,.ods',
  ppt: '.ppt,.pptx,.odp',
}
export const KIND_LABEL: Record<FileKind, string> = {
  pdf: 'PDF', image: 'JPG, PNG, WebP', word: 'DOC, DOCX, ODT', excel: 'XLS, XLSX, ODS', ppt: 'PPT, PPTX, ODP',
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`
}

export const baseName = (name: string) => name.replace(/\.[^.]+$/, '')

export async function readBytes(item: FileItem | File): Promise<Uint8Array> {
  const f = 'file' in item ? item.file : item
  return new Uint8Array(await f.arrayBuffer())
}

export const pdfBlob = (bytes: Uint8Array) => new Blob([bytes as BlobPart], { type: 'application/pdf' })

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export async function zipFiles(files: OutputFile[]): Promise<Blob> {
  const zip = new JSZip()
  const used = new Set<string>()
  for (const f of files) {
    let name = f.name
    let i = 2
    while (used.has(name)) name = f.name.replace(/(\.[^.]+)?$/, (m) => `-${i++}${m}`)
    used.add(name)
    zip.file(name, f.blob)
  }
  return zip.generateAsync({ type: 'blob' })
}
