// End-to-end smoke test of all 4 flows + overflow/console checks. Usage:
//   PLAYWRIGHT_CORE=/path/to/playwright-core BASE=http://localhost:3311 node scripts/e2e-check.mjs
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core')
const BASE = process.env.BASE || 'http://localhost:3311'
const OUT = new URL('../docs/screenshots/', import.meta.url).pathname
const errors = []
const log = (...a) => console.log(...a)
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] })

async function page(vp) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: vp.width < 500 ? 2 : 1 })
  const p = await ctx.newPage()
  p.on('console', (m) => { if (m.type() === 'error') errors.push(`[${vp.width}] ${p.url()} :: ${m.text()}`) })
  p.on('pageerror', (e) => errors.push(`[${vp.width}] ${p.url()} :: ${e.message}`))
  return { ctx, p }
}
async function overflow(p, label) {
  const o = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }))
  const ok = o.sw <= o.iw
  log(`  overflow ${label}: scrollWidth=${o.sw} innerWidth=${o.iw} ${ok ? 'OK' : 'OVERFLOW'}`)
  if (!ok) errors.push(`overflow on ${label}`)
}

// ---------- Desktop: full flow ----------
{
  const { ctx, p } = await page({ width: 1440, height: 900 })
  await p.goto(BASE + '/'); await p.waitForLoadState('networkidle')
  await overflow(p, '1440 /')
  await p.getByRole('button', { name: /1-click Demo Login/ }).click()
  await p.waitForURL('**/dashboard'); await p.getByText('Live Cash View').waitFor()
  await overflow(p, '1440 /dashboard')
  await p.screenshot({ path: OUT + 'dashboard-desktop.png', fullPage: true })

  // Flow 1: public Pic-to-Quote
  await p.goto(BASE + '/s/fort-worth-craft'); await p.getByText('Snap a photo. Get a ballpark.').waitFor()
  await p.getByRole('button', { name: /Cracked trailer weld/ }).click()
  await p.getByRole('button', { name: /Get my ballpark estimate/ }).click()
  await p.locator('#estimate').waitFor()
  log('  estimate:', (await p.locator('#estimate .font-display').first().innerText()))
  await p.getByPlaceholder('Your name').fill('Judge Jordan')
  await p.getByPlaceholder('Phone or email').fill('judge@example.com')
  await overflow(p, '1440 /s/fort-worth-craft')
  await p.screenshot({ path: OUT + 'pic-to-quote-desktop.png', fullPage: true })
  await p.getByRole('button', { name: /Send my request/ }).click()
  await p.getByText(/Sent to/).waitFor()
  log('  lead submitted')

  // Flow 2: board -> accept -> track
  await p.goto(BASE + '/jobs'); await p.getByRole('heading', { name: 'Job Board' }).waitFor()
  await overflow(p, '1440 /jobs')
  await p.screenshot({ path: OUT + 'job-board-desktop.png', fullPage: true })
  await p.getByText('Judge Jordan').first().click()
  await p.getByRole('button', { name: 'Accept into Job' }).waitFor()
  await p.screenshot({ path: OUT + 'lead-review-desktop.png', fullPage: true })
  await p.getByRole('button', { name: 'Accept into Job' }).click()
  await p.waitForURL('**/jobs/*')
  await p.getByRole('button', { name: 'Start Work' }).click()
  await p.waitForTimeout(2200)
  await p.getByRole('button', { name: /Stop & log/ }).click()
  await p.getByLabel('Hours').fill('2.5'); await p.getByLabel('Note').fill('Grind out crack, re-weld tongue'); await p.getByRole('button', { name: 'Log' }).click()
  await p.getByLabel('Item').fill('7018 rod & grinding discs'); await p.getByLabel('Quantity').fill('1'); await p.getByLabel('Unit cost').fill('42'); await p.getByRole('button', { name: 'Add cost' }).click()
  const profit = await p.locator('dd.font-display').innerText()
  log('  live job profit:', profit)
  await overflow(p, '1440 /jobs/[id]')
  await p.screenshot({ path: OUT + 'job-detail-desktop.png', fullPage: true })

  // Flow 3: complete -> invoice -> reminders -> demo clock -> payment
  await p.getByRole('button', { name: /Mark Complete/ }).click()
  await p.waitForURL('**/invoices')
  await p.getByRole('button', { name: '+3d' }).first().click()
  await p.getByText(/Demo Clock \+3d/).waitFor()
  log('  toast:', await p.getByText(/Demo Clock \+3d/).innerText())
  await p.getByRole('button', { name: 'Preview email' }).first().click()
  await p.getByText('Email preview · logged in-app').waitFor()
  await p.screenshot({ path: OUT + 'reminder-email-preview.png' })
  await p.getByRole('button', { name: 'Close' }).click()
  await overflow(p, '1440 /invoices')
  await p.screenshot({ path: OUT + 'invoices-desktop.png', fullPage: true })
  const before = await p.locator('text=open invoices').first().innerText()
  await p.getByRole('button', { name: 'Record Payment' }).first().click()
  await p.getByRole('button', { name: /^Record \$/ }).click()
  await p.getByText('Payment recorded').waitFor()
  log('  payment recorded; before:', before, '| after:', await p.locator('text=open invoices').first().innerText())

  // Flow 4 + other pages
  for (const r of ['/dashboard', '/shop', '/login']) { await p.goto(BASE + r); await p.waitForLoadState('networkidle'); await overflow(p, '1440 ' + r) }
  await p.goto(BASE + '/shop'); await p.waitForTimeout(500)
  await p.screenshot({ path: OUT + 'shop-qr-desktop.png', fullPage: true })
  await ctx.close()
}

// ---------- Mobile 390 ----------
{
  const { ctx, p } = await page({ width: 390, height: 844 })
  await p.goto(BASE + '/'); await p.waitForLoadState('networkidle'); await overflow(p, '390 /')
  await p.getByRole('button', { name: /1-click Demo Login/ }).click(); await p.waitForURL('**/dashboard'); await p.getByText('Live Cash View').waitFor()
  await overflow(p, '390 /dashboard'); await p.screenshot({ path: OUT + 'dashboard-mobile.png', fullPage: true })
  for (const r of ['/jobs', '/invoices', '/shop', '/login']) { await p.goto(BASE + r); await p.waitForLoadState('networkidle'); await overflow(p, '390 ' + r) }
  await p.goto(BASE + '/jobs'); await p.waitForLoadState('networkidle'); await p.screenshot({ path: OUT + 'job-board-mobile.png', fullPage: true })
  await p.locator('a[href^="/jobs/"]').first().click(); await p.waitForURL('**/jobs/*'); await p.waitForTimeout(400); await overflow(p, '390 /jobs/[id]')
  await p.goto(BASE + '/s/fort-worth-craft'); await p.getByText('Snap a photo. Get a ballpark.').waitFor()
  await p.getByRole('button', { name: /Sagging gate/ }).click(); await p.getByRole('button', { name: /Get my ballpark estimate/ }).click(); await p.locator('#estimate').waitFor()
  await overflow(p, '390 /s/fort-worth-craft'); await p.screenshot({ path: OUT + 'pic-to-quote-mobile.png', fullPage: true })
  await ctx.close()
}
await browser.close()
log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'RESULT: 0 console errors, 0 overflow')
process.exit(errors.length ? 1 : 0)
