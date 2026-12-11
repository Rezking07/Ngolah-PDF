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
| `MAX_UPLOAD_MB` | `25` | ukuran file maksimum |
| `JOB_TIMEOUT_SECONDS` | `120` (`180` di Docker) | proses lebih lama dari ini dihentikan |
| `RATE_LIMIT_PER_10_MIN` | `40` | permintaan per IP per 10 menit |
| `CONCURRENT_JOBS` | `1` | pekerjaan berat yang berjalan bersamaan; naikkan hanya bila RAM > 1 GB |

## Deploy di Render (gratis)

`render.yaml` di root repo sudah berisi semua pengaturannya.

1. Di dashboard Render: **New + → Blueprint**, lalu pilih repo ini.
2. Saat diminta, isi `ALLOWED_ORIGINS` dengan alamat GitHub Pages, mis. `https://namauser.github.io` (tanpa garis miring di akhir).
3. Tunggu build selesai (pemasangan LibreOffice membuat build pertama agak lama). Alamatnya menjadi `https://olahpdf-converter.onrender.com` atau sejenisnya.

Keterbatasan tier gratis Render:

- Server tidur setelah 15 menit tanpa akses. Permintaan pertama setelah itu menunggu sekitar 1 menit; frontend menampilkan status "Server sedang dibangunkan".
- RAM sekitar 512 MB. Hasil pengukuran: server diam ±47 MB, satu konversi LibreOffice ±180 MB, PDF→Word ±115 MB. Karena itu hanya satu pekerjaan berjalan sekaligus dan file dibatasi 25 MB.
- CPU-nya kecil, jadi konversi lebih lambat daripada di komputer sendiri. Batas waktunya 180 detik.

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
