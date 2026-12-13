// Live smoke test against a deployed preview. Usage: BASE=https://<preview-url> node scripts/live-check.mjs
// Runs the demo flow AND a real-backend flow (sign up, shop, S3 photo upload, estimate, lead, board).
import { createRequire } from 'node:module'
import { randomBytes } from 'node:crypto'
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core')
const BASE = process.env.BASE
if (!BASE) throw new Error('set BASE')
const OUT = new URL('../docs/screenshots/', import.meta.url).pathname
const errors = []; const log = (...a) => console.log(...a)
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
p.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${p.url()} :: ${m.text()}`) })
p.on('pageerror', (e) => errors.push(`pageerror: ${p.url()} :: ${e.message}`))
p.on('response', (r) => { if (r.status() >= 500) errors.push(`HTTP ${r.status()} ${r.url()}`) })

// ---- Demo mode on the live URL
await p.goto(BASE + '/'); await p.getByRole('button', { name: /1-click Demo Login/ }).click(); await p.waitForURL('**/dashboard')
await p.getByText('Live Cash View').waitFor(); log('demo login ok')
await p.goto(BASE + '/s/fort-worth-craft'); await p.getByRole('button', { name: /Sagging gate/ }).click()
await p.getByRole('button', { name: /Get my ballpark estimate/ }).click(); await p.locator('#estimate').waitFor()
log('demo estimate:', await p.locator('#estimate .font-display').first().innerText())
await p.getByPlaceholder('Your name').fill('Live Demo'); await p.getByPlaceholder('Phone or email').fill('demo@example.com')
await p.getByRole('button', { name: /Send my request/ }).click(); await p.getByText(/Sent to/).waitFor(); log('demo lead ok')

// ---- Real backend: sign up as a shop owner
const email = `qa+${randomBytes(4).toString('hex')}@example.com`
const password = randomBytes(12).toString('base64url') + 'aA1!'
const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const q = await ctx2.newPage()
q.on('console', (m) => { if (m.type() === 'error') errors.push(`console2: ${q.url()} :: ${m.text()}`) })
q.on('pageerror', (e) => errors.push(`pageerror2: ${q.url()} :: ${e.message}`))
q.on('response', (r) => { if (r.status() >= 500) errors.push(`HTTP ${r.status()} ${r.url()}`) })
await q.goto(BASE + '/login'); await q.getByRole('button', { name: 'Create shop' }).click()
await q.getByLabel('Shop name').fill('QA Test Shop'); await q.getByLabel('Email').fill(email); await q.getByLabel('Password').fill(password)
await q.getByRole('button', { name: 'Create my shop' }).click()
const outcome = await Promise.race([q.waitForURL('**/dashboard', { timeout: 40000 }).then(() => 'dashboard'), q.locator('p.text-brick').waitFor({ timeout: 40000 }).then(async () => 'msg:' + await q.locator('p.text-brick').innerText())])
log('signup outcome:', outcome)
if (outcome === 'dashboard') {
  await q.getByText('Live Cash View').waitFor()
  await q.screenshot({ path: OUT + 'live-cloud-dashboard.png', fullPage: true })
  const slug = (await q.getByText(/\/s\//).first().innerText()).split('/s/')[1]
  log('cloud shop slug ok:', !!slug)
  // customer side, anonymous context, real photo upload to S3
  const ctx3 = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const c = await ctx3.newPage()
  c.on('console', (m) => { if (m.type() === 'error') errors.push(`console3: ${c.url()} :: ${m.text()}`) })
  c.on('pageerror', (e) => errors.push(`pageerror3: ${c.url()} :: ${e.message}`))
  c.on('response', (r) => { if (r.status() >= 500) errors.push(`HTTP ${r.status()} ${r.url()}`) })
  const puts = []; c.on('response', (r) => { if (r.request().method() === 'PUT' && r.url().includes('amazonaws.com')) puts.push(r.status()) })
  await c.goto(BASE + '/s/' + slug); await c.getByText('Snap a photo. Get a ballpark.').waitFor()
  await c.locator('input[type=file]').setInputFiles(new URL('../public/samples/gate.jpg', import.meta.url).pathname)
  await c.locator('img[alt="Your job photo"]').waitFor()
  await c.locator('#note').fill('Driveway gate is sagging and one hinge is broken.')
  await c.getByRole('button', { name: /Get my ballpark estimate/ }).click(); await c.locator('#estimate').waitFor()
  log('cloud estimate:', await c.locator('#estimate .font-display').first().innerText(), '|', await c.locator('#estimate .chip').first().innerText())
  await c.getByPlaceholder('Your name').fill('Real Customer'); await c.getByPlaceholder('Phone or email').fill('(817) 555-0100')
  await c.getByRole('button', { name: /Send my request/ }).click()
  const sent = await Promise.race([c.getByText(/Sent to/).waitFor({ timeout: 40000 }).then(() => 'sent'), c.locator('p.text-brick').waitFor({ timeout: 40000 }).then(async () => 'err:' + await c.locator('p.text-brick').last().innerText())])
  log('cloud lead submit:', sent, '| S3 PUT status:', puts.join(','))
  await c.screenshot({ path: OUT + 'live-cloud-customer.png', fullPage: true })
  // owner reloads and sees lead
  await q.goto(BASE + '/jobs'); await q.reload(); await q.getByRole('heading', { name: 'Job Board' }).waitFor()
  await q.getByText('Real Customer').first().waitFor({ timeout: 20000 }); log('lead visible on owner board: yes')
  await q.waitForTimeout(1500)
  await q.screenshot({ path: OUT + 'live-cloud-board.png', fullPage: true })
  const imgOk = await q.evaluate(() => Array.from(document.images).filter(i => i.src.includes('amazonaws.com')).every(i => i.complete && i.naturalWidth > 0))
  log('private S3 photo renders via signed URL:', imgOk)
  await q.getByText('Real Customer').first().click(); await q.getByRole('button', { name: 'Accept into Job' }).click(); await q.waitForURL('**/jobs/*'); log('accepted into job (RLS write ok)')
  await ctx3.close()
}
await browser.close()
log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'RESULT: 0 console errors, 0 HTTP 5xx')
