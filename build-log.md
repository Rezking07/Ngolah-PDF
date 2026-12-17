# Build log

| ID | Tanggal | Status | Yang kurang | Catatan |
| --- | --- | --- | --- | --- |
| S01 Beranda | 2026-12-11 | selesai | – | Pencarian awalnya mencocokkan "word" di dalam "password"; diganti jadi pencocokan di awal kata. |
| S02 Unggah | 2026-12-11 | selesai | Unggah dari Google Drive / Dropbox (skip) | Tipe file dicek dari isi (magic bytes), bukan hanya ekstensi. |
| S03 Workspace | 2026-12-11 | selesai | Tombol aksi belum menempel di bawah layar pada mobile | Urutkan dengan seret, tombol panah, dan keyboard. |
| S04 Memproses | 2026-12-11 | selesai | – | Digabung ke tombol aksi + progress bar; status server tampil di atas. |
| S05 Hasil | 2026-12-11 | selesai | – | "Lanjutkan dengan alat lain" meneruskan file tanpa unduh ulang. |
| S06 Editor halaman | 2026-12-11 | selesai | Seleksi banyak halaman sekaligus | Dipakai Putar PDF dan Atur Halaman. |
| S07 Editor kanvas | 2026-12-11 | sebagian | Teks belum vektor (ditempel sebagai gambar), bentuk dan pena bebas belum ada | Lebih sulit dari perkiraan: pemetaan koordinat halaman yang diputar 90/180/270 butuh unit test sendiri. |
| S08 Tentang & privasi | 2026-12-11 | selesai | – | |
| S09 404 | 2026-12-11 | selesai | – | |
| Server | 2026-12-11 | selesai | HTML/URL ke PDF, OCR, Repair, PDF/A (ditunda) | Dockerfile belum dibuild di sini (tidak ada Docker daemon); paket apt-nya perlu dicek saat Space pertama dibuat. |

## Perubahan hosting (2026-12-11)

Hugging Face tidak lagi menggratiskan Space Docker; yang gratis hanya Static. Server dipindah ke Render (web service gratis, Docker, 512 MB RAM, tidur setelah 15 menit).
- `render.yaml` ditambahkan; Dockerfile membaca `PORT` dari Render.
- Bawaan server: 1 pekerjaan sekaligus, file maks. 25 MB, batas waktu 180 detik (berdasarkan pengukuran memori: LibreOffice ±180 MB per konversi).
- Mode tanpa server: bila build tidak punya `VITE_SERVER_URL`, 7 alat server disembunyikan dari beranda, halaman Tentang, dan saran "lanjutkan".

## Bug yang ditemukan saat test

1. **Navigasi crash di Chromium baru.** `useEffect(() => window.scrollTo(0, 0))` mengembalikan Promise, dan React memanggilnya sebagai fungsi cleanup. Akibatnya aplikasi crash setiap kali pindah halaman. Diperbaiki dengan body `{ }`.
2. **Kanvas tanda tangan kosong.** Kanvas diukur saat dialog masih tertutup (lebar 0). Sekarang ukurannya diatur saat mulai menggambar.
3. **Buka kunci menghasilkan PDF yang masih terkunci.** pdf-lib menyisakan dict `/Encrypt` di xref stream lama. Objek sisa itu sekarang dihapus setelah PDF dibuka dengan kata sandi.
4. **Beranda 1 MB.** `parseRanges` diimpor dari modul yang membawa pdf-lib. Dipindah ke modul sendiri, dan library PDF dimuat lazy. Beranda turun menjadi 149 KB (gzip).

## Hasil test terakhir

- Unit test web: 11/11
- End-to-end alat browser (mode tanpa server): 35/35
- End-to-end alat server (mode dengan server): 8/8
- Test server: 12/12

## 2026-12-11 · Kecilkan PDF di browser, Kecilkan Video, MP4 ke MP3

- **Kecilkan PDF tanpa server** (`web/src/lib/pdf/compress.ts`): image XObject RGB/abu-abu 8-bit (JPEG atau Flate tanpa predictor) di-encode ulang jadi JPEG lewat `OffscreenCanvas`, diperkecil ke sisi terpanjang 2400/1600/1100 px. Gambar hanya diganti bila hasilnya ≥10% lebih kecil; CMYK, Indexed, mask, dan `/Decode` dilewati. Soft mask dipertahankan. Bila server aktif, alat ini tetap memakai Ghostscript.
- **Kategori baru Video & Audio** (`web/src/lib/media/convert.ts`, Mediabunny 1.66, MPL-2.0): Kecilkan Video (MP4, sisi pendek maks. 1080/720/480, bitrate dari piksel/detik) dan MP4 ke MP3 (128/192/320 kbps, encoder MP3 WASM dimuat malas). Batas 2 GB per file. Kode media hanya dimuat saat alat dipakai; beranda tetap ~151 KB gzip.
- Hasil e2e (`npm run e2e:media`, 21/21): PDF 3 halaman berfoto 1,37 MB → 112 KB dengan teks tetap terbaca; video 1080p 6 dtk 9,2 MB → 1,6 MB (720p); video potret ber-metadata rotasi tetap potret; MP3 320 kbps durasi pas; WebM bisa; video bisu memberi pesan jelas. `npm run e2e` 35/35, unit test 14/14.
- Catatan: Chromium di Linux tidak punya encoder AAC di WebCodecs, jadi suara memakai Opus di dalam MP4. Chrome/Edge di Windows/macOS memakai AAC.

## 2026-12-11 · Tampilan baru: berkas kantor, stopmap, dan cap stempel

- Mengganti pola "kit kartu SaaS" (grid kartu bulat seragam, hero di tengah, teal) dengan dunia berkas kantor Indonesia: meja abu dingin, lembar kertas putih bersudut hampir siku (4px), tinta stempel ungu `#4A2D8F` sebagai warna utama, dan warna stopmap untuk tiap kategori.
- Beranda rata kiri; alat dikelompokkan per kategori sebagai map bertab warna, isinya baris alat (bukan kartu terpisah). Satu elemen menonjol: cap stempel SVG bertekstur tinta dengan animasi "ditekan" sekali saat halaman dibuka (mati bila reduced motion).
- Plus Jakarta Sans (variable, OFL) sekarang benar-benar dimuat; sebelumnya hanya disebut di config dan jatuh ke font sistem.
- Halaman alat: breadcrumb dengan warna kategori, judul rata kiri, keterangan privasi satu baris. Halaman hasil berupa lembar rata kiri; persentase hemat juga tampil untuk video.
- Dibuang: label HURUF BESAR, panah "→" di tombol, pill dengan titik tengah, bayangan "lift" saat hover.
- Tes: unit 14/14, e2e 35/35, e2e media 21/21.

## 2026-12-12 · Atur sendiri ukuran kertas dan foto (Gabung PDF & Gambar, Gambar ke PDF)

- `web/src/lib/pdf/imageLayout.ts`: fungsi murni `imageLayout()` menghitung ukuran halaman dan letak foto; dipakai pembuat PDF dan pratinjau di panel. Kertas baru: F4/Folio (21,5 × 33 cm), Legal, A5, dan **Atur sendiri** (lebar × tinggi dalam mm, cm, atau inci). Ukuran foto: pas halaman, persentase (5–100%), atau ukuran tertentu (tinggi kosong = ikuti rasio). Posisi: tengah, atas tengah, kiri atas. Foto yang lebih besar dari area cetak dikecilkan dan diberi tanda.
- Panel pengaturan: pratinjau kecil halaman + kotak foto dengan ukuran sebenarnya, input angka menerima koma ("21,5"), ganti satuan mempertahankan ukuran fisik, validasi (2–200 cm, margin terlalu besar) menonaktifkan tombol dengan pesan jelas.
- Halaman PDF yang digabung tidak diubah; aturan hanya untuk halaman dari foto.
- Tes: unit 23/23; e2e 40/40 (kertas 10 × 15 cm → 283,5 × 425,2 pt; pas foto 3 × 4 cm tepat di kiri atas, diukur dengan PyMuPDF). Sekalian memperbaiki race di skrip e2e saat berpindah antar-alat.

## 2026-12-12 · Editor letak foto: pratinjau, geser & tarik seperti aplikasi desain

- Kartu foto di daftar file sekarang menampilkan halaman PDF jadinya (kertas putih + letak foto), bukan sekadar thumbnail.
- Tombol **Atur letak** membuka editor (`web/src/components/LayoutEditor.tsx`): geser foto untuk memindahkan, tarik kotak di sudut untuk mengubah ukuran (rasio terkunci; Shift = bebas), pegangan sisi, garis bantu yang menempel ke tepi/margin/tengah (Alt = tanpa tempel), tombol panah geser 1 mm (Shift 10 mm), +/− skala 5%. Panel samping: lebar/tinggi/posisi dalam angka, Tengahkan, Pas di dalam margin, Penuhi kertas, Kembali ke pengaturan, Terapkan ke semua foto. Bagian foto di luar kertas tampak samar dan tidak tercetak; sedikitnya 1 cm foto tetap di atas kertas supaya tidak hilang.
- Letak disimpan sebagai pecahan halaman (`ManualPlacement`), jadi tetap benar walau ukuran kertas diganti.
- Tes: unit 24/24; e2e browser 45/45 (tarik sudut mengubah ukuran; foto 8 cm, 2 cm dari kiri, 3 cm dari atas diukur tepat dengan PyMuPDF; editor muat di layar HP); e2e media 21/21.

## 2026-12-12 · Banyak foto per lembar (HVS), lembar ditambah otomatis

- Pilihan baru **Susunan foto** di Gabung PDF & Gambar dan Gambar ke PDF: "1 foto per halaman" atau **"Banyak foto per lembar"**. Foto disusun rapat di satu kertas (A4/F4/dll.) dari kiri atas, dan lembar baru ditambah otomatis sesuai ukuran dan jumlah foto (`web/src/lib/pdf/sheetLayout.ts`, fungsi murni `packSheets`). Ada pilihan jarak antar foto (rapat, 2 mm, 5 mm, 1 cm). Ringkasan di panel: "7 foto → 2 lembar".
- Kartu foto menampilkan lembarnya (foto itu diberi bingkai, nomor lembar di pojok).
- Editor **Atur lembar** (`SheetEditor.tsx`): semua foto di satu lembar bisa diklik, digeser, dan diubah ukurannya; garis bantu menempel ke tepi kertas, margin, dan foto lain. Pindah foto ke lembar sebelumnya/berikutnya/lembar baru (mencari tempat kosong), samakan ukuran semua foto, susun ulang otomatis. Foto yang sedang diubah naik ke paling atas, di editor maupun di PDF. Begitu satu foto diubah, letak foto lain dibekukan supaya tidak ikut berpindah; foto yang ditambahkan kemudian mengisi tempat kosong.
- Hitungan geser/tarik/tempel dipindah ke `components/boxMath.ts` dan dipakai kedua editor.
- Tes: unit 31/31; e2e browser 53/53 (7 foto → 1 lembar, ukuran 9,5 × 13,5 cm → 2 lembar, geser satu foto tidak menggeser yang lain, pindah ke lembar baru → PDF 3 halaman A4 berisi 4 + 2 + 1 foto, foto tepat 5 cm dari kiri dan atas diukur dengan PyMuPDF); e2e media 21/21.

## 2026-12-12 · Putar foto + ukuran asli

- Foto bisa **diputar 90°** (Putar kiri / Putar kanan, atau tombol R; Shift+R ke kiri) di kedua editor. Di PDF, foto diputar lewat matriks halaman (pdf-lib `rotate`), jadi tidak di-encode ulang dan kualitas tetap. Di mode 1 foto per halaman, orientasi "otomatis" ikut berubah; di mode lembar yang belum diatur sendiri, lembar disusun ulang; bila sudah diatur, foto berputar di titik tengahnya.
- **Ukuran asli**: label ukuran (mis. "9 × 13,5 cm") di bawah foto terpilih; panel "Ukuran cetak" dengan **perkiraan ketajaman** (dpi = piksel foto ÷ ukuran cetak dalam inci; ≥250 tajam, 150–249 cukup, <150 kurang tajam + saran); tombol **Ukuran asli** menampilkan kertas seukuran sebenarnya di layar (1 inci = 96 px CSS; perkiraan, tiap layar berbeda) dan bisa digulir.
- Kartu foto dan pratinjau panel ikut menampilkan putaran.
- Tes: unit 35/35; e2e browser 60/60 (foto merah|biru diputar kanan → di PDF merah di atas, halaman tegak; A4 di mode ukuran asli = 793,7 px CSS; foto di lembar berputar di titik tengahnya dan terukur tepat di PDF); e2e media 21/21.


## 2026-12-17 · Scan Dokumen + bisa dipasang sebagai aplikasi (PWA)

- Alat baru **Scan Dokumen** (`pages/ScanPage.tsx`, `lib/scan/`): ambil foto atau pilih dari galeri, banyak halaman sekaligus. Sudut kertas dicari otomatis (ambang Otsu → komponen terang terbesar → titik ekstrem diagonal); bisa digeser sendiri dengan kaca pembesar, tombol panah, "Deteksi otomatis", "Seluruh foto", putar 90°. Perspektif diluruskan dengan homografi + interpolasi bilinear. Filter **Ajaib** (bayangan diratakan dengan membagi perkiraan terang kertas, kertas jadi putih, warna tetap), **Asli**, **Abu-abu**, **Hitam putih**. Halaman bisa diurutkan dan dihapus. PDF: A4, F4, Letter, atau sesuai dokumen; kualitas standar (2000 px, JPEG 0,8) atau tinggi (2800 px, 0,9). Hasil memakai halaman hasil yang sama dengan alat lain.
- **PWA**: `manifest.webmanifest`, ikon (192/512, maskable, apple-touch-icon), `sw.js` (halaman: jaringan dulu lalu cache; aset ber-hash: cache dulu; server konversi tidak disentuh), meta iOS, padding safe-area untuk mode layar penuh. Bisa dipasang lewat Safari → Bagikan → Tambah ke Layar Utama.
- Tes: unit 43/43 (8 baru untuk homografi, urutan sudut, deteksi kertas miring, tanpa kertas → null, pelurusan, filter ajaib dan hitam putih, putar, batas ukuran). Uji browser: foto kertas miring dengan bayangan → 2 halaman A4, sudut terdeteksi, tanpa galat konsol.
