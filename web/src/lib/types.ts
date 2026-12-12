export type FileKind = 'pdf' | 'image' | 'word' | 'excel' | 'ppt' | 'video'
export type Category = 'organize' | 'optimize' | 'convert' | 'edit' | 'security' | 'media'

export interface FileItem {
  id: string
  file: File
  name: string
  size: number
  kind: FileKind
  /** diisi setelah dibaca: jumlah halaman PDF */
  pageCount?: number
  encrypted?: boolean
  /** ukuran asli gambar (px, sudah mengikuti orientasi EXIF) */
  imgW?: number
  imgH?: number
  /** durasi video (detik) */
  duration?: number
  broken?: boolean
  /** dataURL thumbnail halaman pertama atau gambar */
  thumb?: string
}

export interface OutputFile {
  name: string
  blob: Blob
}

export interface PageState {
  key: string
  /** indeks halaman di PDF sumber, -1 untuk halaman kosong */
  src: number
  /** rotasi tambahan (derajat, kelipatan 90) */
  rotate: number
  deleted: boolean
}

export interface Placement {
  id: string
  page: number
  kind: 'signature' | 'text' | 'image'
  /** gambar PNG (dataURL) yang akan ditempel */
  src: string
  /** teks asli, untuk diedit ulang */
  text?: string
  color?: string
  /** posisi dan ukuran sebagai pecahan (0..1) dari halaman yang tampil */
  x: number
  y: number
  w: number
  h: number
}

export interface RunResult {
  files: OutputFile[]
  sizeBefore?: number
  sizeAfter?: number
  /** kunci i18n untuk catatan tambahan di halaman hasil */
  note?: string
}
