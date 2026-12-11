const { chromium } = require('playwright')
const fs = require('fs')
const FX = __dirname + '/fixtures/'
const TMP = require('os').tmpdir() + '/olahpdf-e2e/'
fs.mkdirSync(TMP, { recursive: true })
const BASE = (process.env.BASE_URL || 'http://localhost:4173') + '/#'
const OUT = __dirname + '/../../clone-screens/'
;(async () => {
  {
    const b0 = await chromium.launch(); const p0 = await b0.newPage({ locale: 'id-ID' })
    await p0.goto(BASE + '/'); await p0.waitForSelector('main ul > li')
    console.log(`${(await p0.locator('main ul > li').count()) === 20 ? 'PASS' : 'FAIL'}  home: 20 kartu alat (mode dengan server)`)
    await b0.close()
  }
  // PDF besar penuh foto untuk uji kompresi
  const { PDFDocument } = require('@cantoo/pdf-lib')
  const big = await PDFDocument.create()
  const jpg = await big.embedJpg(fs.readFileSync(FX + 'foto-besar.jpg'))
  for (let i = 0; i < 2; i++) big.addPage([800, 550]).drawImage(jpg, { x: 0, y: 0, width: 800, height: 550 })
  fs.writeFileSync(TMP + 'besar.pdf', await big.save({ useObjectStreams: false }))

  const b = await chromium.launch(); const ctx = await b.newContext({ locale: 'id-ID', acceptDownloads: true, viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage()
  const errors = []; p.on('pageerror', (e) => errors.push(String(e)))
  const res = []
  const ok = (n, c, i = '') => res.push(`${c ? 'PASS' : 'FAIL'}  ${n}  ${i}`)
  async function flow(tool, file, after) {
    await p.goto(`${BASE}/${tool}`); await p.waitForSelector('text=Server siap', { timeout: 20000 })
    await p.locator('input[type=file]').first().setInputFiles(fs.existsSync(FX + file) ? FX + file : TMP + file)
    await p.waitForTimeout(800)
    if (after) await after()
    await p.locator('aside button.btn-primary').click()
    await p.waitForSelector('text=Selesai!', { timeout: 120000 })
    const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Unduh', exact: true }).click()])
    const path = TMP + dl.suggestedFilename(); await dl.saveAs(path)
    return { name: dl.suggestedFilename(), bytes: fs.readFileSync(path) }
  }
  let r = await flow('word-to-pdf', 'surat.docx')
  ok('word-to-pdf', r.bytes.slice(0, 4).toString() === '%PDF', r.name)
  r = await flow('compress-pdf', 'besar.pdf', async () => { await p.getByText('Maksimal').click() })
  await p.screenshot({ path: OUT + 'S05-compress-result.png' })
  const before = fs.statSync(TMP + 'besar.pdf').size
  ok('compress lebih kecil', r.bytes.length < before, `${before} -> ${r.bytes.length}`)
  ok('compress tampil persen hemat', await p.getByText(/hemat \d+%/).isVisible())
  r = await flow('pdf-to-word', 'laporan.pdf')
  ok('pdf-to-word docx', r.bytes.slice(0, 2).toString() === 'PK', r.name)
  r = await flow('pdf-to-excel', 'laporan.pdf')
  ok('pdf-to-excel xlsx', r.bytes.slice(0, 2).toString() === 'PK', r.name)
  r = await flow('pdf-to-ppt', 'lampiran.pdf')
  ok('pdf-to-ppt pptx', r.bytes.slice(0, 2).toString() === 'PK', r.name)
  ok('tanpa error', errors.length === 0, errors.join('|'))
  console.log(res.join('\n')); await b.close()
})().catch((e) => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1) })
