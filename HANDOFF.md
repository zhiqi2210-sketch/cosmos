# HANDOFF · COSMOS v2

> 给后续开发者（人或 AI）的交接文件。读完约 5 分钟，可定位任意模块。
> 最后更新：2026-11-30 · v2.0.0

---

## 0. 一句话现状

COSMOS v2 已把仓库里两个 v1 实现（GLM-5.4 / Kimi K3.1 Pro）合并为一个工程并发布：
物理内核沿用 GLM 线并新增自适应步长、Barnes–Hut、RK4；交互层移植 Kimi 的姿态编辑、失稳保护、导入校验与实验对比。
类型检查通过、18/18 单测通过、17/17 物理自检通过、浏览器验收 17/17 + 边界 10/10 通过。

---

## 1. 快速启动

```bash
npm install
npm run dev          # http://127.0.0.1:5173/app.html
npm test             # Vitest：17 项物理自检 + 用例覆盖
npm run typecheck
npm run build        # 生产构建 → dist/app.html
npm run preview      # 预览 dist
```

源码入口是 **`app.html`**；根 `index.html` 是发布产物，不要手改。

发布：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-single-file.ps1
git add index.html; git commit -m "chore: rebuild single-file bundle"; git push
```

---

## 2. 目录与职责

```
src/
├── physics/              ★ 物理内核（零 React / 零 DOM）
│   ├── constants.ts      G / AU / M☉ / R☉ / c / visualRadius / 单位换算
│   ├── gravity.ts        直接求和 + ForceEval 诊断 + 统一力入口
│   ├── barnesHut.ts      八叉树（θ 张开角、单极近似、自作用规避）
│   ├── integrators.ts    Verlet / Leapfrog / RK4 / Semi-implicit Euler
│   ├── collisions.ts     merge / inelastic / elastic + 固定天体
│   ├── conservation.ts   K/U/E/P/L、逐体能量、快照
│   ├── engine.ts         SimulationController：推进、自适应、预算、事件、采样、基线
│   ├── orbit.ts          密切轨道根数
│   ├── presets.ts        12 个实验 + 参数化构造（binary/triple/belt/elastic）
│   └── physics.test.ts   Vitest
├── validation/physicsTests.ts  A–N 共 17 项自检（UI 与测试共用）
├── store/
│   ├── useStore.ts       Zustand 状态与全部 action
│   └── controller.ts     DEFAULT_PARAMS / normalizeParams / 控制器单例
├── storage/              IndexedDB（回退 localStorage）+ schema v2 校验
├── scenes/               R3F：UniverseCanvas / BodyMesh / LabelSprite / Trails / Orbits / Vectors / CameraRig / AccretionDisk / WorldOverlays
├── components/           TopBar / LeftPanel / RightPanel / BottomBar / AnalysisPanel / ExperimentManager / Dialogs / PhysicsLoop / Toasts / ui
├── utils/                format / download / math / devFlags
├── styles/global.css     设计系统 + v2 增补（响应式）
└── main.tsx              挂载 + __COSMOS__ 调试入口
```

---

## 3. 必须知道的 12 条约定

1. **物理层只用 SI 单位**，显示层换算（`utils/format.ts`）。
2. **Body 被引擎就地 mutate**；渲染在 `useFrame` 里直读 `body.position`。
3. **UI 快照 10 Hz**（`setSnapshot`）；图表数据约 3 Hz（分析面板打开时）。
4. **`bodiesVersion`** 在载入预设/增删/姿态编辑时自增，用于触发依赖天体数组的 effect。
5. **合并碰撞会 splice 天体数组**：引擎置 `structureVersion/lastStructureChange`，`PhysicsLoop` 调用 `syncStructures()` 换新数组引用（不要重复 consume！）。
6. **能量基线 E₀** 在载入实验、编辑姿态、非弹性碰撞、改变力律（ε/求解器/θ）后重建；`baselineAt/baselineReason` 记录原因。
7. **自适应步长**由 `computeEffectiveDt()` 计算：η·√(d³/(G(m₁+m₂))) 与 Δt 取小；无逐对距离时退化为 √(ε/a_max)。
8. **每帧计算预算** `stepBudgetMs` 默认 12 ms；超预算 `snapshot.throttled = true`，UI 显示「预算/受限」。
9. **预设参数以 DEFAULT_PARAMS 为基准**，避免上一个实验的 ε/碰撞/BH 设置串味。
10. **物理循环独立于 Canvas**（`PhysicsLoop.tsx`），WebGL 挂了也能算。
11. **标签是 Sprite**（`LabelSprite.tsx`），不要改回 drei `<Html>`：70+ 标签会带来 DOM 逐帧开销与 React 19 卸载警告。
12. **调试入口**：`window.__COSMOS__ = { controller, store }`（`main.tsx`）。

---

## 4. 验收通道

### 4.1 单测与自检

```bash
npx vitest run     # 18 tests
```

### 4.2 真实浏览器（推荐）

```bash
# 先启动 dev 或静态服务器（单文件可用 python -m http.server）
npm run dev
node scripts/qa.mjs                                  # 17 项主验收
node scripts/qa-edge.mjs                             # 10 项边界验收
node scripts/qa.mjs http://127.0.0.1:5199/index.html # 对单文件产物验收
```

脚本使用 `playwright-core` + 本机 Edge（`channel: 'msedge'`）+ SwiftShader，不需要下载浏览器。
截图输出到 `.qa/`（已 gitignore）。

### 4.3 URL 深链

| 参数 | 作用 | 示例 |
| --- | --- | --- |
| `preset` | 载入预设 | `?preset=blackhole` |
| `focus` | 聚焦天体名称 | `?focus=地球` |
| `paused` | 启动即暂停 | `?paused=1` |
| `analysis` | 打开分析面板 | `?analysis=1` |
| `view` | 俯视视图 | `?view=top` |

### 4.4 控制台

```js
const { controller, store } = window.__COSMOS__
controller.time; controller.steps; controller.error; controller.effectiveDt
store.getState().snapshot; store.getState().params
```

---

## 5. v2 已修复的问题（勿重复排查）

| 问题 | 根因 | 修复位置 |
| --- | --- | --- |
| 检查器读数冻结 | memo 依赖被 mutate 的 body | `RightPanel.tsx`（依赖 uiTick） |
| 合并后幽灵天体 / 列表不同步 | 就地 splice 无引用更新 | `engine.ts` + `PhysicsLoop.tsx` + `useStore.syncStructures` |
| 实验载入丢初态/时间序列 | applyExperiment 只传 bodies | `useStore.applyExperiment` |
| 质量/半径输入不可用 | 受控 exponential | `LeftPanel.tsx` / `NumberField` |
| 改软化后 ΔE 跳变 | 不重建基线 | `setParam` + `rebaseline` |
| 主天体被画密切轨道 | primary 判定 | `Orbits.tsx` 跳过 |
| 恢复系数无入口 | 写死 e=1 | 参数 + 两个面板滑杆 |
| 分析误差基线取切片首点 | slice[0] | 以 snapshot.E0 为基线 |
| 导入无校验 | 仅检查数组 | `storage/experiments.ts` |
| 预设参数串味 | 以当前 params 合并 | `loadPreset` 以 DEFAULT_PARAMS 为基准 |
| 大步长攒不够一步 | 积压阈值过小 | `engine.advance` 的 backlogLimit |
| NaN 坐标触发错误合并 | 比较 NaN 恒 false | `collisions.ts` 有限性守卫 |
| 70+ Html 标签开销/警告 | drei Html 多 React 根 | `LabelSprite.tsx` |

---

## 6. 待办（按优先级）

### P0
- [ ] 真实 GPU 浏览器逐项交互回归（创建/聚焦/暂停/单步/保存/载入/CSV/移动端手势）
- [ ] 480 体场景在低端设备上的帧率基线（BH 已有，但仍单线程）

### P1
- [ ] 误差控制器（步长自适应改为基于局部误差估计，而非仅动力学时间）
- [ ] 连续碰撞检测（扫掠球）与高速穿透告警
- [ ] Web Worker 物理线程 / 可视化与计算解耦
- [ ] 真实贴图选项（NASA Blue Marble）与纹理缓存淘汰

### P2
- [ ] i18n（中/英）
- [ ] 代码分割：Chart.js 与后期特效动态 import
- [ ] 移动端真机测试（iOS Safari / Android Chrome）
- [ ] 实验云同步（对象存储 / 飞书多维表格）
- [ ] Schwarzschild 测地线模块（区别于视觉透镜）

---

## 7. 关键数值（改代码前先看）

| 常量 | 值 | 位置 |
| --- | --- | --- |
| `G` | 6.6743e-11 | `physics/constants.ts` |
| `AU` | 1.495978707e11 m | 同上 |
| `AU_TO_SCENE` | 34 | 同上 |
| `DEFAULT_DT` | 3600 s | 同上 |
| `DEFAULT_SOFTENING` | 1.496e8 m | 同上 |
| `stepBudgetMs` | 12 | `store/controller.ts` |
| `maxStepsPerFrame` | 4000 | 同上 |
| `sampleEvery` | 20 步 | 同上 |
| `trailLength` | 420 点 | 同上 |
| BH 阈值 | ≥24 体 | `physics/gravity.ts` |
| 快照频率 | 10 Hz | `components/PhysicsLoop.tsx` |

预设相机距离：solar 270、solar-inner 190、binary 62（逃逸 90）、lagrange 120、figure8 120、chaotic 140、collision 130、blackhole 70、asteroid-belt 330、collision-elastic 34。

---

## 8. 文档地图

| 想了解 | 看 |
| --- | --- |
| 两版怎么合并、修了什么 | `docs/MERGE.md` |
| 架构与数据流 | `docs/ARCHITECTURE.md` |
| 公式与数值方法 | `docs/PHYSICS.md` |
| 实测数字与复现 | `docs/TEST_REPORT.md` |
| 限制与后续 | `docs/KNOWN_ISSUES.md` |
| 使用说明 | `README.md` |
| v1 原貌 | `legacy/`、`glm-5.4/`、`kimi-k3.1-pro/` |
