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
