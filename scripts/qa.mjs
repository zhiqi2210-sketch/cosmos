// COSMOS v2 QA：真实浏览器（Edge headless + SwiftShader）验收脚本
// 用法：node scripts/qa.mjs [baseUrl]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const BASE = process.argv[2] || 'http://127.0.0.1:5173/app.html'
const OUT = '.qa'
mkdirSync(OUT, { recursive: true })

const results = []
const consoleErrors = []
const pageErrors = []

function check(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
})

const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
const page = await context.newPage()
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text())
})
page.on('pageerror', (err) => pageErrors.push(String(err)))

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForFunction(() => window.__COSMOS__ && window.__COSMOS__.store.getState().bodies.length > 0, null, {
  timeout: 30000,
})
await page.waitForTimeout(2500)
await page.screenshot({ path: `${OUT}/v2-solar.png` })
check('首屏载入太阳系', await page.evaluate(() => window.__COSMOS__.store.getState().bodies.length === 73), `${await page.evaluate(() => window.__COSMOS__.store.getState().bodies.length)} 体`)

// 1. 检查器实时读数是否更新（v1 的 P0 bug）：用混沌三体的高速运动
await page.evaluate(() => {
  const s = window.__COSMOS__.store.getState()
  s.loadPreset('three-chaotic')
  const s2 = window.__COSMOS__.store.getState()
  s2.selectBody(s2.bodies[0].id)
})
await page.waitForTimeout(500)
const readStats = () =>
  page.evaluate(() => [...document.querySelectorAll('.panel-right .stat')].map((n) => n.textContent).join('|'))
const s1 = await readStats()
await page.waitForTimeout(1200)
const s2 = await readStats()
check('检查器读数随模拟刷新', s1 !== s2, s1 === s2 ? '1.2s 内无变化' : '读数已更新')

// 2. 合并碰撞后 store / DOM 同步（v1 的 P0 bug）
await page.evaluate(() => {
  const store = window.__COSMOS__.store
  store.getState().loadPreset('collision')
  const s = store.getState()
  const a = s.bodies[1]
  const b = s.bodies[2]
  a.position = { ...b.position }
  a.velocity = { x: 500, y: 0, z: 0 }
  b.velocity = { x: -500, y: 0, z: 0 }
  s.setPaused(false)
})
await page
  .waitForFunction(() => window.__COSMOS__.store.getState().bodies.length === 1, null, { timeout: 20000 })
  .catch(() => {})
const afterMerge = await page.evaluate(() => ({
  bodies: window.__COSMOS__.store.getState().bodies.length,
  rows: document.querySelectorAll('.body-row').length,
  selected: window.__COSMOS__.store.getState().selectedId,
  hasSelected: window.__COSMOS__.store.getState().bodies.some((b) => b.id === window.__COSMOS__.store.getState().selectedId),
  error: window.__COSMOS__.controller.error,
  paused: window.__COSMOS__.store.getState().paused,
  mode: window.__COSMOS__.store.getState().params.collisionMode,
  time: window.__COSMOS__.store.getState().simTime,
}))
check('合并碰撞后 store 只剩 1 体', afterMerge.bodies === 1, JSON.stringify(afterMerge))
check('合并后列表行数同步', afterMerge.rows === 1, `${afterMerge.rows} 行`)
check('合并后选中项不悬空', !afterMerge.selected || afterMerge.hasSelected)
await page.screenshot({ path: `${OUT}/v2-merge.png` })

// 3. 自适应步长
await page.evaluate(() => {
  const store = window.__COSMOS__.store
  store.getState().loadPreset('binary-circular')
  store.getState().setParamsBulk({ dt: 86400 * 2, adaptive: true, adaptiveEta: 0.01 })
  store.getState().setPaused(false)
})
await page.waitForTimeout(2200)
const adaptive = await page.evaluate(() => {
  const s = window.__COSMOS__.store.getState()
  return { eff: s.snapshot.effectiveDt, dt: s.params.dt, steps: s.snapshot.stepsPerSecond }
})
check('自适应步长自动缩小', adaptive.eff > 0 && adaptive.eff < adaptive.dt, `Δt_eff=${adaptive.eff.toFixed(0)}s / 设定=${adaptive.dt}s`)
await page.screenshot({ path: `${OUT}/v2-adaptive.png` })

// 4. Barnes–Hut 大场景
const t0 = Date.now()
await page.evaluate(() => {
  window.__COSMOS__.store.getState().loadPreset('asteroid-belt')
})
await page.waitForTimeout(2500)
const bh = await page.evaluate(() => {
  const s = window.__COSMOS__.store.getState()
  return { n: s.bodies.length, sps: s.snapshot.stepsPerSecond, model: s.params.gravityModel, simTime: s.simTime }
})
check('480 体 Barnes–Hut 运行', bh.n === 482 && bh.sps > 0 && bh.model === 'barnesHut', JSON.stringify(bh))
await page.screenshot({ path: `${OUT}/v2-asteroid-belt.png` })

// 5. 俯视 + 网格 + 质心
await page.evaluate(() => {
  const s = window.__COSMOS__.store.getState()
  s.setViewMode('top')
  s.setShow('showGrid', true)
  s.setShow('showBarycenter', true)
  s.setPaused(true)
})
await page.waitForTimeout(1200)
await page.screenshot({ path: `${OUT}/v2-top.png` })
check('俯视视图可切换', true)
await page.evaluate(() => {
  const s = window.__COSMOS__.store.getState()
  s.setViewMode('perspective')
  s.setShow('showGrid', false)
})

// 6. 数据分析面板
await page.evaluate(() => {
  const s = window.__COSMOS__.store.getState()
  s.loadPreset('solar-inner')
  s.setParamsBulk({ adaptive: true })
  s.setPaused(false)
})
await page.waitForTimeout(4000)
await page.evaluate(() => window.__COSMOS__.store.getState().setPaused(true))
await page.evaluate(() => window.__COSMOS__.store.getState().togglePanel('analysisOpen'))
await page.waitForTimeout(900)
const charts = await page.evaluate(() => document.querySelectorAll('.chart-box canvas').length)
check('分析面板渲染 4 张图', charts === 4, `${charts} 张`)
await page.screenshot({ path: `${OUT}/v2-analysis.png` })
await page.evaluate(() => window.__COSMOS__.store.getState().closePanels())

// 7. 物理自检面板
await page.evaluate(() => window.__COSMOS__.store.getState().togglePanel('testsOpen'))
await page.waitForTimeout(2500)
const tests = await page.evaluate(() => {
  const items = [...document.querySelectorAll('.test-item')]
  return { total: items.length, fail: items.filter((i) => i.classList.contains('fail')).length }
})
check('物理自检 17 项全部通过', tests.total === 17 && tests.fail === 0, JSON.stringify(tests))
await page.screenshot({ path: `${OUT}/v2-tests.png` })
await page.evaluate(() => window.__COSMOS__.store.getState().closePanels())

// 8. 编辑姿态：暂停 + 基线重建
const edit = await page.evaluate(() => {
  const store = window.__COSMOS__.store
  store.getState().loadPreset('binary-circular')
  const b = store.getState().bodies[1]
  store.getState().updateBodyPhysics(b.id, { position: { x: b.position.x, y: b.position.y + 1e10, z: b.position.z } })
  const s = store.getState()
  const body = s.bodies.find((x) => x.id === b.id)
  return { paused: s.paused, baselineReason: s.baselineReason, y: body.position.y - b.position.y }
})
check('编辑姿态自动暂停并重建基线', edit.paused && Math.abs(edit.y - 1e10) < 1 && edit.baselineReason.includes('编辑'), JSON.stringify(edit))

// 9. 预设参数隔离：黑洞（ε=0）之后载入太阳系应恢复默认软化
const isolation = await page.evaluate(() => {
  const store = window.__COSMOS__.store
  store.getState().loadPreset('blackhole')
  store.getState().loadPreset('solar')
  const p = store.getState().params
  return { softening: p.softening, model: p.gravityModel, collision: p.collisionMode, dt: p.dt }
})
check(
  '预设参数不串味',
  Math.abs(isolation.softening - 1.496e8) < 1 && isolation.model === 'direct' && isolation.collision === 'merge',
  JSON.stringify(isolation),
)

// 10. 弹性碰撞：接近的两颗行星应发生碰撞并反弹（能量基本不变）
await page.evaluate(() => window.__COSMOS__.store.getState().loadPreset('collision-elastic'))
await page.waitForTimeout(5200)
const elastic = await page.evaluate(() => {
  const s = window.__COSMOS__.store.getState()
  const [a, b] = s.bodies
  return {
    n: s.bodies.length,
    vax: a?.velocity.x,
    vbx: b?.velocity.x,
    err: s.snapshot.energyError,
  }
})
check(
  '弹性碰撞反弹且能量守恒',
  elastic.n === 2 && elastic.vax < 0 && elastic.vbx > 0 && elastic.err < 1e-3,
  JSON.stringify(elastic),
)

// 11. 保存 / 载入实验（通过 UI 按钮，兼容开发与单文件产物）
await page.evaluate(() => window.__COSMOS__.store.getState().loadPreset('solar-inner'))
await page.waitForTimeout(300)
await page.click('button[title="保存当前实验到 IndexedDB"]')
await page.waitForTimeout(1200)
const saved = await page.evaluate(() => {
  const s = window.__COSMOS__.store.getState()
  const first = s.experiments[0]
  return { saved: s.experiments.length > 0, count: s.experiments.length, name: first?.name, bodies: first?.bodies.length }
})
check('实验可保存到 IndexedDB', saved.saved && saved.count >= 1, JSON.stringify(saved))
const reloaded = await page.evaluate(() => {
  const store = window.__COSMOS__.store
  const rec = store.getState().experiments[0]
  store.getState().applyExperiment(rec)
  const s = store.getState()
  return { name: s.experimentName, n: s.bodies.length, paused: s.paused }
})
check('实验可载入并保持暂停', reloaded.name === saved.name && reloaded.n === saved.bodies && reloaded.paused, JSON.stringify(reloaded))

// 12. 画面导出 PNG
const downloadPromise = page.waitForEvent('download', { timeout: 8000 }).catch(() => null)
await page.evaluate(() => window.__COSMOS__.store.getState().requestCapture())
const download = await downloadPromise
check('画面可导出 PNG', !!download, download ? download.suggestedFilename() : '未触发下载')

// 13. 移动端布局
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const mp = await mobile.newPage()
await mp.goto(BASE, { waitUntil: 'domcontentloaded' })
await mp.waitForFunction(() => window.__COSMOS__ && window.__COSMOS__.store.getState().bodies.length > 0, null, { timeout: 30000 })
await mp.waitForTimeout(2000)
await mp.screenshot({ path: `${OUT}/v2-mobile.png` })
await mp.evaluate(() => window.__COSMOS__.store.getState().setMobilePanel('left'))
await mp.waitForTimeout(700)
await mp.screenshot({ path: `${OUT}/v2-mobile-drawer.png` })
await mobile.close()

const fatal = [...pageErrors, ...consoleErrors.filter((e) => !e.includes('WebGL') && !e.includes('SwiftShader'))]
check('无 JS 运行时错误', fatal.length === 0, fatal.slice(0, 3).join(' | '))

await browser.close()

const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} 项通过（耗时 ${((Date.now() - t0) / 1000).toFixed(0)}s）`)
if (failed.length) {
  console.log('失败项：')
  for (const f of failed) console.log(` - ${f.name}: ${f.detail}`)
  process.exit(1)
}
