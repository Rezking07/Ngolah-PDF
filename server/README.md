---
title: OlahPDF Converter
emoji: 📄
colorFrom: green
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
license: agpl-3.0
short_description: Server konversi Office/PDF dan kompresi untuk OlahPDF
---

# OlahPDF converter

Server kecil untuk alat OlahPDF yang tidak bisa berjalan di browser.

| Endpoint | Fungsi | Alat |
| --- | --- | --- |
| `GET /health` | cek status (dipakai frontend untuk membangunkan server) | – |
| `POST /convert/office-to-pdf` | Word / Excel / PowerPoint → PDF | LibreOffice |
| `POST /convert/pdf-to-word` | PDF → DOCX | pdf2docx |
| `POST /convert/pdf-to-excel` | tabel PDF → XLSX | pdfplumber + openpyxl |
| `POST /convert/pdf-to-ppt` | setiap halaman → slide | PyMuPDF + python-pptx |
| `POST /compress` (`level`: low / medium / high) | kecilkan PDF | Ghostscript |

Semua endpoint menerima `multipart/form-data` dengan field `file`.

## Privasi

- File ditulis ke folder sementara, lalu folder itu dihapus sebelum respons dikirim.
- Log akses dimatikan (`--no-access-log`). Nama dan isi file tidak pernah dicatat.

## Pengaturan (variabel lingkungan)

| Nama | Bawaan | Keterangan |
| --- | --- | --- |
| `ALLOWED_ORIGINS` | `http://localhost:5173,http://localhost:4173` | origin frontend yang boleh memanggil (CORS), pisahkan dengan koma |
| `MAX_UPLOAD_MB` | `50` | ukuran file maksimum |
| `JOB_TIMEOUT_SECONDS` | `120` | proses lebih lama dari ini dihentikan |
| `RATE_LIMIT_PER_10_MIN` | `40` | permintaan per IP per 10 menit |
| `CONCURRENT_JOBS` | `2` | pekerjaan berat yang berjalan bersamaan |

## Menjalankan secara lokal

Butuh LibreOffice (`soffice`) dan Ghostscript (`gs`) di PATH.

```bash
python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
```

```bash
.venv/bin/uvicorn app:app --port 7860
```

```bash
.venv/bin/python -m pytest -q tests
```

## Lisensi

AGPL-3.0, karena memakai Ghostscript dan PyMuPDF yang berlisensi AGPL.
