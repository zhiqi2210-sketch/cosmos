import { chromium } from 'playwright-core'
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const errors = []
page.on('pageerror', e => errors.push(String(e)))
await page.goto('https://zhiqi2210-sketch.github.io/cosmos/', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForFunction(() => window.__COSMOS__?.store.getState().bodies.length > 0, null, { timeout: 60000 })
await page.waitForTimeout(4000)
const state = await page.evaluate(() => ({
  title: document.title,
  n: window.__COSMOS__.store.getState().bodies.length,
  name: window.__COSMOS__.store.getState().experimentName,
  url: location.href,
  boot: !!document.getElementById('boot'),
}))
await page.screenshot({ path: '.qa/live-home.png' })
console.log(JSON.stringify({ state, errors: errors.slice(0,3) }))
await browser.close()
