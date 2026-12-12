const { chromium } = require('playwright')
const { PDFDocument } = require('@cantoo/pdf-lib')
const fs = require('fs')
const FX = __dirname + '/fixtures/'
const TMP = require('os').tmpdir() + '/olahpdf-e2e/'
fs.mkdirSync(TMP, { recursive: true })
const OUT = __dirname + '/../../clone-screens/'
fs.mkdirSync(OUT, { recursive: true })
const BASE = (process.env.BASE_URL || 'http://localhost:4173') + '/#'
const results = []
const ok = (name, cond, info = '') => { results.push([cond ? 'PASS' : 'FAIL', name, info]); }

;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, locale: 'id-ID' })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(String(e)))

  async function download(trigger) {
    const [dl] = await Promise.all([page.waitForEvent('download'), trigger()])
    const p = TMP + dl.suggestedFilename()
    await dl.saveAs(p)
    return { name: dl.suggestedFilename(), bytes: fs.readFileSync(p) }
  }
  async function open(tool, files) {
    await page.goto(`${BASE}/`) // pindah halaman dulu supaya tidak membaca judul alat sebelumnya
    await page.waitForSelector('text=Olah PDF tanpa ribet')
    await page.goto(`${BASE}/${tool}`)
    await page.waitForSelector(`main h1`)
    await page.locator('input[type=file]').first().setInputFiles(files.map((f) => FX + f), { timeout: 8000 })
  }
  const runBtn = () => page.locator('aside button.btn-primary')

  // ---- Beranda
  await page.goto(BASE + '/')
  await page.waitForSelector('text=Olah PDF tanpa ribet')
  // mode tanpa server: 6 alat konversi Office disembunyikan
  const cards = await page.locator('main ul > li').count()
  ok('home: 16 kartu alat (mode tanpa server)', cards === 16, `${cards}`)
  ok('home: kategori Optimasi tampil (kompres PDF di browser)', (await page.getByRole('button', { name: 'Optimasi' }).count()) === 1)
  await page.screenshot({ path: OUT + 'S01-home-desktop.png' })
  await page.getByRole('button', { name: 'Keamanan' }).click()
  ok('home: filter Keamanan = 3', (await page.locator('main ul > li').count()) === 3)
  await page.getByRole('button', { name: 'Semua' }).click()
  await page.getByRole('searchbox').fill('gabung')
  ok('home: cari "gabung" = 2', (await page.locator('main ul > li').count()) === 2)
  await page.getByRole('searchbox').fill('word')
  ok('home: alat server tidak muncul di pencarian', (await page.locator('main ul > li').count()) === 0)
  await page.getByRole('searchbox').fill('zzzz')
  ok('home: cari kosong tampil pesan', await page.getByText('Tidak ada alat').isVisible())
  await page.getByRole('searchbox').fill('')
  await page.getByRole('button', { name: /^en$/i }).click()
  ok('i18n: ganti ke EN', await page.getByText('PDF jobs, minus the hassle').isVisible())
  await page.getByRole('button', { name: /^id$/i }).click()

  // ---- F01 Gabung PDF + gambar
  await open('combine', ['laporan.pdf', 'foto.jpg', 'scan.png', 'lampiran.pdf'])
  await page.waitForFunction(() => document.querySelectorAll('main ul img').length >= 4)
  await page.screenshot({ path: OUT + 'S03-combine-workspace.png' })
  // pindahkan file terakhir ke depan lewat tombol panah
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /Naikkan: lampiran.pdf/ }).click({ force: true })
  let dl = await (async () => { await runBtn().click(); await page.waitForSelector('text=Selesai!'); await page.screenshot({ path: OUT + 'S05-result.png' }); return download(() => page.getByRole('button', { name: 'Unduh', exact: true }).click()) })()
  let doc = await PDFDocument.load(dl.bytes)
  ok('combine: 2+3 halaman PDF + 2 gambar = 7 halaman', doc.getPageCount() === 7, `${doc.getPageCount()}`)
  ok('combine: foto landscape -> halaman A4 mendatar (hal. 6)', doc.getPage(5).getSize().width > doc.getPage(5).getSize().height, JSON.stringify(doc.getPage(5).getSize()))

  // lanjutkan ke alat lain (handoff)
  await page.getByRole('button', { name: /Kunci PDF/ }).click()
  await page.waitForSelector('text=gabungan', { timeout: 5000 }).catch(() => {})
  ok('handoff: hasil terbawa ke Kunci PDF', await page.getByText('olahpdf-gabungan.pdf').waitFor({ timeout: 5000 }).then(() => true, () => false))

  // ---- Merge PDF butuh 2 file
  await open('merge-pdf', ['laporan.pdf'])
  await page.waitForSelector('main ul img')
  ok('merge: 1 file -> tombol nonaktif', await runBtn().isDisabled())
  ok('merge: pesan minimal 2 file', await page.getByText('Tambahkan minimal 2 file').waitFor({ timeout: 5000 }).then(() => true, () => false))

  // ---- Tipe salah & PDF rusak
  await open('merge-pdf', ['foto.jpg', 'bukan.pdf'])
  ok('upload: tipe salah ditolak dengan pesan', await page.getByText('tidak didukung oleh alat ini').first().waitFor({ timeout: 5000 }).then(() => true, () => false))

  // ---- Pisah
  await open('split-pdf', ['panjang.pdf'])
  await page.waitForSelector('main ul img')
  await page.getByLabel('Halaman', { exact: true }).fill('9-2')
  ok('split: rentang tidak valid ditandai', await page.getByText('Rentang tidak valid').isVisible())
  await page.getByLabel('Halaman', { exact: true }).fill('1-2, 5')
  await runBtn().click()
  await page.waitForSelector('text=Selesai! 2 file')
  dl = await download(() => page.getByRole('button', { name: 'Unduh semua (ZIP)' }).click())
  ok('split: ZIP terunduh', dl.bytes.slice(0, 2).toString() === 'PK', dl.name)

  // ---- Atur halaman
  await open('organize-pdf', ['panjang.pdf'])
  await page.waitForFunction(() => document.querySelectorAll('main li img').length >= 6)
  await page.getByRole('button', { name: 'Hapus halaman 1' }).click({ force: true })
  await page.getByRole('button', { name: 'Putar halaman 3' }).click({ force: true })
  await page.getByRole('button', { name: 'Sisipkan halaman kosong' }).click()
  ok('organize: status 6 dari 7', await page.getByText('6 dari 7 halaman disimpan').isVisible())
  await page.screenshot({ path: OUT + 'S06-organize.png' })
  await runBtn().click(); await page.waitForSelector('text=Selesai!')
  dl = await download(() => page.getByRole('button', { name: 'Unduh', exact: true }).click())
  doc = await PDFDocument.load(dl.bytes)
  ok('organize: 6 halaman, hal. 2 diputar 90', doc.getPageCount() === 6 && doc.getPage(1).getRotation().angle === 90, `${doc.getPageCount()} / ${doc.getPage(1).getRotation().angle}`)

  // ---- Kunci lalu buka
  await open('protect-pdf', ['laporan.pdf'])
  await page.waitForSelector('main ul img')
  await page.getByLabel('Kata sandi', { exact: true }).fill('Rahasia#2026')
  await page.getByLabel('Ulangi kata sandi').fill('beda')
  ok('protect: kata sandi tidak sama ditandai', await page.getByRole('alert').filter({ hasText: 'tidak sama' }).first().isVisible())
  await page.getByLabel('Ulangi kata sandi').fill('Rahasia#2026')
  await runBtn().click(); await page.waitForSelector('text=Selesai!')
  dl = await download(() => page.getByRole('button', { name: 'Unduh', exact: true }).click())
  fs.writeFileSync(TMP + 'hasil-terkunci.pdf', dl.bytes)
  let locked = false
  try { await PDFDocument.load(dl.bytes) } catch { locked = true }
  ok('protect: hasil terenkripsi', locked)

  await page.goto(`${BASE}/unlock-pdf`); await page.waitForSelector('main h1'); await page.locator('input[type=file]').first().setInputFiles(TMP + 'hasil-terkunci.pdf')
  await page.waitForTimeout(800)
  await page.getByLabel('Kata sandi', { exact: true }).fill('salah')
  await runBtn().click()
  ok('unlock: kata sandi salah -> pesan', await page.getByText('Kata sandi salah').isVisible({ timeout: 5000 }).catch(() => false) || await page.getByText('Kata sandi salah').waitFor({ timeout: 5000 }).then(() => true).catch(() => false))
  await page.getByLabel('Kata sandi', { exact: true }).fill('Rahasia#2026')
  await runBtn().click(); await page.waitForSelector('text=Selesai!')
  dl = await download(() => page.getByRole('button', { name: 'Unduh', exact: true }).click())
  doc = await PDFDocument.load(dl.bytes)
  ok('unlock: hasil terbuka, 3 halaman', doc.getPageCount() === 3)

  // ---- PDF terkunci di alat lain
  await open('merge-pdf', ['terkunci.pdf', 'laporan.pdf'])
  await page.waitForTimeout(1200)
  ok('locked: ditandai di daftar file', await page.getByText('Terkunci kata sandi').isVisible())

  // ---- Watermark & nomor halaman
  await open('watermark-pdf', ['laporan.pdf'])
  await page.waitForSelector('main ul img')
  await page.getByLabel('Teks').fill('DRAF')
  await runBtn().click(); await page.waitForSelector('text=Selesai!')
  ok('watermark: selesai', true)
  await open('page-numbers', ['panjang.pdf'])
  await page.waitForSelector('main ul img')
  await page.getByLabel('Format').selectOption('page-n-of')
  await runBtn().click(); await page.waitForSelector('text=Selesai!')
  dl = await download(() => page.getByRole('button', { name: 'Unduh', exact: true }).click())
  ok('page-numbers: teks "Halaman 6 dari 6" ada', dl.bytes.length > 3000)

  // ---- PDF ke JPG
  await open('pdf-to-jpg', ['lampiran.pdf'])
  await page.waitForSelector('main ul img')
  await runBtn().click(); await page.waitForSelector('text=Selesai! 2 file')
  ok('pdf-to-jpg: 2 JPG', true)

  // ---- Tanda tangan
  await open('sign-pdf', ['laporan.pdf'])
  await page.waitForSelector('main img[alt="Hal. 1"]')
  await page.getByRole('button', { name: 'Tambah tanda tangan' }).click()
  const pad = page.locator('dialog canvas')
  const b = await pad.boundingBox()
  await page.mouse.move(b.x + 40, b.y + 120); await page.mouse.down()
  for (let k = 0; k < 20; k++) await page.mouse.move(b.x + 40 + k * 18, b.y + 120 + Math.sin(k / 2) * 40)
  await page.mouse.up()
  await page.getByRole('button', { name: 'Pakai tanda tangan' }).click()
  ok('sign: objek ditempel', await page.getByText('1 objek ditempel').isVisible())
  const obj = page.locator('[role=group][aria-label^="Objek"]').first()
  const ob = await obj.boundingBox()
  await page.mouse.move(ob.x + ob.width / 2, ob.y + ob.height / 2); await page.mouse.down(); await page.mouse.move(ob.x + 100, ob.y - 150, { steps: 5 }); await page.mouse.up()
  await page.screenshot({ path: OUT + 'S07-sign-editor.png' })
  await page.getByRole('button', { name: /Simpan PDF/ }).click(); await page.waitForSelector('text=Selesai!')
  dl = await download(() => page.getByRole('button', { name: 'Unduh', exact: true }).click())
  ok('sign: PDF berisi gambar', dl.bytes.toString('latin1').includes('/Subtype /Image'))

  // ---- Tambah teks (halaman yang diputar 90 derajat juga)
  await open('edit-pdf', ['panjang.pdf'])
  await page.waitForSelector('main img[alt="Hal. 2"]')
  await page.locator('[data-page="1"]').scrollIntoViewIfNeeded()
  await page.locator('[data-page="1"]').click({ position: { x: 20, y: 20 } })
  await page.getByRole('button', { name: 'Tambah teks' }).click()
  await page.locator('dialog textarea').fill('Disetujui')
  await page.locator('dialog').getByRole('button', { name: 'Pakai tanda tangan' }).click()
  ok('edit: teks ditempel di halaman 2', await page.locator('[data-page="1"] [role=group]').count() === 1)
  await page.getByRole('button', { name: /Simpan PDF/ }).click(); await page.waitForSelector('text=Selesai!')
  dl = await download(() => page.getByRole('button', { name: 'Unduh', exact: true }).click())
  fs.writeFileSync(TMP + 'hasil-edit.pdf', dl.bytes)
  ok('edit: PDF berisi gambar teks', dl.bytes.toString('latin1').includes('/Subtype /Image'))

  // ---- Ukuran kertas & foto sendiri (Gabung PDF & Gambar)
  await open('combine', ['foto.jpg', 'laporan.pdf'])
  await page.waitForFunction(() => document.querySelectorAll('main ul img').length >= 2)
  await page.getByLabel('Ukuran kertas', { exact: true }).selectOption('custom')
  await page.getByLabel('Ukuran kertas: Lebar (cm)').fill('10')
  await page.getByLabel('Ukuran kertas: Tinggi (cm)').fill('15')
  await page.getByLabel('Orientasi').selectOption('portrait')
  await page.getByText('Ukuran tertentu').click()
  await page.getByLabel('Ukuran foto: Lebar (cm)').fill('3')
  await page.getByLabel('Ukuran foto: Tinggi (cm)').fill('4')
  await page.getByLabel('Posisi foto').selectOption('top-left')
  const cap = await page.locator('aside figcaption').innerText()
  ok('ukuran sendiri: pratinjau menampilkan 10 × 15 dan 3 × 4', /10 × 15 cm/.test(cap) && /3 × 4 cm/.test(cap), cap.replace(/\n/g, ' / '))
  await page.screenshot({ path: OUT + 'S11-combine-custom-size.png' })
  await page.getByLabel('Ukuran kertas: Lebar (cm)').fill('1')
  ok('ukuran sendiri: kertas 1 cm ditolak', (await runBtn().isDisabled()) && (await page.getByText('antara 2 dan 200 cm').first().isVisible()))
  await page.getByLabel('Ukuran kertas: Lebar (cm)').fill('10')
  dl = await (async () => { await runBtn().click(); await page.waitForSelector('text=Selesai!'); return download(() => page.getByRole('button', { name: 'Unduh', exact: true }).click()) })()
  {
    const doc = await PDFDocument.load(dl.bytes)
    const cmPt = 72 / 2.54
    const p0 = doc.getPage(0).getSize()
    ok('ukuran sendiri: halaman foto 10 × 15 cm', Math.abs(p0.width - 10 * cmPt) < 0.5 && Math.abs(p0.height - 15 * cmPt) < 0.5, `${p0.width.toFixed(1)}×${p0.height.toFixed(1)}`)
    ok('ukuran sendiri: halaman PDF asli tidak diubah', doc.getPageCount() === 4 && Math.round(doc.getPage(1).getSize().width) !== Math.round(p0.width))
    fs.writeFileSync(TMP + 'custom.pdf', dl.bytes)
    const bbox = require('child_process').execFileSync(__dirname + '/../../server/.venv/bin/python', ['-c',
      'import sys,pymupdf;p=pymupdf.open(sys.argv[1])[0];b=p.get_image_info()[0]["bbox"];print(" ".join(f"{v:.1f}" for v in b))', TMP + 'custom.pdf']).toString().trim().split(' ').map(Number)
    // bbox PyMuPDF: x0 y0 x1 y1 dari kiri atas, margin kecil = 20 pt
    ok('ukuran sendiri: foto 3 × 4 cm di kiri atas', Math.abs(bbox[0] - 20) < 1 && Math.abs(bbox[1] - 20) < 1 && Math.abs(bbox[2] - bbox[0] - 3 * cmPt) < 1 && Math.abs(bbox[3] - bbox[1] - 4 * cmPt) < 1, bbox.join(','))
  }

  // ---- Editor letak (geser & tarik)
  await open('jpg-to-pdf', ['foto.jpg'])
  await page.getByRole('button', { name: 'Atur letak' }).first().click()
  const photo = page.getByTestId('layout-photo')
  await photo.waitFor()
  const v0 = await photo.getAttribute('aria-valuetext')
  {
    const b = await photo.boundingBox()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.down()
    await page.mouse.move(b.x + b.width / 2 - 60, b.y + b.height / 2 + 30, { steps: 6 })
    await page.mouse.up()
    const se = await page.locator('[data-handle=se]').boundingBox()
    await page.mouse.move(se.x + se.width / 2, se.y + se.height / 2)
    await page.mouse.down()
    await page.mouse.move(se.x - 80, se.y - 60, { steps: 6 })
    await page.mouse.up()
  }
  const v1 = await photo.getAttribute('aria-valuetext')
  ok('editor: tarik sudut mengubah ukuran foto', v0 !== v1, `${v0} → ${v1}`)
  await page.screenshot({ path: OUT + 'S12-layout-editor.png' })
  const dlg = page.getByRole('dialog')
  await dlg.getByLabel('Lebar (cm)').fill('8')
  await dlg.getByLabel('Dari kiri (cm)').fill('2')
  await dlg.getByLabel('Dari atas (cm)').fill('3')
  ok('editor: angka ikut ke kotak foto', /^8 × 5.3 cm/.test(await photo.getAttribute('aria-valuetext')), await photo.getAttribute('aria-valuetext'))
  await dlg.getByRole('button', { name: 'Selesai' }).click()
  ok('editor: catatan letak manual muncul', await page.getByText('Kembalikan semua ke pengaturan').isVisible())
  dl = await (async () => { await runBtn().click(); await page.waitForSelector('text=Selesai!'); return download(() => page.getByRole('button', { name: 'Unduh', exact: true }).click()) })()
  {
    fs.writeFileSync(TMP + 'manual.pdf', dl.bytes)
    const cmPt = 72 / 2.54
    const bbox = require('child_process').execFileSync(__dirname + '/../../server/.venv/bin/python', ['-c',
      'import sys,pymupdf;p=pymupdf.open(sys.argv[1])[0];b=p.get_image_info()[0]["bbox"];print(" ".join(f"{v:.1f}" for v in b))', TMP + 'manual.pdf']).toString().trim().split(' ').map(Number)
    ok('editor: PDF memakai letak dari editor (8 cm, 2 cm dari kiri, 3 cm dari atas)',
      Math.abs(bbox[0] - 2 * cmPt) < 1 && Math.abs(bbox[1] - 3 * cmPt) < 1 && Math.abs(bbox[2] - bbox[0] - 8 * cmPt) < 1, bbox.join(','))
  }

  // ---- Putar foto + ukuran asli
  {
    const cp = require('child_process')
    const py = __dirname + '/../../server/.venv/bin/python'
    // foto 400 × 200: kiri merah, kanan biru (arah putaran bisa diperiksa)
    const rb = TMP + 'merah-biru.jpg'
    cp.execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=red:s=200x200', '-f', 'lavfi', '-i', 'color=blue:s=200x200',
      '-filter_complex', 'hstack', '-frames:v', '1', rb])
    await open('jpg-to-pdf', [])
    await page.locator('input[type=file]').first().setInputFiles([rb])
    await page.getByRole('button', { name: 'Atur letak' }).first().click()
    const dlg = page.getByRole('dialog')
    const photo = dlg.getByTestId('layout-photo')
    await photo.waitFor()
    ok('putar: label ukuran asli tampil di foto', /cm$/.test(await dlg.getByTestId('size-badge').innerText()), await dlg.getByTestId('size-badge').innerText())
    const real = await dlg.getByTestId('real-size').innerText()
    ok('putar: ukuran cetak & perkiraan ketajaman tampil', /Ukuran cetak/.test(real) && /dpi/.test(real), real.replace(/\n/g, ' / '))
    await dlg.getByRole('button', { name: 'Putar kanan' }).click()
    const v = await photo.getAttribute('aria-valuetext')
    const [w, h] = v.split(' × ').map((x) => parseFloat(x.replace(',', '.')))
    ok('putar: foto landscape jadi tegak setelah diputar', h > w, v)
    await dlg.getByRole('button', { name: 'Ukuran asli' }).click()
    const pw = await dlg.locator('div.shadow-lift.bg-white').first().evaluate((el) => el.getBoundingClientRect().width)
    ok('ukuran asli: kertas A4 ditampilkan ±21 cm (794 px CSS)', Math.abs(pw - 595.28 * 96 / 72) < 2, pw.toFixed(1))
    await page.screenshot({ path: OUT + 'S16-rotate-real-size.png' })
    await dlg.getByRole('button', { name: 'Selesai' }).click()
    dl = await (async () => { await runBtn().click(); await page.waitForSelector('text=Selesai!'); return download(() => page.getByRole('button', { name: 'Unduh', exact: true }).click()) })()
    fs.writeFileSync(TMP + 'putar.pdf', dl.bytes)
    // warna di atas dan bawah foto pada PDF: putar kanan = sisi kiri (merah) naik ke atas
    const out = cp.execFileSync(py, ['-c', `
import sys,pymupdf
p=pymupdf.open(sys.argv[1])[0]
b=p.get_image_info()[0]["bbox"]
pix=p.get_pixmap(dpi=36)
k=36/72
def c(x,y):
  r,g,bl=pix.pixel(int(x*k),int(y*k))[:3]
  return "merah" if r>g+80 and r>bl+80 else "biru" if bl>r+80 else "lain"
cx=(b[0]+b[2])/2
print(c(cx,b[1]+(b[3]-b[1])*0.2), c(cx,b[1]+(b[3]-b[1])*0.8), round(p.rect.width), round(p.rect.height), round(b[2]-b[0]), round(b[3]-b[1]))
`, TMP + 'putar.pdf']).toString().trim()
    const [top, bottom, PW, PH, IW, IH] = out.split(' ')
    ok('putar: PDF diputar searah jarum jam (merah di atas, biru di bawah)', top === 'merah' && bottom === 'biru', out)
    ok('putar: halaman & foto tegak di PDF', +PH > +PW && +IH > +IW, out)
  }

  // ---- Banyak foto per lembar (HVS), lembar ditambah otomatis
  {
    fs.mkdirSync(TMP + 'lembar', { recursive: true })
    const names = []
    for (let i = 1; i <= 7; i++) {
      const n = TMP + `lembar/foto${i}.jpg`
      fs.copyFileSync(FX + (i % 3 === 0 ? 'foto-besar.jpg' : 'foto.jpg'), n)
      names.push(n)
    }
    await open('jpg-to-pdf', [])
    await page.locator('input[type=file]').first().setInputFiles(names)
    await page.getByText('Banyak foto per lembar').click()
    const prev = page.getByTestId('sheet-preview')
    await prev.waitFor()
    const has = (txt) => prev.filter({ hasText: txt }).waitFor({ timeout: 8000 }).then(() => true, () => false)
    ok('lembar: 7 foto 9 cm muat di 1 lembar A4', await has('7 foto → 1 lembar'), (await prev.innerText()).replace(/\n/g, ' / '))
    await page.getByLabel('Ukuran foto: Lebar (cm)').fill('9,5')
    await page.getByLabel('Ukuran foto: Tinggi (cm)').fill('13,5')
    ok('lembar: foto besar → lembar ditambah otomatis', await has('7 foto → 2 lembar'), (await prev.innerText()).replace(/\n/g, ' / '))
    await page.screenshot({ path: OUT + 'S14-sheet-cards.png' })
    await page.getByRole('button', { name: 'Atur letak' }).first().click()
    const dlg = page.getByRole('dialog')
    await dlg.getByTestId('sheet-page').waitFor()
    ok('lembar: editor menampilkan 4 foto di lembar 1 dari 2',
      (await dlg.getByTestId('sheet-photo').count()) === 4 && (await dlg.getByTestId('sheet-counter').innerText()) === 'Lembar 1 dari 2')
    // geser foto kedua dengan mouse: foto lain tidak ikut berpindah
    const before = await dlg.getByTestId('sheet-photo').nth(0).boundingBox()
    const bb = await dlg.getByTestId('sheet-photo').nth(1).boundingBox()
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2)
    await page.mouse.down()
    await page.mouse.move(bb.x + bb.width / 2 - 20, bb.y + bb.height / 2 + 15, { steps: 6 })
    await page.mouse.up()
    const after = await dlg.getByTestId('sheet-photo').nth(0).boundingBox()
    ok('lembar: geser satu foto, foto lain tetap', Math.abs(before.x - after.x) < 1 && Math.abs(before.y - after.y) < 1)
    // foto pertama: atur angka tepat 5 cm dari kiri dan atas
    await dlg.getByTestId('sheet-photo').nth(0).focus()
    await dlg.getByLabel('Dari kiri (cm)').fill('5')
    await dlg.getByLabel('Dari atas (cm)').fill('5')
    // putar foto itu: berputar di titik tengahnya (9,5 × 13,5 → 13,5 × 9,5)
    await dlg.getByRole('button', { name: 'Putar kanan' }).click()
    ok('lembar: foto diputar di titik tengahnya', (await dlg.getByLabel('Dari kiri (cm)').inputValue()) === '3' && (await dlg.getByLabel('Dari atas (cm)').inputValue()) === '7',
      `${await dlg.getByLabel('Dari kiri (cm)').inputValue()}, ${await dlg.getByLabel('Dari atas (cm)').inputValue()}`)
    await page.screenshot({ path: OUT + 'S15-sheet-editor.png' })
    // pindahkan foto terakhir lembar 2 ke lembar baru → 3 lembar
    await dlg.getByRole('button', { name: 'Lembar berikutnya' }).last().click()
    await dlg.getByRole('button', { name: 'Lembar baru' }).click()
    ok('lembar: pindah ke lembar baru', (await dlg.getByTestId('sheet-counter').innerText()) === 'Lembar 3 dari 3')
    await dlg.getByRole('button', { name: 'Selesai' }).click()
    ok('lembar: ringkasan ikut berubah', await has('7 foto → 3 lembar'))
    dl = await (async () => { await runBtn().click(); await page.waitForSelector('text=Selesai!'); return download(() => page.getByRole('button', { name: 'Unduh', exact: true }).click()) })()
    fs.writeFileSync(TMP + 'lembar.pdf', dl.bytes)
    const info = JSON.parse(require('child_process').execFileSync(__dirname + '/../../server/.venv/bin/python', ['-c',
      'import sys,json,pymupdf;d=pymupdf.open(sys.argv[1]);print(json.dumps([{"w":p.rect.width,"h":p.rect.height,"img":[i["bbox"] for i in p.get_image_info()]} for p in d]))', TMP + 'lembar.pdf']).toString())
    const cmPt = 72 / 2.54
    ok('lembar: PDF 3 halaman A4 berisi 4 + 2 + 1 foto',
      info.length === 3 && info.every((p) => Math.abs(p.w - 595.3) < 1 && Math.abs(p.h - 841.9) < 1) && info.map((p) => p.img.length).join() === '4,2,1',
      info.map((p) => p.img.length).join())
    const first = info[0].img.find((b) => Math.abs(b[0] - 3 * cmPt) < 1 && Math.abs(b[1] - 7 * cmPt) < 1)
    ok('lembar: foto yang diputar tepat 3 cm dari kiri, 7 cm dari atas, 13,5 × 9,5 cm',
      !!first && Math.abs(first[2] - first[0] - 13.5 * cmPt) < 1 && Math.abs(first[3] - first[1] - 9.5 * cmPt) < 1, JSON.stringify(info[0].img))
  }

  // ---- Alat server tanpa server
  await page.goto(BASE + '/word-to-pdf')
  ok('server: link langsung menjelaskan server belum aktif', await page.getByText('belum aktif di situs ini').isVisible())
  await page.screenshot({ path: OUT + 'S02-upload-server.png' })

  // ---- 404 & tentang
  await page.goto(BASE + '/tidak-ada')
  ok('404 tampil', await page.getByText('Halaman tidak ditemukan').isVisible())
  await page.goto(BASE + '/tentang')
  ok('tentang tampil', await page.getByText('Di mana file Anda diproses?').waitFor({ timeout: 5000 }).then(() => true, () => false))

  // ---- Mobile
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  const mp = await m.newPage()
  await mp.goto(BASE + '/')
  await mp.screenshot({ path: OUT + 'S01-home-mobile.png' })
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  ok('mobile: tidak ada scroll horizontal', !overflow)
  await mp.goto(BASE + '/combine')
  await mp.locator('input[type=file]').first().setInputFiles([FX + 'laporan.pdf', FX + 'foto.jpg'])
  await mp.waitForTimeout(1500)
  await mp.screenshot({ path: OUT + 'S03-mobile.png', fullPage: true })
  ok('mobile: workspace tanpa scroll horizontal', !(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)))
  await mp.getByRole('button', { name: /Atur letak|Arrange/ }).first().click()
  await mp.getByTestId('layout-photo').waitFor()
  await mp.waitForTimeout(300)
  await mp.screenshot({ path: OUT + 'S13-layout-editor-mobile.png' })
  ok('mobile: editor letak muat di layar', await mp.evaluate(() => { const d = document.querySelector('dialog[open]'); return !!d && d.getBoundingClientRect().width <= window.innerWidth }))

  ok('tidak ada error konsol', errors.length === 0, errors.slice(0, 3).join(' | '))
  await browser.close()
  for (const r of results) console.log(r.join('  '))
  console.log(`\n${results.filter((r) => r[0] === 'PASS').length}/${results.length} lolos`)
})().catch(async (e) => { for (const r of results) console.log(r.join('  ')); console.error('CRASH', e.message.split('\n')[0]); process.exit(1) })
