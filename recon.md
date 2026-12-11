# Recon map: iLovePDF (web)

Cakupan: tool PDF tanpa akun. Kategori Organize, Optimize, Konversi (gambar dan Office), Edit, dan Keamanan. Ditambah fitur gabung PDF dengan gambar.
Untuk: proyek belajar dan portofolio. Gratis, tanpa login, dua bahasa (ID/EN).
Hosting: frontend di GitHub Pages, server konversi gratis (container Docker di Render, tier gratis).
Tanggal: 2026-12-11

> Catatan aturan: dokumen ini hanya meniru **fungsi dan pola UX**. Kita tidak memakai nama, logo, warna merek, teks, kode, atau API privat iLovePDF.
> Kita juga tidak membaca bundle JS mereka.

## Sumber

| # | sumber | URL | catatan |
| --- | --- | --- | --- |
| 1 | screenshot beranda dari user | `screens/S01-home-original.png` | grid tool, chip kategori, nav atas |
| 2 | situs marketing / beranda | https://www.ilovepdf.com/ | daftar lengkap tool dan kategorinya |
| 3 | pusat bantuan | https://www.ilovepdf.com/help | belum dibuka; buka manual untuk detail opsi tiap tool |
| 4 | halaman harga | https://www.ilovepdf.com/pricing | belum dibuka; menunjukkan batas tier gratis (ukuran/jumlah file) |
| 5 | dokumentasi API publik | https://developer.ilovepdf.com/docs | belum dibuka; daftar opsi resmi tiap tool (mis. level compress) |
| 6 | video walkthrough publik | YouTube: "ilovepdf merge tutorial" | alur klik demi klik |

Sumber 3 sampai 6 sebaiknya dibuka manual di browser Anda sendiri untuk memastikan detail opsi.
Isi dokumen ini berasal dari screenshot dan pengetahuan umum tentang produknya.

## Core loop

Pilih tool, unggah file, atur opsi, proses, unduh hasilnya. Semua dalam 3 sampai 4 klik, tanpa daftar akun.

## Screens

| ID | screen | route / cara ke sana | tujuan | komponen utama | states |
| --- | --- | --- | --- | --- | --- |
| S01 | Beranda | `/` | menampilkan semua tool | Navbar, judul hero, ChipFilter, ToolCard grid, Footer | default, filter aktif, hasil cari kosong, mobile |
| S02 | Unggah tool | `/#/merge-pdf` (dst.) | memilih file | judul + deskripsi tool, Dropzone, tombol "Pilih file", badge privasi | kosong, drag-over, tipe file salah, file terlalu besar |
| S03 | Workspace / opsi | sama, setelah file dipilih | urutkan file dan atur opsi | FileThumb list (sortable), tombol +, panel opsi (sidebar desktop / sheet mobile), tombol aksi utama | 1 file, banyak file, PDF terkunci, PDF rusak, mobile |
| S04 | Memproses | sama | progress | ProgressBar, teks status, info "server sedang bangun" | lokal (cepat), server bangun (30–90 dtk), gagal + coba lagi |
| S05 | Hasil | sama | unduh | tombol Unduh besar, ukuran file sebelum/sesudah, "Lanjut ke tool lain", Mulai lagi | sukses 1 file, sukses ZIP, sebagian gagal |
| S06 | Editor halaman | Organize / Split / Rotate / Remove pages | atur per halaman | PageGrid (thumbnail), toolbar halaman (putar, hapus, duplikat, sisip kosong), pilih rentang | banyak halaman (lazy render), seleksi ganda |
| S07 | Editor kanvas | Edit / Sign / Watermark (pratinjau) | taruh objek di halaman | PageViewer, toolbar (teks, gambar, bentuk, pena), panel properti, SignatureModal | kosong, objek terpilih, zoom, mobile (sentuh) |
| S08 | Tentang & privasi | `/#/tentang` | menjelaskan mana yang diproses lokal vs server | teks, tabel tool | — |
| S09 | 404 | route tak dikenal | kembali ke beranda | ilustrasi, tombol | — |

## Flows

```
F01 Gabung PDF + gambar jadi satu PDF   (permintaan khusus user)
    S01 -> S02 -> S03 (urutkan, atur ukuran kertas untuk gambar) -> S04 -> S05
    happy path clicks: 4 (kartu tool, pilih file, Gabung, Unduh)
    edge: gambar portrait + landscape campur; HEIC dari iPhone (tolak + pesan); PDF terkunci;
          100+ halaman (thumbnail lazy); file 0 byte
F02 Merge PDF
    S01 -> S02 -> S03 -> S04 -> S05          clicks: 4
    edge: hanya 1 file (tombol nonaktif + petunjuk), PDF dengan form/bookmark
F03 Split PDF
    S01 -> S02 -> S06 (pilih rentang atau "tiap halaman") -> S04 -> S05 (ZIP)   clicks: 5
    edge: rentang tidak valid ("5-2", "99"), 1 halaman
F04 Compress PDF  [server]
    S01 -> S02 -> S03 (pilih level) -> S04 (server) -> S05 (ukuran sebelum/sesudah)   clicks: 4
    edge: server tidur; hasil lebih besar dari asli (kembalikan asli + pesan); >50 MB
F05 Word / Excel / PPT ke PDF  [server]
    S01 -> S02 -> S04 -> S05                 clicks: 3
    edge: .doc lama, font tidak ada (fallback), file berpassword
F06 PDF ke Word / Excel / PPT  [server]
    S01 -> S02 -> S04 -> S05                 clicks: 3
    edge: PDF hasil scan (tanpa teks; sarankan OCR), tidak ada tabel (Excel kosong + pesan)
F07 PDF ke JPG / JPG ke PDF
    S01 -> S02 -> S03 (kualitas / ukuran kertas, margin, orientasi) -> S04 -> S05   clicks: 4
F08 Organize / Rotate / Hapus halaman
    S01 -> S02 -> S06 -> S04 -> S05          clicks: 4 + aksi per halaman
F09 Edit PDF / Tanda tangan
    S01 -> S02 -> S07 (taruh teks / tanda tangan) -> S04 -> S05   clicks: ~6
    edge: halaman diputar; layar sentuh; tanda tangan PNG transparan
F10 Watermark / Nomor halaman
    S01 -> S02 -> S03 (opsi + pratinjau) -> S04 -> S05   clicks: 4
F11 Protect / Unlock
    S01 -> S02 -> S03 (isi kata sandi) -> S04 -> S05     clicks: 4
    edge: kata sandi salah (pesan jelas), kata sandi konfirmasi tidak cocok
F12 Lanjutkan ke tool lain
    S05 -> pilih tool -> S03 (file hasil sudah termuat)   clicks: 2
```

Angka yang harus dikalahkan: **4 klik** dari beranda sampai unduh untuk tool sederhana.

## Components

| component | variants | states | dipakai di |
| --- | --- | --- | --- |
| Button | primary, secondary, ghost, danger, besar (CTA) | default, hover, focus, disabled, loading | semua |
| Navbar | desktop, mobile (menu burger) | — | semua |
| LanguageSwitch | ID / EN | — | Navbar |
| ChipFilter | aktif, tidak aktif | hover, focus | S01 |
| ToolCard | normal, badge "server", badge "baru" | hover, focus | S01, S05 (chain) |
| SearchInput | — | kosong, terisi, tidak ada hasil | S01 |
| Dropzone | penuh layar, ringkas | idle, drag-over, error | S02, S03 |
| FileThumb | PDF, gambar, Office | loading thumbnail, terkunci, rusak, terpilih, sedang diseret | S03 |
| PageThumb | normal, diputar, dihapus (pudar), terpilih | hover menampilkan aksi | S06 |
| OptionsPanel | sidebar (desktop), bottom sheet (mobile) | — | S03, S06, S07 |
| RadioCards | level compress, mode split | terpilih | S03, S06 |
| RangeInput | teks rentang halaman | valid, tidak valid | S06 |
| ProgressBar | tak tentu, persen | berjalan, gagal | S04 |
| ServerWakeNotice | — | membangunkan, siap, gagal | S04 |
| PrivacyBadge | lokal, server | — | S02, S05 |
| Modal | SignatureModal, PasswordModal, konfirmasi | open, closed | S03, S07 |
| Toast | info, sukses, error | — | semua |
| CanvasToolbar | teks, gambar, bentuk, pena, hapus | aktif | S07 |
| ResultCard | 1 file, ZIP | — | S05 |

## Inferred data model

Tidak ada database (tanpa akun). Semua state ada di memori browser. Pengaturan disimpan di `localStorage`.

```
Tool        id (slug), category, nameKey, descKey, icon, accepts (mime[]),
            runsOn (browser | server), multiFile (bool), optionsSchema
            evidence: S01 grid + chip kategori
            confidence: high (config statis di repo)

FileItem    id, file (Blob), name, size, type (pdf | image | office),
            pageCount, thumbnails (lazy), encrypted (bool), order
            evidence: S03 daftar file yang bisa diurutkan
            confidence: high

PageRef     fileId, index, rotation (0|90|180|270), deleted (bool), isBlank (bool)
            evidence: S06 editor halaman Organize
            confidence: high

Annotation  pageRef, type (text | image | shape | ink | signature),
            x, y, w, h, rotation, style (json)
            evidence: S07 Edit PDF / Sign
            confidence: medium

Job         id, toolId, inputs (FileItem[]), options (json),
            status (idle | waking | processing | done | error), progress,
            result (Blob[]), sizeBefore, sizeAfter, error
            evidence: S04, S05
            confidence: high

Settings    language (id | en), theme (light | dark)   -> localStorage
```

Relasi: Job 1-n FileItem, FileItem 1-n PageRef, PageRef 1-n Annotation.

Kontrak server (bukan meniru API iLovePDF; desain kita sendiri):

```
GET  /health                         -> 200 {"ok":true}   (juga untuk membangunkan server)
POST /convert/{from}-to-{to}         multipart: file, options(json) -> file hasil
     from-to: word-pdf, excel-pdf, ppt-pdf, html-pdf, pdf-word, pdf-excel, pdf-ppt, pdf-pdfa
POST /compress                       multipart: file, level (low|medium|high) -> pdf
POST /ocr                            multipart: file, lang (ind+eng) -> pdf        (could)
```

## Feature matrix

Lihat `features.csv`. Must: 31, should: 7, could: 11, skip: 7.

## Out of scope (tidak bisa atau tidak boleh ditiru)

- Nama, logo hati, warna merah merek, ikon, dan teks marketing iLovePDF. Itu milik mereka.
- Akun, Premium, pembayaran, Workflows tersimpan (keputusan user: tanpa akun dan tanpa monetisasi).
- Minta tanda tangan dari orang lain dan tanda tangan digital bersertifikat. Butuh email, penyimpanan, dan sertifikat.
- Integrasi Google Drive / Dropbox, aplikasi desktop dan mobile.
- PDF Intelligence (AI), karena butuh API berbayar. Bisa jadi v2.
- Membobol PDF tanpa kata sandi. Unlock hanya untuk pemilik yang tahu kata sandinya.
- Kualitas konversi Office yang identik. Dengan alat open source (LibreOffice, pdf2docx), hasilnya bagus tetapi tidak sempurna.

## Size

Screens 9, flows 12, entities 6 (tanpa DB), sekitar 26 tool.

Bagian tersulit:
1. Konversi PDF ke Office (layout dan tabel), serta hosting server gratis yang bisa tidur.
2. Editor kanvas (Edit / Sign) yang akurat koordinatnya, termasuk halaman diputar, zoom, dan sentuh.
3. Performa di browser untuk PDF besar: render thumbnail secara lazy, Web Worker, dan memori.

Size: **M** (beberapa minggu kerja paruh waktu, dikerjakan bertahap per milestone).
