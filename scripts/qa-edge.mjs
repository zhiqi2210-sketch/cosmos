// COSMOS v2 边界场景 QA：深链、快捷键、失稳保护、导入校验
import { chromium } from 'playwright-core'

const BASE = process.argv[2] || 'http://127.0.0.1:5173/app.html'
const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))

// 1. 深链
await page.goto(`${BASE}?preset=blackhole&paused=1&analysis=1&view=top`, { waitUntil: 'domcontentloaded' })
await page.waitForFunction(() => window.__COSMOS__?.store.getState().bodies.length > 0)
await page.waitForTimeout(1500)
const deep = await page.evaluate(() => {
  const s = window.__COSMOS__.store.getState()
  return { n: s.bodies.length, paused: s.paused, analysis: s.analysisOpen, view: s.viewMode, name: s.experimentName }
})
check(
  '深链参数生效',
  deep.n === 4 && deep.paused && deep.analysis && deep.view === 'top',
  JSON.stringify(deep),
)
await page.evaluate(() => window.__COSMOS__.store.getState().closePanels())

// 2. 快捷键
const before = await page.evaluate(() => ({ paused: window.__COSMOS__.store.getState().paused, t: window.__COSMOS__.store.getState().simTime }))
await page.keyboard.press('Space')
await page.waitForTimeout(300)
const afterSpace = await page.evaluate(() => window.__COSMOS__.store.getState().paused)
check('空格切换暂停', afterSpace === !before.paused, `${before.paused} → ${afterSpace}`)

await page.evaluate(() => window.__COSMOS__.store.getState().setPaused(true))
const t0 = await page.evaluate(() => window.__COSMOS__.store.getState().simTime)
await page.keyboard.press('KeyS')
await page.waitForTimeout(400)
const t1 = await page.evaluate(() => window.__COSMOS__.store.getState().simTime)
check('S 单步推进', t1 > t0, `${t0} → ${t1}`)

const viewBefore = await page.evaluate(() => window.__COSMOS__.store.getState().viewMode)
await page.keyboard.press('KeyG')
await page.waitForTimeout(400)
const view = await page.evaluate(() => window.__COSMOS__.store.getState().viewMode)
check('G 切换俯视', view !== viewBefore, `${viewBefore} → ${view}`)
await page.keyboard.press('KeyG')

// 3. 失稳保护
await page.evaluate(() => {
  const store = window.__COSMOS__.store
  store.getState().loadPreset('binary-circular')
  const s = store.getState()
  s.bodies[1].velocity.x = Number.NaN
  s.setPaused(false)
})
await page.waitForFunction(() => window.__COSMOS__.store.getState().simError !== null, null, { timeout: 10000 }).catch(() => {})
const unstable = await page.evaluate(() => {
  const s = window.__COSMOS__.store.getState()
  return {
    error: s.simError?.message?.slice(0, 40) ?? null,
    paused: s.paused,
    banner: document.querySelector('.sim-banner')?.textContent?.slice(0, 40) ?? null,
  }
})
check('失稳自动暂停并显示横幅', !!unstable.error && unstable.paused && !!unstable.banner, JSON.stringify(unstable))
await page.evaluate(() => window.__COSMOS__.store.getState().resetSimulation())
await page.waitForTimeout(600)
const recovered = await page.evaluate(() => {
  const s = window.__COSMOS__.store.getState()
  return { error: s.simError, banner: !!document.querySelector('.sim-banner') }
})
check('恢复初始状态清除错误', recovered.error === null, JSON.stringify(recovered))

// 4. 导入校验：非法 JSON 应被拒绝
await page.evaluate(() => window.__COSMOS__.store.getState().togglePanel('managerOpen'))
await page.waitForTimeout(600)
const input = await page.$('input[type=file]')
await input.setInputFiles({
  name: 'bad.cosmos.json',
  mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify({ name: '坏实验', mode: 'universe', bodies: [{ name: 'x', mass: -1 }] })),
})
await page.waitForTimeout(900)
const importResult = await page.evaluate(() => ({
  toasts: window.__COSMOS__.store.getState().toasts.map((t) => `${t.title}:${t.detail}`),
  count: window.__COSMOS__.store.getState().experiments.length,
}))
check(
  '非法导入被拒绝',
  importResult.toasts.some((t) => t.includes('导入失败')),
  importResult.toasts.join(' | '),
)
await page.evaluate(() => window.__COSMOS__.store.getState().closePanels())

// 5. 帮助 / 关于弹层
await page.evaluate(() => window.__COSMOS__.store.getState().togglePanel('aboutOpen'))
await page.waitForTimeout(500)
const about = await page.evaluate(() => document.querySelector('.modal-title')?.textContent)
check('关于弹层可打开', (about ?? '').includes('COSMOS'), about ?? '')
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
const closed = await page.evaluate(() => window.__COSMOS__.store.getState().aboutOpen)
check('Esc 关闭弹层', closed === false, String(closed))

check('无 JS 运行时错误', errors.length === 0, errors.slice(0, 2).join(' | '))

await browser.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} 项通过`)
if (failed.length) process.exit(1)
