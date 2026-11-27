# COSMOS 技术架构

## 1. 总体结构

```text
React UI / Controls
       │ commands
       ▼
useSimulation ───────► PhysicsEngine (SI, mutable internals)
       │                    ├─ gravity.ts        O(N²) pair forces
       │                    ├─ integrators.ts    Verlet / Euler
       │                    ├─ collisions.ts     contact approximations
       │                    └─ conservation.ts   K/U/E/P/L, samples
       │ immutable snapshot (10–16 Hz UI)
       ├──────────────► Three.js read-only scene
       ├──────────────► Chart.js read-only data
       └──────────────► Dexie / IndexedDB + JSON / CSV
```

物理引擎不 import Three.js、React、Chart.js 或 Dexie；可在 Vitest 中无 DOM 运行。Three.js 不生成轨道物理，只把引擎给出的米制位置映射到场景坐标。

## 2. 状态与循环

- `PhysicsEngine` 持有高精度 mutable body 数组，避免每步构造大量向量对象。
- `requestAnimationFrame` 仅调度；以真实帧间隔 × 倍率积累模拟时间，取整为固定 Δt 步数。
- 每帧最多尝试 1000 步且计算预算约 8 ms；预算耗尽会稍后继续，不丢弃已积累时间。
- 非有限状态、非正质量会停止积分并显示可恢复错误。
- UI 获得克隆的 body 快照和守恒量样本；帧显示与 350 ms 历史采样分开。
- 历史样本最多 3000 条、每天体轨迹最多 2000 点，均有显式上限。
- 参数编辑会暂停、清除轨迹/历史并重标定 E₀；配置变化同样处理。
- 恢复/载入会清除累积时间余量，避免同参数重跑被上一次的亚步余量影响。
- 场景与分析标签通过保留挂载、隐藏布局切换，避免 WebGL 重复销毁；标签采用纯 Three Sprite。

## 3. 模块

```text
src/
  celestial/       天体工厂、验证、NASA 近似预设与经典初始条件
  physics/         完全独立的 SI 力学、积分、碰撞、守恒与引擎
  hooks/           模拟调度、编辑命令、历史与可复现状态
  scenes/          Canvas、相机、材质、星空、轨迹、向量、Sprite
  components/      三栏 UI、参数编辑、预设、引擎设置、实验管理
  charts/          Chart.js 分析中心、筛选与实验对比
  storage/         Dexie schema 与 CRUD
  utils/           SI 显示转换、文件下载、CSV/JSON
  styles/          桌面、响应式、可读性与时间轴样式
  tests/           Vitest 物理测试、性能基准入口
```

## 4. 三维与性能

- 场景映射：`scene = (x/AU×30, z/AU×30, -y/AU×30)`，即物理 XY 轨道面映射为场景 XZ 面。
- 真实物理位置线性映射；显示半径使用基于真实半径的单调感知缩放，不反向影响物理。
- 纹理、星空和标签均程序化生成；无在线纹理、字体或 API。
- 纹理 memo 化、几何资源释放；轨迹 BufferGeometry 只在新样本时更新。
- 主要点光源最多三个；DPR 上限 1.5。
- O(N²) 精确全相互作用，适合第一版 10–100 天体；没有 Barnes–Hut、空间树或 Worker。
- `globalThis.cosmosBenchmark(n, steps)` 可在浏览器控制台重复测量同一引擎的无渲染计算耗时。

## 5. 存储格式

Dexie 数据库 `cosmos-laboratory`，表 `experiments`，主键 `id`，索引 `name/createdAt/updatedAt`。

`Experiment` 包含：
- `initialBodies`：载入实验时的质量、位置、速度、半径等完整初态；
- `bodies`、`time`：当前状态；
- `config`：积分器、Δt、ε、碰撞开关与模型；
- `samples`：有界守恒量和逐天体时间序列；
- 元数据：ID、名称、创建/更新时间。

保存是“另存为新记录”；库内可复制、删除、加载。JSON 导入重建新 ID 并验证配置、向量、质量、半径、有限数和样本结构。CSV 每行对应一个样本中的一个天体，同时带系统级守恒量。

## 6. 可复现性

同一 JS 引擎、同一份初态与参数、同样的步数，得到相同数值结果（已有自动测试）。UUID 不影响动力学。UI 采样、相机和渲染帧率不是物理输入。导入其他环境后仍受 IEEE-754 与 JS 实现限制，不承诺跨架构逐 bit 一致。
