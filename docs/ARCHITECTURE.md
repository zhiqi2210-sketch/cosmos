# COSMOS 架构说明

## 1. 设计目标

1. **物理正确性优先**：物理内核不依赖任何渲染库，可以在 Node 中单独运行与测试。
2. **实时交互**：修改参数立即生效，不需要重启模拟。
3. **可解释**：所有面板上的数字都能追溯到引擎的某个计算环节，没有"装饰性假数据"。
4. **可维护**：分层清晰，新增积分器/碰撞模型/预设不需要改动 UI。

---

## 2. 分层结构

```
┌──────────────────────────────────────────────────────────┐
│  表现层  React 19 + R3F 9 + drei + postprocessing         │
│  scenes/*  components/*  styles/global.css               │
│  只读物理状态；按 AU_TO_SCENE 缩放后绘制                   │
└───────────────────────┬──────────────────────────────────┘
                        │ 读取 position / velocity / trail / metrics
┌───────────────────────▼──────────────────────────────────┐
│  状态层  Zustand store + SimulationController 单例         │
│  store/useStore.ts   store/controller.ts                 │
│  Body 对象由 store 持有，引擎就地 mutate，React 不逐帧重渲染  │
└───────────────────────┬──────────────────────────────────┘
                        │ 纯函数调用（SI 单位）
┌───────────────────────▼──────────────────────────────────┐
│  物理层  src/physics/*   （零 DOM / 零 React 依赖）         │
│  gravity → integrators → collisions → conservation        │
│  engine（时间推进、事件、采样、轨迹）  orbit（密切根数）      │
└──────────────────────────────────────────────────────────┘
```

### 关键点：为什么用「就地 mutate + 每帧直读」

如果每个积分步都生成新的 Body 数组并触发 React 状态更新，73 个天体 × 每秒 1200 步会瞬间压垮 React 调度器。因此：

- `Body.position / velocity / acceleration` 是可变对象，由引擎直接写入。
- R3F 组件在 `useFrame` 里直接读取 `body.position` 更新 Mesh，**绕过 React 渲染**。
- 只有 UI 需要的聚合值（能量、动量、轨道根数）通过 `setSnapshot` 以 10 Hz 推送给 store；图表数据在分析面板打开时以约 3 Hz 推送。
- `bodiesVersion` 在载入预设/增删天体时自增，用于让依赖天体数组的组件重新同步。

---

## 3. 数据流

### 3.1 主循环（PhysicsLoop）

`src/components/PhysicsLoop.tsx` 独立于 Canvas 挂载，使用 `requestAnimationFrame`：

```
每一帧:
  dt = min(真实帧间隔, 0.12s)
  if (!paused) controller.advance(bodies, dt, speed)
      ├─ 累加器 += speed * 86400 * dt   （speed 单位：天/秒）
      ├─ while (累加器 >= Δt && steps < maxStepsPerFrame)
      │     stepOnce():
      │       积分器推进 → 碰撞检测 → 时间累加
      │       每 trailEvery 步推轨迹
      │       每 sampleEvery 步采样守恒量
      └─ 超过 maxSteps 时丢弃累加器（防止"死亡螺旋"）
  排空碰撞事件 → Toast 提示
  每 0.1s 推送 UI 快照
  分析面板打开时每 0.35s 推送 metrics
```

**为什么物理循环不放在 R3F 的 `useFrame` 里**：WebGL 初始化失败时 Canvas 不会挂载，物理也会随之停止。独立挂载后，即使 3D 场景不可用，N 体计算、图表与导出仍然工作。

### 3.2 状态管理

`src/store/useStore.ts` 保存：

- `bodies: Body[]`（引擎就地修改）
- `params`（Δt、积分器、软化、碰撞模式、轨迹长度、最大步数）
- `paused / speed / simTime`
- 视图开关（轨迹、轨道、标签、矢量、网格）
- `snapshot`（10 Hz 聚合量）与 `metrics`（图表序列）
- 面板开合状态、选中/聚焦天体、实验元数据

`bumpUi()` 用于强制刷新依赖 `uiTick` 的组件（例如检查器里的只读数值）。

### 3.3 持久化

`src/storage/db.ts`：IndexedDB（`cosmos-db` / `experiments` 表）。若 `indexedDB` 不可用或打开失败，自动回退到 localStorage 的 JSON 序列化。

保存的实验记录包含：天体快照、初始天体、参数、速度、模拟时间、最近 800 个 metrics 采样。导出为 `.cosmos.json`，可在其他设备导入复现。

---

## 4. 渲染管线

### 4.1 坐标与尺度

| 量 | 换算 | 说明 |
| --- | --- | --- |
| 距离 | `1 AU = 34` 场景单位 | `AU_TO_SCENE` |
| 半径 | `visualRadius(r)` 非线性压缩 | 保证行星可见，**非真实比例** |
| 恒星视觉半径 | `visualRadius(r) × 2.4` | 增强存在感 |
| 黑洞 | `max(0.4, r_s × AU_TO_SCENE/AU)` | 史瓦西半径 |

### 4.2 场景组件

| 组件 | 职责 |
| --- | --- |
| `UniverseCanvas` | Canvas、相机、控制器、后期特效、错误边界 |
| `SkyDome` | 程序化星云 + 银河带 + 尘埃暗带（自定义 Shader，含引力透镜近似项） |
| `StarPoints` | 7000 颗背景恒星（Points + 顶点色） |
| `BodyMesh` | 天体球体、程序化纹理、大气、行星环、恒星辉光、黑洞视界与光子环、选中环、HTML 标签 |
| `AccretionDisk` | 黑洞吸积盘（自定义 Shader：径向温度梯度 + 开普勒剪切噪声） |
| `Trails` | 轨迹尾迹（`THREE.Line` + 动态 BufferAttribute） |
| `Orbits` | 密切轨道虚线 |
| `Vectors` | 速度/加速度箭头（ArrowHelper，复用以避免每帧分配） |
| `CameraRig` | OrbitControls + 聚焦缓动 + 适配视图 + 跟随 |
| `SimulationDriver` | 恒星点光源（物理循环已迁出） |

### 4.3 纹理

`src/scenes/textures.ts` 用 Canvas 2D 程序化生成：恒星（径向渐变 + 颗粒噪点）、地球（大陆/海洋/云）、岩石行星（陨石坑噪声）、气态巨行星（条带 + 大红斑）、冰巨星、土星环、辉光贴图。全部缓存复用，无外部资源请求。

### 4.4 后期

`@react-three/postprocessing`：Bloom（阈值 0.86）、Vignette、Noise（SOFT_LIGHT，0.07）。色调映射为 ACESFilmic。

---

## 5. 关键设计决策

| 决策 | 原因 |
| --- | --- |
| 物理层零依赖 | 可在 Node 中跑测试、可复用到其他渲染器、避免循环依赖 |
| 固定 Δt + 累加器 | 时间步长与帧率解耦，保证数值稳定性与可复现性 |
| 软化参数可调 | 用户可观察 ε 对近距离轨道的影响；ε=0 仍可运行但可能数值发散 |
| 碰撞后合并并保留体积 | 质量守恒 + 体积守恒（半径按 \(r=(r_1^3+r_2^3)^{1/3}\)），物理上合理 |
| 天体列表按质量排序 | 教学场景下"最重要的天体在前"比字典序更有用 |
| 小行星默认折叠 | 64 颗小行星会淹没列表，折叠后主行星一目了然 |
| URL 深链参数 | 便于分享实验状态，也便于自动化截图验收 |

---

## 6. 扩展指南

**新增积分器**：在 `integrators.ts` 中实现 `(bodies, dt, G, eps) => void`，注册到 `INTEGRATORS`，并在设置面板的选项里加一项。

**新增碰撞模型**：在 `collisions.ts` 的 `resolveCollisions` 中按 `mode` 分支处理，返回 `CollisionEvent[]`。

**新增实验预设**：在 `presets.ts` 的 `SYSTEM_PRESETS` 中追加 `{ key, name, description, mode, bodies, speed, dt, viewDistance }`。

**新增分析图表**：在 `AnalysisPanel.tsx` 增加 dataset；注意使用 `{x, y}` 对象（图表设置了 `parsing: false`）。

**新增天体视觉**：在 `BodyMesh.tsx` 的 `styleFor()` 中根据 `body.type`/名称映射到纹理生成函数。
