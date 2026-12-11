// Uji e2e alat kompres PDF (browser), kompres video, dan MP4 ke MP3.
// Butuh ffmpeg/ffprobe di PATH untuk membuat video uji dan memeriksa hasil.
// Jalankan: npm run build && npx vite preview --port 4173 & node e2e/media-tools.cjs
const { chromium } = require('playwright')
const { PDFDocument, StandardFonts } = require('@cantoo/pdf-lib')
const { execFileSync } = require('child_process')
const fs = require('fs')
const FX = __dirname + '/fixtures/'
const TMP = require('os').tmpdir() + '/olahpdf-e2e-media/'
fs.mkdirSync(TMP, { recursive: true })
const OUT = __dirname + '/../../clone-screens/'
const BASE = (process.env.BASE_URL || 'http://localhost:4173') + '/#'
const results = []
const ok = (name, cond, info = '') => results.push([cond ? 'PASS' : 'FAIL', name, info])

const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args])
const probe = (file) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', file]).toString())

;(async () => {
  // ---- bahan uji
  const lanskap = TMP + 'liburan.mp4'
  ff('-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
    '-t', '6', '-c:v', 'libx264', '-b:v', '12M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-shortest', lanskap)
  // video ponsel: piksel lanskap + metadata rotasi 90° (tampil sebagai potret)
  const potretSrc = TMP + 'potret-src.mp4'
  ff('-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=660',
    '-t', '3', '-c:v', 'libx264', '-b:v', '6M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', potretSrc)
  const potret = TMP + 'potret.mov'
  ff('-display_rotation', '90', '-i', potretSrc, '-c', 'copy', potret)
  const bisu = TMP + 'bisu.mp4'
  ff('-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30', '-t', '2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-an', bisu)
  const webm = TMP + 'klip.webm'
  ff('-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=330',
    '-t', '3', '-c:v', 'libvpx-vp9', '-b:v', '4M', '-c:a', 'libopus', '-shortest', webm)
  // PDF dengan foto besar + teks
  const d = await PDFDocument.create()
  const font = await d.embedFont(StandardFonts.Helvetica)
  const jpg = await d.embedJpg(fs.readFileSync(FX + 'foto-besar.jpg'))
  for (let i = 0; i < 3; i++) {
    const p = d.addPage([595, 842])
    p.drawText(`Halaman ${i + 1} dengan teks`, { x: 40, y: 800, size: 18, font })
    p.drawImage(jpg, { x: 40, y: 300, width: 515, height: 354 })
  }
  const fotoPdf = TMP + 'album-foto.pdf'
  fs.writeFileSync(fotoPdf, await d.save())

  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, locale: 'id-ID' })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(String(e)))

  async function download(trigger) {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), trigger()])
    const p = TMP + 'out-' + dl.suggestedFilename()
    await dl.saveAs(p)
    return { name: dl.suggestedFilename(), path: p, bytes: fs.readFileSync(p) }
  }
  async function open(tool, files) {
    await page.goto(`${BASE}/`) // pindah halaman dulu supaya alat yang sama dimuat ulang
    await page.goto(`${BASE}/${tool}`)
    await page.waitForSelector('main h1')
    await page.locator('input[type=file]').first().setInputFiles(files)
  }
  const runBtn = () => page.locator('aside button.btn-primary')
  const waitDone = () => page.getByRole('button', { name: /Unduh/ }).first().waitFor({ timeout: 180000 })

  // ---- Beranda: kategori Video & Audio
  await page.goto(BASE + '/')
  await page.getByRole('button', { name: 'Video & Audio' }).click()
  ok('home: kategori Video & Audio = 2', (await page.locator('main ul > li').count()) === 2)
  await page.getByRole('button', { name: 'Semua' }).click()
  await page.getByRole('searchbox').fill('mp3')
  ok('home: cari "mp3" menemukan MP4 ke MP3', (await page.locator('main ul > li').count()) === 1)

  // ---- Kecilkan PDF di browser
  await open('compress-pdf', [fotoPdf])
  ok('compress-pdf: berjalan di perangkat (tanpa server)', await page.getByText('Diproses di perangkat Anda').first().isVisible())
  await page.getByRole('radio', { name: /Maksimal/ }).click().catch(() => page.getByText('Maksimal').click())
  await runBtn().click()
  await waitDone()
  await page.screenshot({ path: OUT + 'S08-compress-pdf-browser.png' })
  const pdfOut = await download(() => page.getByRole('button', { name: /Unduh/ }).first().click())
  const pdfBefore = fs.statSync(fotoPdf).size
  ok('compress-pdf: hasil lebih kecil', pdfOut.bytes.length < pdfBefore * 0.6, `${pdfBefore} → ${pdfOut.bytes.length}`)
  const reloaded = await PDFDocument.load(pdfOut.bytes)
  ok('compress-pdf: jumlah halaman tetap 3', reloaded.getPageCount() === 3)
  const txt = execFileSync('python3', ['-c', 'import sys,pdfplumber;print(pdfplumber.open(sys.argv[1]).pages[2].extract_text())', pdfOut.path]).toString()
  ok('compress-pdf: teks tetap bisa dibaca', txt.includes('Halaman 3 dengan teks'), txt.trim())

  // ---- Kecilkan video
  await open('compress-video', [lanskap, potret])
  await page.waitForSelector('text=0:06')
  ok('compress-video: durasi tampil di kartu file', true)
  await runBtn().click()
  await waitDone()
  await page.screenshot({ path: OUT + 'S09-compress-video.png' })
  const zip = await download(() => page.getByRole('button', { name: /Unduh/ }).first().click())
  ok('compress-video: dua file → zip', zip.name.endsWith('.zip'), zip.name)
  execFileSync('unzip', ['-o', '-q', zip.path, '-d', TMP + 'vid'])
  const v1 = probe(TMP + 'vid/liburan_kecil.mp4')
  const vs = v1.streams.find((s) => s.codec_type === 'video')
  ok('compress-video: 1080p → 720p', vs.width === 1280 && vs.height === 720, `${vs.codec_name} ${vs.width}x${vs.height}`)
  ok('compress-video: ukuran turun', fs.statSync(TMP + 'vid/liburan_kecil.mp4').size < fs.statSync(lanskap).size / 3,
    `${fs.statSync(lanskap).size} → ${fs.statSync(TMP + 'vid/liburan_kecil.mp4').size}`)
  ok('compress-video: suara tetap ada', v1.streams.some((s) => s.codec_type === 'audio'), v1.streams.map((s) => s.codec_name).join(','))
  ok('compress-video: durasi ±0.2 dtk', Math.abs(Number(v1.format.duration) - 6) < 0.25, v1.format.duration)
  const v2 = probe(TMP + 'vid/potret_kecil.mp4')
  const s2 = v2.streams.find((s) => s.codec_type === 'video')
  const rot = Math.abs(Number(s2.side_data_list?.find((x) => 'rotation' in x)?.rotation ?? s2.tags?.rotate ?? 0))
  const portraitShown = rot === 90 ? s2.width > s2.height : s2.height > s2.width
  ok('compress-video: video potret tetap potret', portraitShown, `${s2.width}x${s2.height} rot ${rot}`)

  // ---- MP4 ke MP3
  await open('video-to-mp3', [lanskap])
  await page.getByText('320 kbps').click()
  await runBtn().click()
  await waitDone()
  await page.screenshot({ path: OUT + 'S10-video-to-mp3.png' })
  const mp3 = await download(() => page.getByRole('button', { name: /Unduh/ }).first().click())
  const a = probe(mp3.path)
  ok('mp3: nama liburan.mp3', mp3.name === 'liburan.mp3', mp3.name)
  ok('mp3: codec mp3 tanpa video', a.streams.length === 1 && a.streams[0].codec_name === 'mp3', a.streams.map((s) => s.codec_name).join(','))
  ok('mp3: durasi ±0.3 dtk', Math.abs(Number(a.format.duration) - 6) < 0.3, a.format.duration)
  ok('mp3: bitrate ~320k', Math.abs(Number(a.format.bit_rate) - 320000) < 40000, a.format.bit_rate)

  await open('video-to-mp3', [webm])
  await runBtn().click()
  await waitDone()
  const mp3b = await download(() => page.getByRole('button', { name: /Unduh/ }).first().click())
  ok('mp3: WebM juga bisa', probe(mp3b.path).streams[0].codec_name === 'mp3')

  // ---- video tanpa suara
  await open('video-to-mp3', [bisu])
  await runBtn().click()
  const alert = page.getByRole('alert')
  await alert.waitFor({ timeout: 30000 })
  ok('mp3: video bisu → pesan jelas', (await alert.innerText()).includes('tidak punya suara'), await alert.innerText())

  // ---- file salah jenis
  await open('compress-video', [FX + 'laporan.pdf'])
  ok('compress-video: PDF ditolak', await page.getByText('tidak didukung oleh alat ini').first().waitFor({ timeout: 5000 }).then(() => true, () => false))

  ok('tidak ada error konsol', errors.length === 0, errors.slice(0, 3).join(' | '))
  await browser.close()
  for (const r of results) console.log(r.join('  '))
  console.log(`\n${results.filter((r) => r[0] === 'PASS').length}/${results.length} lolos`)
  process.exit(results.every((r) => r[0] === 'PASS') ? 0 : 1)
})().catch((e) => {
  for (const r of results) console.log(r.join('  '))
  console.error('CRASH', e.message.split('\n').slice(0, 3).join(' '))
  process.exit(1)
})
