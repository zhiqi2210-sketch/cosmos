// 生成文档用截图（真实 Edge + SwiftShader）。用法：node scripts/shots.mjs [baseUrl]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const BASE = process.argv[2] || 'http://127.0.0.1:5173/app.html'
const OUT = 'docs/screenshots'
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForFunction(() => window.__COSMOS__?.store.getState().bodies.length > 0)
await page.waitForTimeout(5200)
await page.screenshot({ path: `${OUT}/01-太阳系.png` })

await page.evaluate(() => window.__COSMOS__.store.getState().loadPreset('blackhole'))
await page.waitForTimeout(5000)
await page.screenshot({ path: `${OUT}/02-黑洞吸积盘.png` })

await page.evaluate(() => window.__COSMOS__.store.getState().loadPreset('asteroid-belt'))
await page.waitForTimeout(5000)
await page.screenshot({ path: `${OUT}/03-Barnes-Hut-480体.png` })

// 分析面板：跑一段数据再打开
await page.evaluate(() => {
  const s = window.__COSMOS__.store.getState()
  s.loadPreset('solar-inner')
  s.setParamsBulk({ adaptive: true })
  s.setPaused(false)
})
await page.waitForTimeout(5000)
await page.evaluate(() => {
  window.__COSMOS__.store.getState().setPaused(true)
  window.__COSMOS__.store.getState().togglePanel('analysisOpen')
})
await page.waitForTimeout(900)
await page.screenshot({ path: `${OUT}/04-数据分析.png` })
await page.evaluate(() => window.__COSMOS__.store.getState().closePanels())

// 物理自检
await page.evaluate(() => window.__COSMOS__.store.getState().togglePanel('testsOpen'))
await page.waitForTimeout(2200)
await page.screenshot({ path: `${OUT}/05-物理自检.png` })
await page.evaluate(() => window.__COSMOS__.store.getState().closePanels())

// 拓扑：俯视 + 网格 + 质心
await page.evaluate(() => {
  const s = window.__COSMOS__.store.getState()
  s.loadPreset('three-lagrange')
  s.setPaused(true)
  s.setViewMode('top')
  s.setShow('showGrid', true)
  s.setShow('showBarycenter', true)
})
await page.waitForTimeout(5200)
await page.screenshot({ path: `${OUT}/06-俯视-网格-质心.png` })

// 移动端
const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const mp = await m.newPage()
await mp.goto(BASE, { waitUntil: 'domcontentloaded' })
await mp.waitForFunction(() => window.__COSMOS__?.store.getState().bodies.length > 0)
await mp.waitForTimeout(5200)
await mp.screenshot({ path: `${OUT}/07-移动端.png` })
await mp.evaluate(() => window.__COSMOS__.store.getState().setMobilePanel('right'))
await mp.waitForTimeout(700)
await mp.screenshot({ path: `${OUT}/08-移动端检查器.png` })

await browser.close()
console.log('screenshots written to', OUT)
