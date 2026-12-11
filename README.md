# OlahPDF

Kumpulan 20 alat PDF gratis yang bekerja di browser: gabung, pisah, atur halaman, kecilkan, konversi Office, watermark, nomor halaman, tanda tangan, serta kunci dan buka kunci PDF.
Tanpa akun, tanpa iklan, dan tersedia dalam dua bahasa (Indonesia dan Inggris).

> Proyek portofolio. Fiturnya terinspirasi dari layanan tool PDF online, tetapi nama, desain, ikon, teks, dan kodenya dibuat sendiri. Tidak berafiliasi dengan layanan mana pun.

## Arsitektur

```
 Browser (GitHub Pages, statis)                    Server konversi (Render, Docker)    
 ┌──────────────────────────────────┐   HTTPS     ┌───────────────────────────────────────────┐
 │ React + TypeScript + Vite        │────────────▶│ FastAPI                                   │
 │ 13 alat berjalan di perangkat:   │  multipart  │  LibreOffice  Word/Excel/PPT → PDF        │
 │  pdf-lib  gabung, pisah, putar,  │◀────────────│  pdf2docx     PDF → Word                  │
 │           watermark, kunci       │  file hasil │  pdfplumber   PDF → Excel                 │
 │  pdf.js   thumbnail, PDF → JPG   │             │  PyMuPDF      PDF → PowerPoint            │
 └──────────────────────────────────┘             │  Ghostscript  kompresi                    │
                                                  │  file dihapus sebelum respons dikirim     │
                                                  └───────────────────────────────────────────┘
```

**Aturannya:** kalau bisa dikerjakan di browser dengan hasil setara, kerjakan di browser. Setiap alat diberi label "Diproses di perangkat Anda" atau "Diproses di server".

| Folder | Isi |
| --- | --- |
| `web/` | frontend (Vite, React 19, Tailwind, i18next, dnd-kit) |
| `server/` | server konversi (FastAPI + Dockerfile) |
| `render.yaml` | Blueprint Render untuk server konversi |
| `.github/workflows/deploy.yml` | test, build, deploy ke GitHub Pages |
| `PRD.md`, `recon.md`, `architecture.md`, `features.csv`, `build-log.md` | dokumen produk dan catatan pembangunan |

## Menjalankan secara lokal

Frontend:

```bash
cd web && npm install
```

```bash
npm run dev
```

Untuk memakai alat server dari lokal, jalankan server (butuh LibreOffice dan Ghostscript), lalu buat `web/.env.local` berisi `VITE_SERVER_URL=http://localhost:7860`.

```bash
cd server && python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
```

```bash
cd server && .venv/bin/uvicorn app:app --port 7860
```

## Test

| Perintah | Isi |
| --- | --- |
| `cd web && npm test` | 11 unit test operasi PDF (gabung, pisah, rotasi, watermark, nomor, kunci, koordinat halaman berotasi) |
| `cd web && npm run e2e` | 35 pemeriksaan end-to-end di Chromium (butuh `npx vite preview --port 4173` berjalan) |
| `cd web && npm run e2e:server` | 8 pemeriksaan alat server lewat browser (butuh server lokal + build dengan `VITE_SERVER_URL`) |
| `cd server && .venv/bin/python -m pytest -q tests` | 12 test server dengan LibreOffice dan Ghostscript sungguhan |

## Deploy (gratis)

Bisa dilakukan bertahap. Tahap 1 saja sudah menghasilkan situs yang berfungsi.

**Tahap 1: web saja (GitHub Pages).**
Push repo ini ke GitHub, lalu buka Settings → Pages dan pilih Source: **GitHub Actions**.
Selama variable `SERVER_URL` kosong, situs berjalan dalam mode tanpa server. Ke-13 alat yang bekerja di browser bisa dipakai, sedangkan 7 alat server disembunyikan.

**Tahap 2: server (Render).**
1. Di Render: **New + → Blueprint**, pilih repo ini, lalu isi `ALLOWED_ORIGINS` dengan `https://<user>.github.io`.
2. Setelah server hidup, buka GitHub Settings → Secrets and variables → Actions → Variables dan isi `SERVER_URL` dengan alamat `onrender.com`-nya.
3. Jalankan ulang workflow (Actions → Test & deploy → Run workflow). Ketujuh alat server akan muncul.

Server gratis Render tidur setelah 15 menit sepi; pengguna pertama sesudahnya menunggu sekitar 1 menit. Detail dan hasil pengukuran memori ada di `server/README.md`.

## Lisensi

- `web/`: MIT.
- `server/`: AGPL-3.0, karena memakai Ghostscript dan PyMuPDF.
- Font tanda tangan: Dancing Script dan Caveat (OFL-1.1), Homemade Apple (Apache-2.0).
