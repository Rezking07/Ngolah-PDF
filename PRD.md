# PRD: Aplikasi Web Tool PDF (terinspirasi iLovePDF)

| | |
| --- | --- |
| Status | Draf v1 |
| Tanggal | 11 Desember 2026 |
| Jenis proyek | Belajar dan portofolio (tanpa monetisasi) |
| Platform | Web (responsif, desktop dan mobile) |
| Hosting | Frontend di GitHub Pages, server konversi di Render (web service gratis) |
| Bahasa UI | Indonesia dan Inggris |
| Akun | Tidak ada, langsung pakai |
| Dokumen pendukung | `recon.md` (layar, alur, komponen, data), `features.csv` (56 fitur) |

---

## 1. Ringkasan

Aplikasi web gratis berisi kumpulan tool PDF: gabung, pisah, kompres, konversi, edit, tanda tangan, dan kunci PDF.
Pengguna memilih tool, mengunggah file, lalu mengunduh hasilnya dalam paling banyak 4 klik, tanpa daftar akun.

Ada dua pembeda dari iLovePDF:

1. **Privasi lebih jelas.** Sebagian besar tool berjalan langsung di browser, jadi file tidak pernah keluar dari perangkat.
   Setiap tool diberi label "Diproses di perangkat Anda" atau "Diproses di server". File yang dikirim ke server langsung dihapus setelah selesai.
2. **Gabung PDF dan gambar sekaligus.** Satu tool menggabungkan campuran PDF dan JPG/PNG menjadi satu PDF.
   Di iLovePDF, pengguna harus memakai "JPG to PDF" dulu, lalu "Merge".

## 2. Nama dan identitas

Nama, logo hati, warna merah, ikon, dan teks iLovePDF adalah merek mereka. Semuanya **tidak boleh dipakai**.
Kita hanya meniru fungsi dan pola UX umum (grid kartu tool, alur unggah, proses, unduh).

Usulan nama (ketersediaan domain dan merek belum dicek):

| Nama | Alasan |
| --- | --- |
| **OlahPDF** | Lugas dan langsung terbaca orang Indonesia ("olah" = memproses) |
| **Lembar** | Singkat, mudah diingat, netral, dan enak di dua bahasa |
| **RapiPDF** | Menonjolkan hasil: dokumen jadi rapi |
| **KertasKu** | Ramah dan personal |

Langkah berikutnya: jalankan `/replica-brand` untuk cek domain, palet warna, dan logo sendiri.
Untuk alamat gratis, cukup `namauser.github.io/olahpdf`.

## 3. Tujuan dan bukan tujuan

**Tujuan**
- Menyediakan 20+ tool PDF yang benar-benar berfungsi, gratis, tanpa akun.
- Waktu dari beranda sampai unduh paling banyak 4 klik untuk tool sederhana.
- Biaya hosting Rp0.
- Menjadi portofolio yang menunjukkan kemampuan: pemrosesan file di browser (WASM, Web Worker), integrasi backend, i18n, aksesibilitas, CI/CD.

**Bukan tujuan (v1)**
- Akun, riwayat, paket Premium, pembayaran.
- Fitur AI (ringkas, terjemah, chat dengan PDF).
- Minta tanda tangan orang lain, tanda tangan digital bersertifikat.
- Integrasi Google Drive / Dropbox, aplikasi desktop dan mobile.
- Hasil konversi Office yang identik 100% dengan aslinya.

## 4. Pengguna

| Persona | Kebutuhan | Tool favorit |
| --- | --- | --- |
| Mahasiswa | Gabung scan tugas (foto HP + PDF), kecilkan file supaya muat di batas upload kampus | Gabung PDF + gambar, Compress |
| Pekerja kantor / pelamar kerja | Ubah Word ke PDF, tanda tangan surat, kunci dokumen | Word ke PDF, Sign, Protect |
| Perekrut portofolio (penilai) | Melihat kualitas kode, UX, dan arsitektur | Semua; membaca README dan halaman "Tentang" |

## 5. Arsitektur

```
 Browser (GitHub Pages, statis)                       Server gratis (Render, Docker)
 ┌──────────────────────────────────────┐             ┌────────────────────────────────────────┐
 │ React + TypeScript + Vite             │  HTTPS      │ FastAPI (Python)                        │
 │ Tool lokal (Web Worker):              │────────────▶│  LibreOffice headless  (Office → PDF)   │
 │  pdf-lib   merge/split/rotate/edit    │  multipart  │  pdf2docx              (PDF → Word)     │
 │  pdf.js    thumbnail, PDF → JPG       │◀────────────│  pdfplumber+openpyxl   (PDF → Excel)    │
 │  qpdf-wasm protect / unlock           │  file hasil │  python-pptx           (PDF → PPT)      │
 │  JSZip     unduh banyak file          │             │  Ghostscript           (Compress, PDF/A)│
 └──────────────────────────────────────┘             │  Chromium headless     (HTML → PDF)     │
                                                       │  File di /tmp, dihapus setelah respons  │
                                                       └────────────────────────────────────────┘
```

**Aturan pembagian:** kalau bisa dikerjakan di browser dengan hasil setara, kerjakan di browser.
Server hanya untuk hal yang butuh LibreOffice, Ghostscript, atau Python.

### Stack

| Lapisan | Pilihan | Alasan |
| --- | --- | --- |
| Frontend | Vite + React + TypeScript | Build statis untuk GitHub Pages, ekosistem besar |
| Styling | Tailwind CSS | Cepat, konsisten, mudah dibuat responsif |
| Routing | Hash router (`/#/merge-pdf`) | GitHub Pages tidak mendukung SPA routing tanpa trik 404 |
| i18n | i18next + react-i18next | Dukungan ID/EN, deteksi bahasa browser |
| Drag & drop | dnd-kit | Mengurutkan file dan halaman, mendukung keyboard |
| PDF di browser | pdf-lib, pdfjs-dist, qpdf-wasm, JSZip | Semuanya open source |
| Editor kanvas | Konva atau Fabric.js di atas render pdf.js | Untuk Edit PDF, Sign, Watermark |
| Backend | FastAPI di Docker | Ringan, dokumentasi API otomatis |
| CI/CD | GitHub Actions | Build dan deploy ke Pages otomatis; Render membangun `server/` langsung dari repo (`render.yaml`) |
| Tes | Vitest (unit), Playwright (E2E) | Tes alur unggah sampai unduh dengan PDF contoh |

### Hosting gratis: hal yang perlu diketahui

- **GitHub Pages:** hanya file statis. Repo harus publik (untuk akun gratis), dan itu cocok untuk portofolio.
- **Render (Docker, web service gratis):** RAM sekitar 512 MB, cukup untuk satu konversi LibreOffice sekaligus (diukur ±180 MB). Server **tidur setelah 15 menit tanpa akses**.
  Permintaan pertama setelah tidur bisa memakan 30 sampai 90 detik.
  Solusinya di UI: frontend memanggil `GET /health` begitu pengguna membuka tool server, lalu menampilkan "Menyiapkan server…" dengan progress.
  Batas spesifikasi dan aturan tidur bisa berubah, jadi cek halaman harga Render saat deploy. (Catatan Des 2026: Hugging Face tidak lagi menggratiskan Space Docker, jadi server dipindah ke Render.)
- **Alternatif bila Render berubah:** mode tanpa server (13 alat browser tetap jalan), atau host Docker lain yang punya tier gratis.
- **Lisensi:** Ghostscript dan PyMuPDF (dipakai pdf2docx) berlisensi AGPL. Untuk repo publik itu aman,
  asalkan seluruh kode server ikut dipublikasikan. Cantumkan lisensinya di README.

## 6. Kebutuhan fungsional

Prioritas: **M** = wajib di v1, **S** = sebaiknya ada, **C** = kalau sempat. Lokasi: 🖥️ = browser, ☁️ = server.

### 6.1 Global

| ID | Kebutuhan | Prio |
| --- | --- | --- |
| G1 | Beranda menampilkan grid kartu tool (ikon, nama, deskripsi 1–2 baris) dengan chip filter: Semua, Organize, Optimize, Konversi, Edit, Keamanan | M |
| G2 | Kolom pencarian tool di beranda (cari berdasarkan nama dan kata kunci ID/EN, mis. "gabung" menemukan Merge) | S |
| G3 | Ganti bahasa ID/EN di navbar; default mengikuti bahasa browser; disimpan di localStorage | M |
| G4 | Setiap tool punya URL sendiri (`/#/compress-pdf`) supaya bisa dibagikan dan di-bookmark | M |
| G5 | Badge privasi di setiap tool: "Diproses di perangkat Anda" 🖥️ atau "Diproses di server, langsung dihapus" ☁️ | M |
| G6 | Unggah lewat drag & drop dan tombol "Pilih file"; validasi tipe dan ukuran dengan pesan yang jelas | M |
| G7 | Workspace: thumbnail file, urutkan dengan drag & drop (dan keyboard), tambah atau hapus file | M |
| G8 | Halaman hasil: tombol Unduh besar, ukuran sebelum/sesudah, unduh banyak file sebagai ZIP, "Mulai lagi" | M |
| G9 | "Lanjut ke tool lain": hasil langsung dimuat ke tool berikutnya tanpa unduh dan unggah ulang | S |
| G10 | Status server: membangunkan, memproses, gagal (dengan tombol coba lagi); timeout 3 menit | M |
| G11 | Mode gelap | C |
| G12 | PWA: tool browser bisa dipakai offline | C |

### 6.2 Organize

| ID | Tool | Perilaku | Lokasi | Prio |
| --- | --- | --- | --- | --- |
| O1 | **Gabung PDF + gambar** | Terima campuran PDF, JPG, PNG, dan WebP. Urutkan, lalu gabung jadi satu PDF. Opsi untuk gambar: ukuran kertas (A4 / Letter / sesuai gambar), orientasi otomatis, margin (0 / kecil / besar) | 🖥️ | M |
| O2 | Merge PDF | Gabung 2+ PDF sesuai urutan; tombol nonaktif bila baru 1 file | 🖥️ | M |
| O3 | Split PDF | Mode: per rentang ("1-3, 5, 8-10"), tiap halaman jadi satu file, atau ekstrak halaman terpilih. Validasi rentang. Hasil berupa ZIP atau satu PDF | 🖥️ | M |
| O4 | Rotate PDF | Putar semua halaman atau per halaman (90°/180°/270°) | 🖥️ | M |
| O5 | Organize PDF | Grid halaman: urutkan, hapus, duplikat, sisipkan halaman kosong, putar | 🖥️ | M |

### 6.3 Optimize

| ID | Tool | Perilaku | Lokasi | Prio |
| --- | --- | --- | --- | --- |
| P1 | Compress PDF | 3 level: Ringan (kualitas tinggi), Disarankan, Ekstrem (ukuran terkecil). Tampilkan ukuran sebelum, sesudah, dan persentase hemat. Kalau hasil lebih besar, kembalikan file asli beserta pesannya | ☁️ Ghostscript | M |
| P2 | Repair PDF | Coba perbaiki PDF rusak | ☁️ qpdf | C |
| P3 | OCR PDF | Jadikan PDF scan bisa dicari dan disalin (bahasa ind + eng) | ☁️ ocrmypdf | C |

### 6.4 Konversi

| ID | Tool | Perilaku | Lokasi | Prio |
| --- | --- | --- | --- | --- |
| K1 | JPG ke PDF | Opsi orientasi, ukuran kertas, margin; satu PDF atau satu PDF per gambar | 🖥️ | M |
| K2 | PDF ke JPG | Setiap halaman jadi JPG (kualitas normal/tinggi), atau ekstrak gambar yang ada; hasil ZIP | 🖥️ | M |
| K3 | Word ke PDF | .docx/.doc | ☁️ LibreOffice | M |
| K4 | PowerPoint ke PDF | .pptx/.ppt | ☁️ LibreOffice | M |
| K5 | Excel ke PDF | .xlsx/.xls, setiap sheet jadi halaman | ☁️ LibreOffice | M |
| K6 | PDF ke Word | Teks, gambar, dan tata letak dasar dalam .docx. Beri peringatan untuk PDF hasil scan | ☁️ pdf2docx | M |
| K7 | PDF ke Excel | Ekstrak tabel ke sheet; kalau tidak ada tabel, beri pesan | ☁️ pdfplumber | S |
| K8 | PDF ke PowerPoint | Setiap halaman jadi slide (gambar) | ☁️ python-pptx | S |
| K9 | HTML/URL ke PDF | Masukkan URL publik; render dengan Chromium. **Wajib:** tolak IP privat dan localhost (mencegah SSRF), timeout 30 detik | ☁️ Chromium | S |
| K10 | PDF ke PDF/A | Untuk arsip | ☁️ Ghostscript | C |

### 6.5 Edit

| ID | Tool | Perilaku | Lokasi | Prio |
| --- | --- | --- | --- | --- |
| E1 | Edit PDF: teks | Tambah teks (font, ukuran, warna), pindahkan, ubah ukuran, hapus. Tidak mengedit teks asli PDF | 🖥️ | M |
| E2 | Edit PDF: gambar & bentuk | Gambar, persegi, lingkaran, garis, panah | 🖥️ | S |
| E3 | Edit PDF: pena bebas | Coretan tangan, mendukung layar sentuh | 🖥️ | C |
| E4 | Watermark | Teks atau gambar; posisi (9 titik atau mosaik), transparansi, rotasi, halaman mana saja; ada pratinjau | 🖥️ | M |
| E5 | Nomor halaman | Posisi, format ("1", "Halaman 1 dari N"), mulai dari, halaman mana saja | 🖥️ | S |
| E6 | Crop PDF | Potong area halaman | 🖥️ | C |

### 6.6 Keamanan

| ID | Tool | Perilaku | Lokasi | Prio |
| --- | --- | --- | --- | --- |
| K-1 | Sign PDF | Buat tanda tangan dengan 3 cara: gambar dengan mouse/jari, ketik (beberapa font tulisan tangan), atau unggah PNG. Taruh, ubah ukuran, dan salin ke halaman lain. Tanda tangan visual, bukan sertifikat digital | 🖥️ | M |
| K-2 | Protect PDF | Kata sandi + konfirmasi, enkripsi AES-256; indikator kekuatan kata sandi | 🖥️ qpdf-wasm | M |
| K-3 | Unlock PDF | Pengguna memasukkan kata sandi yang ia ketahui, lalu kata sandi dihapus. **Tidak ada fitur menebak atau membobol kata sandi** | 🖥️ qpdf-wasm | M |
| K-4 | Redact | Menghapus teks secara permanen (bukan sekadar menutup dengan kotak hitam) | ☁️ | C |

## 7. Alur utama (contoh: Gabung PDF + gambar)

1. Beranda: klik kartu "Gabung PDF & Gambar".
2. Seret 2 PDF dan 3 foto ke area unggah. Thumbnail muncul.
3. Seret untuk mengurutkan. Di panel opsi, ukuran kertas gambar = A4, margin = kecil.
4. Klik **Gabungkan**. Progress berjalan; semuanya diproses di perangkat sehingga selesai dalam hitungan detik.
5. Halaman hasil: klik **Unduh**, atau "Lanjut ke Compress".

Alur lain (Split, Compress, Office, Edit, Sign, dan seterusnya) tercantum di `recon.md` bagian Flows (F01–F12).

## 8. Kebutuhan non-fungsional

| Area | Kebutuhan |
| --- | --- |
| Privasi | Tool 🖥️ tidak mengirim file ke mana pun. Server tidak menyimpan file: hapus di blok `finally` setelah respons, tanpa log nama atau isi file. Tidak ada analytics yang melacak pengguna. Kalau tetap ingin statistik, pakai yang tanpa cookie |
| Keamanan server | CORS hanya untuk domain GitHub Pages kita. Batas 50 MB per file dan 20 file per job. Validasi tipe file dari isinya, bukan dari ekstensi. Rate limit per IP. LibreOffice berjalan tanpa makro. Timeout per proses |
| Performa | Beranda: Lighthouse Performance ≥ 90. Tool berat (pdf.js, qpdf-wasm) dimuat hanya saat tool dibuka (code splitting). Pemrosesan di Web Worker supaya UI tidak macet. Thumbnail dirender lazy untuk PDF 100+ halaman. Merge 10 PDF × 5 MB < 5 detik di laptop menengah |
| Aksesibilitas | WCAG 2.1 AA: kontras, fokus terlihat, semua aksi bisa dengan keyboard (termasuk mengurutkan), label untuk pembaca layar |
| Responsif | Bisa dipakai di layar 360 px. Panel opsi jadi bottom sheet di mobile. Editor kanvas mendukung sentuh dan pinch-zoom |
| Browser | Chrome, Edge, Firefox, Safari (2 versi terakhir), Chrome Android, Safari iOS |
| i18n | Semua teks berasal dari file terjemahan (`id.json`, `en.json`); tidak ada teks tertulis langsung di kode |
| Kualitas kode | TypeScript strict, ESLint, Prettier; unit test untuk fungsi PDF; E2E untuk setiap tool "M" |

## 9. Rencana milestone

| Milestone | Isi | Perkiraan* |
| --- | --- | --- |
| **M0 Fondasi** | Repo, Vite + React + TS, Tailwind, i18n, routing, deploy otomatis ke GitHub Pages, beranda + filter + pencarian, komponen Dropzone / Workspace / Hasil | 1 minggu |
| **M1 Tool browser inti** | Gabung PDF + gambar, Merge, Split, Rotate, Organize, JPG ke PDF, PDF ke JPG | 1–2 minggu |
| **M2 Server** | Docker FastAPI di Render, `/health`, Word/PPT/Excel ke PDF, Compress, UI "membangunkan server" | 1 minggu |
| **M3 Edit & Keamanan** | Watermark, Nomor halaman, Protect, Unlock, Sign, Edit teks | 1–2 minggu |
| **M4 Konversi dari PDF** | PDF ke Word, Excel, PPT, HTML ke PDF | 1 minggu |
| **M5 Poles** | Aksesibilitas, mode gelap, PWA, E2E lengkap, README portofolio (GIF demo, diagram arsitektur), halaman Tentang & Privasi | 1 minggu |

*Perkiraan untuk satu orang yang bekerja paruh waktu. Total: **ukuran M**, sekitar 6 sampai 8 minggu.

## 10. Ukuran keberhasilan

Karena ini proyek portofolio, ukurannya bersifat kualitas:

- Semua 31 fitur "must" di `features.csv` berfungsi dan lolos tes E2E.
- Setiap tool sederhana bisa selesai dalam ≤ 4 klik dari beranda.
- Lighthouse: Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95.
- Konversi Word ke PDF untuk dokumen 10 halaman selesai < 15 detik (server sudah bangun).
- README menjelaskan arsitektur, keputusan teknis, dan trade-off (lokal vs server).
- Biaya bulanan: Rp0.

## 11. Risiko dan mitigasi

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Server gratis tidur atau lambat | Pengguna menunggu 30–90 detik | Panggil `/health` lebih awal, tampilkan progress yang jujur, dan tunjukkan bahwa tool lokal tetap jalan |
| Tier gratis berubah atau dihentikan | Tool ☁️ mati | Server dibungkus Docker sehingga bisa pindah host; UI menonaktifkan tool ☁️ dengan pesan bila `/health` gagal |
| Kehabisan memori di browser (PDF ratusan MB) | Tab crash | Batas ukuran di browser, render lazy, Web Worker, peringatan untuk file > 100 MB |
| Hasil PDF ke Word tidak rapi | Kesan kualitas buruk | Beri label "hasil mungkin berbeda dari aslinya" dan sarankan OCR untuk PDF scan |
| Penyalahgunaan server (file besar, SSRF lewat HTML ke PDF) | Server down, keamanan | Batas ukuran, rate limit, blokir IP privat, timeout |
| Kemiripan merek dengan iLovePDF | Masalah hukum | Nama, logo, warna, dan teks sendiri. Tidak menyebut iLovePDF di UI |
| Lisensi AGPL (Ghostscript, PyMuPDF) | Kewajiban membuka kode | Repo publik dan file LICENSE yang sesuai |

## 12. Pertanyaan terbuka

1. Nama final yang dipilih dari daftar di bagian 2, atau nama lain?
2. Framework: React (disarankan, lebih umum di lowongan kerja) atau Svelte/Vue?
3. Satu repo (frontend + `server/`) atau dua repo terpisah? Disarankan satu repo.
4. Perlu analytics tanpa cookie untuk melihat tool yang paling sering dipakai?
5. Fitur AI (ringkas PDF) masuk v2? Butuh kunci API dan biaya.

## 13. Langkah berikutnya

1. Pilih nama, lalu jalankan `/replica-brand` (nama, warna, logo).
2. Jalankan `/replica-architect` untuk struktur folder, kontrak API detail, dan rencana Docker.
3. Jalankan `/replica-design`, lalu `/replica-build` mulai dari M0.
