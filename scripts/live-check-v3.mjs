// v3 live check: "Accept Job" rename + branded invoice PDF (demo + cloud).
// Usage: BASE=https://<preview> PLAYWRIGHT_CORE=<path> node scripts/live-check-v3.mjs [demo|cloud|all]
import { createRequire } from 'node:module'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core')
const BASE = process.env.BASE; if (!BASE) throw new Error('set BASE')
const WHICH = process.argv[2] || 'all'
const LOGO = process.env.LOGO || '/tmp/p2p-logo.png'
const OUTDIR = process.env.PDF_OUT || '/tmp/deploy'
const SHOTS = new URL('../docs/screenshots/', import.meta.url).pathname
const OLD = new RegExp(['Accept', 'into', 'Job'].join(' '), 'i')
const errors = []; const log = (...a) => console.log(...a)
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] })
async function page(tag) {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } })
  const p = await ctx.newPage()
  p.on('console', (m) => { if (m.type() === 'error') errors.push('[' + tag + '] console: ' + p.url() + ' :: ' + m.text()) })
  p.on('pageerror', (e) => errors.push('[' + tag + '] pageerror: ' + e.message))
  p.on('response', (r) => { if (r.status() >= 500) errors.push('[' + tag + '] HTTP ' + r.status() + ' ' + r.url()) })
  return p
}
// Open the modal, fetch the blob: URL from inside the page, save the bytes.
async function grabPdf(p, name) {
  await p.getByTestId('invoice-pdf-modal').waitFor({ timeout: 20000 })
  await p.getByTestId('pdf-frame').waitFor({ timeout: 30000 })
  const src = await p.getByTestId('pdf-frame').getAttribute('src')
  const open = await p.getByTestId('pdf-open').getAttribute('href'), dl = await p.getByTestId('pdf-download').getAttribute('download')
  const b64 = await p.evaluate(async (u) => { const buf = new Uint8Array(await (await fetch(u)).arrayBuffer()); let s = ''; for (const c of buf) s += String.fromCharCode(c); return btoa(s) }, src)
  const bytes = Buffer.from(b64, 'base64'); const file = OUTDIR + '/' + name + '.pdf'; fs.writeFileSync(file, bytes)
  log('  pdf', name, '| blob url:', src.startsWith('blob:'), '| open-in-tab href blob:', open === src, '| download name:', dl, '| bytes:', bytes.length, '| header:', JSON.stringify(bytes.subarray(0, 5).toString()))
  return file
}
const closeModal = (p) => p.getByRole('button', { name: 'Close' }).click()

if (WHICH !== 'cloud') {
  const p = await page('demo')
  await p.goto(BASE + '/'); const body = await p.locator('body').innerText()
  log('[demo] landing "Accept Job":', /Accept Job/.test(body), '| old label:', OLD.test(body))
  await p.getByRole('button', { name: /1-click Demo Login/ }).click(); await p.waitForURL('**/dashboard')
  await p.goto(BASE + '/shop'); await p.getByTestId('branding').waitFor()
  await p.getByLabel('Logo file').setInputFiles(LOGO); await p.getByText('Logo updated').waitFor()
  await p.getByLabel('Use #1f6feb').click(); await p.getByRole('button', { name: 'Save branding' }).click(); await p.waitForTimeout(500)
  await p.goto(BASE + '/jobs'); await p.getByText('Squeaky door').first().click(); await p.waitForURL('**/jobs/*')
  await p.getByRole('button', { name: 'View Invoice' }).click(); await grabPdf(p, 'demo-job-paid'); await closeModal(p)
  await p.goto(BASE + '/invoices'); await p.getByRole('button', { name: 'View Invoice' }).first().click(); await grabPdf(p, 'demo-invoices-unpaid')
  await p.screenshot({ path: SHOTS + 'v3-invoice-modal.png' }); await closeModal(p)
  // existing follow-up previews still work
  await p.getByRole('button', { name: 'Preview email' }).first().click(); await p.getByTestId('email-preview').waitFor(); log('[demo] follow-up email preview intact: yes'); await p.keyboard.press('Escape')
  // new lead -> Accept Job
  await p.goto(BASE + '/jobs'); await p.getByText('Maria Delgado').first().click(); await p.getByRole('button', { name: 'Accept Job' }).waitFor(); log('[demo] lead page shows "Accept Job" button: yes')
}
if (WHICH !== 'demo') {
  const q = await page('owner')
  const email = 'qa+' + randomBytes(4).toString('hex') + '@example.com', password = randomBytes(12).toString('base64url') + 'aA1!'
  await q.goto(BASE + '/login'); await q.getByRole('button', { name: 'Create shop' }).click()
  await q.getByLabel('Shop name').fill('Lone Star Plumbing & Electric'); await q.getByLabel('Email').fill(email); await q.getByLabel('Password').fill(password)
  await q.getByRole('button', { name: 'Create my shop' }).click(); await q.waitForURL('**/dashboard', { timeout: 40000 })
  await q.goto(BASE + '/shop'); await q.getByTestId('branding').waitFor()
  await q.getByLabel('Phone').fill('(817) 555-0188'); await q.getByLabel('Reply-to email').fill('office@lonestar-trades.example'); await q.getByRole('button', { name: 'Save settings' }).click(); await q.waitForTimeout(1200)
  await q.getByLabel('Logo file').setInputFiles(LOGO); await q.getByText('Logo updated').waitFor({ timeout: 30000 })
  await q.getByLabel('Use #2f6b4f').click(); await q.getByRole('button', { name: 'Save branding' }).click(); await q.waitForTimeout(1500)
  const slug = (await q.locator('code').filter({ hasText: '/s/' }).first().innerText()).split('/s/')[1]
  const c = await page('customer')
  await c.goto(BASE + '/s/' + slug); await c.locator('#note').waitFor()
  await c.locator('input[type=file]').first().setInputFiles(new URL('../public/samples/gate.jpg', import.meta.url).pathname)
  await c.locator('img[alt="Your job photo"]').waitFor(); await c.locator('#note').fill('Kitchen faucet drips and the gate hinge is broken.')
  await c.getByRole('button', { name: /Get my ballpark estimate/ }).click(); await c.locator('#estimate').waitFor()
  await c.getByPlaceholder('Your name').fill('Jordan Rivera'); await c.getByPlaceholder('Phone or email').fill('jordan.rivera@example.com')
  await c.getByRole('button', { name: /Send my request/ }).click(); await c.getByTestId('email-preview').waitFor({ timeout: 40000 })
  const href = await c.getByTestId('track-link').getAttribute('href')
  await q.goto(BASE + '/jobs'); await q.reload(); await q.getByText('Jordan Rivera').first().click()
  await q.getByRole('button', { name: 'Accept Job' }).waitFor(); log('[cloud] "Accept Job" button on lead page: yes | old label present:', await q.getByText(OLD).count() > 0)
  await q.getByRole('button', { name: 'Accept Job' }).click(); await q.waitForURL('**/jobs/*')
  await q.getByRole('button', { name: 'Start Work' }).click(); await q.waitForTimeout(1200)
  await q.getByRole('button', { name: 'Mark Complete & Invoice' }).click(); await q.waitForURL('**/invoices')
  await q.getByRole('button', { name: 'View Invoice' }).first().waitFor()
  await q.getByRole('button', { name: 'View Invoice' }).first().click(); await grabPdf(q, 'cloud-invoices-due'); await closeModal(q)
  await c.goto(href); await c.getByTestId('track-stage').waitFor(); await c.getByRole('button', { name: 'View Invoice' }).click(); await grabPdf(c, 'cloud-tracker-due')
  await c.screenshot({ path: SHOTS + 'v3-cloud-tracker-invoice-modal.png' }); await closeModal(c)
  await q.getByRole('button', { name: 'Record Payment' }).first().click(); await q.getByRole('button', { name: /^Record \$/ }).click(); await q.waitForTimeout(1500)
  await q.getByRole('button', { name: /Paid \(/ }).click()
  await q.getByRole('button', { name: 'View Invoice' }).first().click(); await grabPdf(q, 'cloud-invoices-paid'); await closeModal(q)
  await q.getByRole('link', { name: /Job Board/ }).click(); await q.getByRole('heading', { name: 'Job Board' }).waitFor(); await q.getByText('Jordan Rivera').first().waitFor({ timeout: 20000 }); await q.waitForTimeout(500); await q.getByText('Jordan Rivera').first().click(); await q.waitForURL(/\/jobs\/[0-9a-f-]{36}/, { timeout: 20000 })
  await q.getByRole('button', { name: 'View Invoice' }).click(); await grabPdf(q, 'cloud-job-paid'); await closeModal(q)
}
await browser.close()
log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'RESULT: 0 console errors, 0 HTTP 5xx')
