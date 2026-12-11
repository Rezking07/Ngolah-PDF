# Architecture: OlahPDF (rebuild fitur inti iLovePDF)

Nama kerja: **OlahPDF**. Bisa diganti nanti; nama hanya ada di `web/src/config.ts` dan file terjemahan.

## Stack

| layer | pilihan | alasan |
| --- | --- | --- |
| web | Vite + React 18 + TypeScript | build statis untuk GitHub Pages, tanpa server Node |
| styling | Tailwind CSS (token dari replica-design) | cepat dan konsisten |
| routing | react-router `HashRouter` | GitHub Pages tidak punya rewrite SPA |
| i18n | i18next + react-i18next + language detector | ID/EN |
| PDF di browser | pdf-lib, pdfjs-dist, @cantoo/pdf-lib (enkripsi), JSZip | semuanya berjalan di browser |
| database | **tidak ada** | tanpa akun; state di memori, pengaturan di localStorage |
| auth / payments / email | **tidak ada** | keputusan user |
| server | FastAPI + LibreOffice + Ghostscript + pdf2docx + pdfplumber + python-pptx, Docker | konversi Office dan compress |
| hosting | GitHub Pages (web), Hugging Face Spaces Docker (server) | Rp0 |
| CI | GitHub Actions: build + deploy Pages | otomatis setiap push ke `main` |

## Schema

Tables: 0. Tidak ada database, jadi tidak ada `schema.sql`.
Tipe data di frontend (`web/src/lib/types.ts`): `Tool`, `FileItem`, `PageRef`, `Job` (lihat recon.md).

## API (server, desain sendiri)

| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| GET /health | cek hidup + bangunkan Space | publik (CORS terbatas) | – | `{"ok":true,"tools":[...]}` | semua ☁️ |
| POST /convert/office-to-pdf | Word/Excel/PPT → PDF (LibreOffice) | publik | file | application/pdf | F05 |
| POST /convert/pdf-to-word | PDF → DOCX (pdf2docx) | publik | file | docx | F06 |
| POST /convert/pdf-to-excel | tabel PDF → XLSX | publik | file | xlsx | F06 |
| POST /convert/pdf-to-ppt | halaman → slide gambar | publik | file | pptx | F06 |
| POST /compress | Ghostscript, level low/medium/high | publik | file, level | pdf + header `X-Size-Before/After` | F04 |

Webhooks: tidak ada. Jobs: tidak ada (file dihapus di `finally` setiap request; `tempfile.TemporaryDirectory`).

## The parts that bite

- **Ukuran file:** batas 50 MB per file di server (dicek dari `Content-Length` dan saat streaming), 200 MB total di browser.
- **Validasi tipe:** cek magic bytes (`%PDF`, `PK` untuk OOXML, `D0CF` untuk doc lama), bukan ekstensi.
- **Konkurensi LibreOffice:** satu instance tidak aman paralel; pakai profil user terpisah per request (`-env:UserInstallation=file:///tmp/xyz`).
- **Timeout:** 120 detik per proses; proses dibunuh bila lewat.
- **Server tidur:** frontend memanggil `/health` saat tool ☁️ dibuka; UI status "membangunkan".
- **CORS:** hanya origin dari env `ALLOWED_ORIGINS` (GitHub Pages + localhost dev).
- **PDF terenkripsi:** pdf-lib gagal membuka; tangkap error dan arahkan ke Unlock.
- **Memori browser:** pemrosesan di main thread untuk v1 dengan UI tidak diblok via `await` per file; Web Worker jadi perbaikan berikutnya.
- **Privasi:** server tanpa log isi atau nama file.
- **HTML/URL ke PDF:** ditunda (risiko SSRF, Chromium berat untuk tier gratis).

## Build order

1. **Vertical slice:** S01 beranda, S02–S05 untuk Merge PDF + gambar (🖥️). Tanpa server.
2. **Must-haves browser:** Merge, Split, Rotate, Organize/Remove, JPG→PDF, PDF→JPG, Watermark, Page numbers, Protect, Unlock, Sign.
3. **Must-haves server:** Office→PDF, PDF→Word, Compress (+ Excel/PPT dari PDF).
4. **Should/could:** Edit teks, Crop, mode gelap, PWA.
5. Deploy: GitHub Actions ke Pages; `server/` ke Hugging Face Space.
