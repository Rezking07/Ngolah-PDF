/**
 * Tata letak halaman dari gambar: ukuran kertas, orientasi, margin, ukuran dan posisi foto.
 * Fungsi murni (tanpa pdf-lib), dipakai oleh pembuat PDF dan pratinjau di panel pengaturan.
 * Semua ukuran dalam point (1 pt = 1/72 inci).
 */

export type PageSizeOpt = 'A4' | 'F4' | 'Letter' | 'Legal' | 'A5' | 'fit' | 'custom'
export type OrientationOpt = 'auto' | 'portrait' | 'landscape'
export type LengthUnit = 'mm' | 'cm' | 'in'
/** fit = sebesar mungkin di dalam margin; percent = persentase dari ukuran "fit"; custom = lebar × tinggi sendiri */
export type ImageSizeOpt = 'fit' | 'percent' | 'custom'
export type ImagePosition = 'center' | 'top' | 'top-left'

/**
 * Letak foto yang diatur manual (geser & tarik di editor), relatif terhadap halaman:
 * titik tengah (0..1 dari kiri/atas), lebar sebagai pecahan lebar halaman,
 * dan rasio tinggi/lebar foto dalam pt (supaya foto tidak gepeng saat kertas diganti).
 */
export interface ManualPlacement {
  cx: number
  cy: number
  wf: number
  ratio: number
}

export interface ImagePageOptions {
  pageSize: PageSizeOpt
  orientation: OrientationOpt
  /** margin dalam pt */
  margin: number
  /** satuan untuk ukuran kertas dan foto custom */
  unit?: LengthUnit
  /** ukuran kertas custom (dalam `unit`) */
  customW?: number
  customH?: number
  imageSize?: ImageSizeOpt
  /** 5–100, untuk imageSize 'percent' */
  percent?: number
  /** ukuran foto custom (dalam `unit`); tinggi kosong = ikuti rasio foto */
  imageW?: number
  imageH?: number | null
  position?: ImagePosition
  /** letak manual per foto (kunci = id file) */
  layouts?: Record<string, ManualPlacement>
  /** true = banyak foto per lembar (disusun otomatis, lembar ditambah bila perlu) */
  multi?: boolean
  /** jarak antar foto di mode lembar, pt */
  gap?: number
  /** letak manual di mode lembar (kunci = id file) */
  sheetLayouts?: Record<string, SheetManual>
  /** putaran foto searah jarum jam (kunci = id file) */
  rotations?: Record<string, Rotation>
}

/** Putaran foto searah jarum jam, kelipatan 90°. */
export type Rotation = 0 | 90 | 180 | 270

/** Ukuran foto setelah diputar (lebar dan tinggi bertukar pada 90° dan 270°). */
export const rotDims = (w: number, h: number, rot: Rotation = 0): [number, number] => (rot % 180 ? [h, w] : [w, h])

/** Putar 90° ke kanan (dir = 1) atau ke kiri (dir = -1). */
export const turn = (rot: Rotation = 0, dir: 1 | -1): Rotation => (((rot + dir * 90) % 360 + 360) % 360) as Rotation

/** Letak manual di mode lembar: ManualPlacement + nomor lembar (0 = pertama) dalam kelompok fotonya. */
export interface SheetManual extends ManualPlacement {
  page: number
  /** urutan tumpukan: angka lebih besar digambar di atas */
  z?: number
}

export const DEFAULT_IMAGE_OPTS: ImagePageOptions = {
  pageSize: 'A4', orientation: 'auto', margin: 20,
  unit: 'cm', customW: 10, customH: 15, imageSize: 'fit', percent: 50, imageW: 4, imageH: null, position: 'center',
}

/** Ukuran kertas standar (potret), pt. F4/Folio Indonesia = 215 × 330 mm. */
export const PAGE_SIZES: Record<Exclude<PageSizeOpt, 'fit' | 'custom'>, [number, number]> = {
  A4: [595.28, 841.89],
  F4: [609.45, 935.43],
  Letter: [612, 792],
  Legal: [612, 1008],
  A5: [419.53, 595.28],
}

const PT_PER: Record<LengthUnit, number> = { mm: 72 / 25.4, cm: 72 / 2.54, in: 72 }
export const toPt = (v: number, unit: LengthUnit) => v * PT_PER[unit]
export const fromPt = (pt: number, unit: LengthUnit) => pt / PT_PER[unit]

/** Batas wajar ukuran kertas custom: 2 cm sampai 200 cm per sisi (batas PDF ~508 cm). */
export const MIN_PAGE_PT = toPt(2, 'cm')
export const MAX_PAGE_PT = toPt(200, 'cm')

export interface ImageLayout {
  pw: number
  ph: number
  x: number
  y: number
  w: number
  h: number
  /** true bila ukuran foto yang diminta lebih besar dari area cetak dan terpaksa dikecilkan */
  clamped: boolean
}

/** Validasi ukuran kertas custom; kembalikan null bila sah, atau kunci pesan galat. */
export function customPageError(o: ImagePageOptions): string | null {
  if (o.pageSize !== 'custom') return null
  const unit = o.unit ?? 'cm'
  const w = toPt(o.customW ?? 0, unit)
  const h = toPt(o.customH ?? 0, unit)
  if (!(w >= MIN_PAGE_PT && h >= MIN_PAGE_PT && w <= MAX_PAGE_PT && h <= MAX_PAGE_PT)) return 'opt.customPageInvalid'
  if (2 * o.margin >= Math.min(w, h) - 10) return 'opt.marginTooBig'
  return null
}

export function customImageError(o: ImagePageOptions): string | null {
  if ((o.imageSize ?? 'fit') !== 'custom') return null
  const ok = (v: number | null | undefined) => v != null && v > 0 && toPt(v, o.unit ?? 'cm') <= MAX_PAGE_PT
  if (!ok(o.imageW)) return 'opt.imageSizeInvalid'
  if (o.imageH != null && !ok(o.imageH)) return 'opt.imageSizeInvalid'
  return null
}

/**
 * Hitung halaman dan letak foto.
 * @param iw lebar foto (pt, 96 dpi = 0,75 pt/px)
 * @param ih tinggi foto (pt)
 */
export function imageLayout(iw: number, ih: number, o: ImagePageOptions, manual?: ManualPlacement | null): ImageLayout {
  const unit = o.unit ?? 'cm'
  const m = Math.max(0, o.margin)
  const mode = o.imageSize ?? 'fit'
  const landscapeImg = iw > ih

  // Ukuran foto yang diminta (sebelum dibatasi halaman), untuk mode 'custom'
  let wantW = 0
  let wantH = 0
  if (mode === 'custom') {
    wantW = toPt(o.imageW ?? 1, unit)
    wantH = o.imageH != null ? toPt(o.imageH, unit) : (wantW * ih) / iw
  }

  let pw: number
  let ph: number
  if (o.pageSize === 'fit') {
    // halaman mengikuti foto
    let w = iw
    let h = ih
    if (mode === 'percent') {
      const p = (o.percent ?? 100) / 100
      w *= p
      h *= p
    } else if (mode === 'custom') {
      w = wantW
      h = wantH
    }
    pw = w + 2 * m
    ph = h + 2 * m
  } else {
    const [a, b] = o.pageSize === 'custom'
      ? [toPt(o.customW ?? 10, unit), toPt(o.customH ?? 15, unit)]
      : PAGE_SIZES[o.pageSize]
    // ukuran custom diperlakukan sama dengan kertas standar: orientasi menentukan sisi mana yang lebar
    const portrait: [number, number] = [Math.min(a, b), Math.max(a, b)]
    const landscape = o.orientation === 'landscape' || (o.orientation === 'auto' && landscapeImg)
    ;[pw, ph] = landscape ? [portrait[1], portrait[0]] : portrait
  }

  const areaW = Math.max(1, pw - 2 * m)
  const areaH = Math.max(1, ph - 2 * m)
  const fitScale = Math.min(areaW / iw, areaH / ih)
  let w: number
  let h: number
  let clamped = false
  if (mode === 'custom') {
    w = wantW
    h = wantH
    if (w > areaW + 0.01 || h > areaH + 0.01) {
      const s = Math.min(areaW / w, areaH / h)
      w *= s
      h *= s
      clamped = true
    }
  } else {
    // 'fit' di halaman 'fit' tidak memperbesar foto melewati ukuran aslinya
    const s = o.pageSize === 'fit' ? Math.min(fitScale, 1) : fitScale
    const p = mode === 'percent' && o.pageSize !== 'fit' ? (o.percent ?? 100) / 100 : 1
    w = iw * s * p
    h = ih * s * p
    if (o.pageSize === 'fit' && mode === 'percent') {
      w = areaW
      h = areaH
    }
  }

  if (manual) {
    // letak dari editor: ukuran halaman tetap dari pengaturan, foto boleh keluar sebagian dari kertas
    const mw = manual.wf * pw
    const mh = mw * manual.ratio
    const top = manual.cy * ph - mh / 2
    return { pw, ph, x: manual.cx * pw - mw / 2, y: ph - top - mh, w: mw, h: mh, clamped: false }
  }

  const pos = o.position ?? 'center'
  const x = pos === 'top-left' ? m : (pw - w) / 2
  const y = pos === 'center' ? (ph - h) / 2 : ph - m - h // koordinat PDF: y dari bawah
  return { pw, ph, x, y, w, h, clamped }
}

/** Ubah hasil imageLayout menjadi ManualPlacement (titik awal editor). */
export function toPlacement(L: ImageLayout): ManualPlacement {
  const top = L.ph - L.y - L.h
  return { cx: (L.x + L.w / 2) / L.pw, cy: (top + L.h / 2) / L.ph, wf: L.w / L.pw, ratio: L.h / L.w }
}
