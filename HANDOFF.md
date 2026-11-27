# HANDOFF · COSMOS 交接文件

> 本文件供后续开发者（人或 AI）快速接手。读完本文件约 3 分钟，即可定位任意模块。
> 最后更新：2026-11-27

---

## 0. 一句话现状

COSMOS v1.0 **功能已完整交付**：真实 N 体物理引擎、10 个实验预设、3D 场景、数据分析、IndexedDB 实验库、物理自检面板、完整文档。类型检查通过、构建通过、10/10 物理自检通过。剩余工作主要是**真实 GPU 环境的交互回归**与**性能/精度扩展**。

---

## 1. 快速启动

```bash
cd /home/user/Doubao/chats/38456860420781570/cosmos
npm install
npm run dev          # http://localhost:5173
```

常用命令：

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 开发服务器（Vite 8，host 0.0.0.0，strictPort） |
| `npm run build` | 生产构建 → `dist/` |
| `npm run preview` | 预览构建产物 |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | `vitest run`（11 项） |

> 注意：vitest 5 已移除 `--reporter=basic`，使用默认 reporter 或 `--reporter=verbose`。

---

## 2. 目录与职责（背下来）

```
src/
├── physics/          ★ 物理内核（零 React / 零 DOM 依赖）
│   ├── constants.ts      G / AU / M☉ / R☉ / AU_TO_SCENE / visualRadius
│   ├── gravity.ts        引力加速度（对称化，保证牛顿第三定律）
│   ├── integrators.ts    verlet / leapfrog / euler
│   ├── collisions.ts     merge / elastic
│   ├── conservation.ts   K / U / E / P / L
│   ├── engine.ts         SimulationController（时间推进、事件、采样、轨迹）
│   ├── orbit.ts          密切轨道根数
│   ├── presets.ts        10 个实验 + SYSTEM_PRESETS
│   └── physics.test.ts   自检 A–G
├── celestial/presets.ts   真实行星数据（质量/半径/半长轴）
├── validation/physicsTests.ts  自检用例（UI 面板调用）
├── store/
│   ├── useStore.ts        Zustand 全局状态
│   └── controller.ts      控制器单例 + DEFAULT_PARAMS
├── storage/               IndexedDB（回退 localStorage）+ 实验记录
├── scenes/                R3F 场景（见下表）
├── components/            UI 面板
└── utils/                 format / download / math / devFlags
```

### 场景组件

| 文件 | 职责 | 调参入口 |
| --- | --- | --- |
| `UniverseCanvas.tsx` | Canvas + 相机 + 后期 | Bloom 阈值/强度、Vignette、Noise |
| `SkyDome.tsx` | 星云/银河带 Shader | 星云权重、银河带亮度、尘埃 |
| `BodyMesh.tsx` | 天体球体/纹理/辉光/黑洞/选中环 | 恒星视觉半径倍数、远点尺寸、光子环 |
| `AccretionDisk.tsx` | 吸积盘 Shader | 内外半径、亮度、噪声频率 |
| `Trails.tsx` / `Orbits.tsx` / `Vectors.tsx` | 轨迹/轨道/矢量 | 线宽、透明度、虚线间隔 |
| `CameraRig.tsx` | 轨道控制 + 聚焦 + 适配 | 聚焦距离 `vr*9`、缓动时长 |
| `textures.ts` | 程序化纹理 | 各类天体纹理生成 |
| `SimulationDriver.tsx` | 仅剩恒星点光源 | 光源数量/强度 |

---

## 3. 必须知道的 8 条约定

1. **物理层只用 SI 单位**。显示层才做换算（`utils/format.ts`）。
2. **Body 被引擎就地 mutate**，不要在渲染循环里用 React state 承载位置。
3. **R3F 组件在 `useFrame` 里直读 `body.position`**，绕过 React。
4. **UI 快照 10 Hz**（`setSnapshot`），图表数据约 3 Hz（分析面板打开时）。
5. **`bodiesVersion`** 在载入预设/增删天体时自增，用于触发依赖天体数组的 effect。
6. **场景比例**：`1 AU = 34` 单位；半径经 `visualRadius()` 非线性压缩，**非真实比例**。
7. **物理循环独立于 Canvas**（`components/PhysicsLoop.tsx`），WebGL 挂了也能算。
8. **调试入口**：`window.__COSMOS__ = { controller, store }`（`main.tsx` 中注册）。

---

## 4. 调试与验收技巧

### 4.1 无头截图（推荐，唯一能跑 WebGL 的验收通道）

```bash
chromium --headless=new --no-sandbox --disable-dev-shm-usage \
  --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist \
  --user-data-dir=/tmp/chrome-prof --window-size=1600,900 \
  --virtual-time-budget=12000 --screenshot=/tmp/shot.png \
  "http://127.0.0.1:5173/?preset=solar&v=$RANDOM"
```

- **豆包浏览器会话无 WebGL**，只能验证 UI 与物理逻辑，不能用于 3D 验收。
- 修改 Shader 后截图字节完全相同时，先怀疑 **GLSL 编译错误**（`n2` 未定义曾导致整块吸积盘消失），去 Vite 日志或浏览器控制台看 `THREE.WebGLProgram` 报错。

### 4.2 URL 深链参数

| 参数 | 作用 | 示例 |
| --- | --- | --- |
| `preset` | 载入预设（key 见 `SYSTEM_PRESETS`） | `?preset=blackhole` |
| `focus` | 聚焦天体（按名称，瞬间到位） | `?focus=地球` |
| `paused` | 启动即暂停 | `?paused=1` |
| `analysis` | 启动即打开分析面板 | `?analysis=1` |
| `v` | 破缓存（可选） | `?v=123` |

### 4.3 控制台快速验证

```js
const { controller, store } = window.__COSMOS__
controller.time        // 模拟时间（秒）
controller.metrics.length
store.getState().bodies.length
```

---

## 5. 本次迭代已修复的问题（勿重复排查）

| 问题 | 根因 | 修复位置 |
| --- | --- | --- |
| 合并碰撞 `bodies[-1]` | splice 后 indexOf | `collisions.ts` |
| 列表被小行星淹没 | 未折叠 | `LeftPanel.tsx` |
| 质量/半径显示 SI 原值 | 无单位换算 | `ui.tsx` 的 `scale` |
| 太阳密切轨道无意义 | 相对次重天体解算 | `RightPanel.tsx` |
| 倾角恒 90° | 法线取错轴 | `orbit.ts` |
| 预设缺天王/海王 | `!opts.outer` 逻辑反了 | `presets.ts` |
| 轨道逆行（倾角 180°） | 速度方向 | `celestial/presets.ts`、`LeftPanel.tsx` |
| 图表空白 | `parsing:false` 需 `{x,y}` | `AnalysisPanel.tsx` |
| 双轴刻度难看 | y1 缺 `type:'linear'` | `AnalysisPanel.tsx` |
| 无 WebGL 时物理停摆 | 循环挂在 `useFrame` | `PhysicsLoop.tsx` |
| 吸积盘过曝/过暗 | Shader 亮度与噪声 | `AccretionDisk.tsx` |
| 光子环在赤道面 | 用 torus 而非像平面 | `BodyMesh.tsx` |
| 天空过亮 | 星云权重过高 | `SkyDome.tsx` |

---

## 6. 待办（按优先级）

### P0
- [ ] **真实 GPU 浏览器交互回归**：创建/聚焦/暂停/单步/保存/载入/CSV 导出/移动端手势
- [ ] **性能基线**：73 体在 60 FPS 下的实际步数/帧；若低于预期，考虑 Barnes-Hut

### P1
- [ ] 自适应时间步长（近距离交会时自动减小 Δt）
- [ ] 部分弹性碰撞（恢复系数 e）
- [ ] 黑洞引力透镜的屏幕空间扭曲（`useLensing` 钩子已就绪）
- [ ] 真实贴图选项（NASA Blue Marble）

### P2
- [ ] i18n（中/英）
- [ ] 实验云同步（飞书多维表格 / 对象存储）
- [ ] 移动端真机测试（iOS Safari / Android Chrome）
- [ ] 代码分割：Chart.js 与后期特效动态 import（当前 JS 1.6 MB）

---

## 7. 关键数值（改代码前先看）

| 常量 | 值 | 位置 |
| --- | --- | --- |
| `G` | 6.6743e-11 | `constants.ts` |
| `AU` | 1.495978707e11 m | 同上 |
| `AU_TO_SCENE` | 34 | 同上 |
| `DEFAULT_DT` | 3600 s | `controller.ts` |
| `DEFAULT_SOFTENING` | 1.496e8 m（≈0.001 AU） | 同上 |
| `maxStepsPerFrame` | 1200 | 同上 |
| `sampleEvery` | 20 步 | 同上 |
| `trailLength` | 420 点 | 同上 |
| Bloom | threshold 0.86 / intensity 1.1 | `UniverseCanvas.tsx` |

预设相机距离：solar 270、solar-inner 190、binary 62（逃逸 90）、lagrange 120、figure8 120、chaotic 140、collision 130、blackhole 70。

---

## 8. 文档地图

| 想了解 | 看 |
| --- | --- |
| 怎么用、有什么功能 | `README.md` |
| 代码怎么组织、为什么这么设计 | `docs/ARCHITECTURE.md` |
| 公式与数值方法 | `docs/PHYSICS.md` |
| 测试跑成什么样、怎么复现 | `docs/TEST_REPORT.md` |
| 哪里还不行、怎么改 | `docs/KNOWN_ISSUES.md` |
| 接手开发、从哪改起 | 本文件 |
