# COSMOS v2 架构说明

> 本文按 v2 源码（`src/`、`app.html`、`vite.config.ts`、`scripts/build-single-file.ps1`）整理。v1 文档中的三积分器、1200 步/帧、HTML 标签等描述已不适用。

## 1. 四层结构

| 层 | 目录 / 文件 | 依赖边界 | 职责 |
| --- | --- | --- | --- |
| 物理内核 | `src/physics/*.ts`、`src/validation/physicsTests.ts` | 不依赖 React / DOM / WebGL；除 `presets.ts` 引用 `src/celestial/presets.ts` 的真实天体数据外，外部依赖只有 `types.ts` 与 `utils/math.ts` | 引力、八叉树、积分器、碰撞、守恒量、时间推进、密切轨道；一律 SI 单位 |
| 状态与调度 | `src/store/useStore.ts`、`src/store/controller.ts` | Zustand + 物理内核 | 持有 `Body[]`；`controller` 是唯一的 `SimulationController` 实例 |
| 表现层 | `src/scenes/*`、`src/components/*` | React 19、R3F 9、Chart.js | 3D 场景与面板；渲染只读物理状态，编辑经 store action |
| 存储 | `src/storage/db.ts`、`src/storage/experiments.ts` | IndexedDB，失败回退 localStorage | 实验记录（记录 `schemaVersion=2`）的保存、读取、导入导出与逐字段校验 |

物理层可在 Node 中直接运行：`src/physics/physics.test.ts` 经 `src/validation/physicsTests.ts` 调用内核（仅额外引用 `store/controller.ts` 的 `DEFAULT_PARAMS`），不触碰 DOM/WebGL，17 项自检因此能被 vitest 复用。

## 2. 数据流

```text
rAF（PhysicsLoop）
  dt = min(帧间隔, 0.12 s)
  controller.advance(bodies, dt, speed)
    accumulator += speed(天/秒) × 86400 × dt
    while accumulator ≥ dt_eff && steps < maxStepsPerFrame:
      stepOnce(): 积分器就地改 body
                  → resolveCollisions（可能 splice）
                  → 非有限状态检查
                  → 每 trailEvery 步写轨迹，每 sampleEvery 步采样
      accumulator -= 实际 dt_eff
      超过 stepBudgetMs 立即跳出（throttled）
  drainEvents() → syncStructures()（仅结构变化）
  0.1 s → setSnapshot（10 Hz，写入 Zustand store）；分析面板打开时 0.35 s 附带 metrics
```

`Body.position / velocity / acceleration` 是可变对象：引擎原地写入，`BodyMesh`、`Trails` 在 `useFrame` 中直接读 `body.position * M_TO_SCENE`（`M_TO_SCENE = 34 / AU`），不触发 React 重渲染。UI 面板只在快照更新（10 Hz）或结构变化时重算，消费 `snapshot`（K、U、E、P、L、有效步长、步/秒、throttled）、`metrics` 与选中的 `Body`。

## 3. 关键不变量

1. **数组引用只在结构变化时替换。** 合并碰撞 `splice` 后 `structureVersion` 自增；`PhysicsLoop` 调 `syncStructures()` 换新数组、`bodiesVersion++`，并把 `selectedId/focusedId` 从被吞并方重映射到保留方。
2. **`isStatic` 天体永不积分。** 四种积分器都跳过它们；碰撞求解按 `1/m = 0` 处理。
3. **能量基线可审计。** `rebaseline()` 记录 `E0`、`baselineAt`、`baselineReason`；力律变化（`softening`、`gravityModel`、`theta`）、增删/编辑天体、合并/非弹性碰撞、清空历史、载入实验都会重建，改 `dt`、积分器或完全弹性碰撞（e≈1）不会。
4. **累加器按实际步长扣减。** 自适应缩小步长后同帧需要更多步；积压超过 `max(86400, 8·dt)` 时直接丢弃，避免“越算越落后”的死亡螺旋。
5. **UI 不直接改姿态。** 唯一入口是 `updateBodyPhysics()`：提交后暂停、清该天体轨迹、`captureInitial`、重建基线。检查器实时读数依赖 `uiTick`（10 Hz）重算，而不是被就地修改的引用。

## 4. 自适应步长与每帧预算

直接求和时，`ForceEval` 带回最近两体间距与最小动力学时间；`computeEffectiveDt()` 取 `τ = √(d³/(G(m₁+m₂)))`，实际步长 `dt_eff = min(dt, η·τ)`，下限 `dt × 1e-4`。Barnes–Hut 模式没有逐对距离（`minPairTimescale = −1`），退化为 `η·√(s/a_max)`，其中 `s = ε`，`ε = 0` 时取 `AU × 1e-3`。`η` 在引擎内 clamp 到 `[0.001, 0.5]`，界面滑杆为 0.002–0.2；每接受一步后用新诊断量重算。

`advance()` 的预算是双保险：`stepBudgetMs` 默认 12 ms（下限 2），`maxStepsPerFrame` 默认 4000（下限 1）。每步结束检查 `performance.now()`，超预算即停止推进并置 `throttled = true`，底部栏显示“预算·受限”，而不是静默丢时间。`stepsPerSecond` 用 800 ms 窗口统计。

## 5. 碰撞与结构变化同步

`stepOnce()` 在积分之后调用 `resolveCollisions()`；合并会就地 `splice`，因此引擎把“结构变了”作为显式事件传递：

1. `applyCollisions()`：`structureVersion++`，记录 `lastStructureChange`（`from → to`、`removed`），删除双方的 `trails` 与 `bodySeries`，随后 `rebaseline(bodies, '非弹性碰撞后重建基线')`。
2. `PhysicsLoop` 每帧 `drainEvents()`；有事件就调用 store 的 `syncStructures()`。
3. `syncStructures()`：消费结构变更 → 重映射选中项 → `controller.sync(bodies)`（清理已消失 ID）→ `set({ bodies: [...], bodiesVersion + 1, snapshot, baselineAt, baselineReason })`。

合并体保留较大天体的 `id/name/color/seed`，取质心位置与动量守恒速度，半径按等密度体积守恒 `r = ∛(r₁³+r₂³)`，类型优先级为黑洞 > 恒星 > 较大者类型；只有双方都 `isStatic` 时结果才固定。只有真正改变数组结构的合并碰撞才会触发 `bodiesVersion++` 与一次 O(N) 数组复制；弹性/完全非弹性碰撞只记录事件并（在耗散时）重建基线。

## 6. 标签为什么从 HTML 换成 Sprite

v1 的 GLM 版本使用 drei 的 `<Html>`：每个标签一个独立 DOM 根，70+ 天体时既有逐帧 CSS transform 与 React 更新开销，也在 React 19 下触发 “Attempted to synchronously unmount a root” 的卸载顺序警告。v2 统一改为 `src/scenes/LabelSprite.tsx` 的 Canvas 2D 生成名称纹理 + `THREE.Sprite`：标签始终留在 WebGL 管线内，`sizeAttenuation=false`、`depthTest=false`、`renderOrder=20`，不参与 DOM 布局；纹理在组件卸载时 `dispose()`。贴图内容包含背板、颜色圆点、名称与类型，选中态描边加粗。

## 7. 构建与部署入口

源码入口是 **`app.html`**（Vite 的 `rollupOptions.input`，开发服务器直接打开 `/app.html`）。仓库根 **`index.html` 是发布产物**，由 `scripts/build-single-file.ps1` 生成，避免构建结果覆盖源码入口：

```text
npm run build（tsc --noEmit && vite build）→ dist/app.html + dist/assets/*
scripts/build-single-file.ps1:
  内联所有 <link rel="stylesheet"> 与入口 <script type="module">
  转义 </script，UTF-8 无 BOM 写根 index.html
  断言不再存在 src="/assets/" 或 href="/assets/"
```

当前产物 1,671,236 字节（约 1.59 MB），无外部 JS/CSS/贴图请求，可直接放到 GitHub Pages 的 `main` / 根目录。构建目标 `es2022`，`sourcemap: false`，`chunkSizeWarningLimit: 4000`。

## 8. 状态字段

| 分组 | 字段 |
| --- | --- |
| 模拟 | `bodies`、`bodiesVersion`、`paused`、`speed`、`params`、`simTime`、`snapshot`、`metrics`、`metricsTick`、`uiTick` |
| 选择与视图 | `selectedId`、`focusedId`、`viewMode`、`showTrails/Orbits/Labels/Vectors/Grid/Barycenter` |
| 实验元数据 | `mode`、`experimentName`、`dirty`、`currentExperimentId`、`currentCreatedAt`、`experiments`、`baselineAt`、`baselineReason` |
| UI 与错误 | `leftTab`、`rightTab`、七个弹层开关、`mobilePanel`、`fitRequest`、`captureRequest`、`toasts`、`simError`、`simWarning` |

`params` 默认值（`src/store/controller.ts`）：`dt=3600 s`、`integrator='verlet'`、`softening=1.496e8 m`、`collisionMode='merge'`、`restitution=1`、`collisionThreshold=0.9`、`adaptive=false`、`adaptiveEta=0.02`、`gravityModel='direct'`、`theta=0.5`、`maxStepsPerFrame=4000`、`stepBudgetMs=12`、`trailLength=420`、`trailEvery=2`、`sampleEvery=20`。

`snapshot` 字段：`K`、`U`、`E`、`Px/Py/Pz`、`Lx/Ly/Lz`、`energyError`、`energyDrift`、`E0`、`bodyCount`、`effectiveDt`、`stepsLastFrame`、`stepsPerSecond`、`throttled`。

## 9. 性能要点

- 直接求和每步 `N(N−1)/2` 对；73 体为 2628 对。Verlet/Leapfrog 每步两次力计算，RK4 四次。Barnes–Hut 在天体数 ≥ 24 时启用，小场景自动退回直接求和。
- 采样本身是 O(N²) 的精确势能求和（每 `sampleEvery` 步一次），与力模型无关；BH 场景下这部分仍是精确值。
- `metrics` 上限 2400 点、`bodySeries` 上限 1600 点，超出后隔点抽稀；保存时只带最近 2000 个采样。
- 轨迹默认 420 点（存 1260 个 float），GPU 端 `MAX_POINTS=640`；天体数 > 40 时跳过小行星尾迹。
- 恒星点光源固定 4 盏，每帧只移动位置与强度，避免增删灯光导致着色器重编译。
- UI 快照 10 Hz、图表约 3 Hz；`dpr=[1,2]`；`preserveDrawingBuffer` 仅用于 PNG 截图；不启用 StrictMode，避免 Canvas 与物理循环双挂载。
- 无 Worker、无 GPU 计算：全部在主线程，靠每帧预算控制卡顿。

## 10. 与 v1 的差异

| 项目 | v1 | v2 |
| --- | --- | --- |
| 入口 | 根 `index.html` 兼作源码/产物 | `app.html` 源码 + 脚本生成的根 `index.html` 单文件 |
| 积分器 | 3 种 | 4 种（新增 RK4） |
| 引力 | 仅 O(N²) | 新增 Barnes–Hut 八叉树（θ 可调） |
| 步长 | 固定 Δt，满 1200 步丢累加器 | 自适应步长 + 12 ms 预算 + 4000 步上限 + 积压上限 |
| 碰撞 | 合并 / 弹性（e 固定 1） | 关闭 / 合并 / 非弹性保留两体 / 弹性（e 可调）+ 判定阈值 |
| 标签 | GLM 版 drei `<Html>` | Canvas 纹理 + Sprite |
| 能量误差 | 相对 E₀，重建不留痕 | 基线审计（时刻、原因、手动重建） |
| 结构同步 | 合并后 store 出现幽灵天体 | `structureVersion` + `syncStructures()` 显式同步 |
| 检查器与预设 | 读数冻结、预设参数串味 | `uiTick` 10 Hz 重算；`loadPreset` 以 `DEFAULT_PARAMS` 为基准 |
| 自检 / 预设 | A–G 10 项 / 10 个 | A–N 17 项 / 12 个 |
| 实验记录 | 无版本、校验弱 | `schemaVersion=2`、逐字段校验、恢复初始条件与时间序列 |
