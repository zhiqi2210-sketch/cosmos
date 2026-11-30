# COSMOS v2 · 融合版 · 交互式天体物理实验室

浏览器里的**真实 N 体引力模拟器**：没有预设动画、没有关键帧插值——每条轨迹、每次碰撞、每张能量曲线，都是数值积分器在实时求解牛顿引力方程。

> v2.0 · React 19 + TypeScript + Three.js (R3F) + Zustand + Chart.js · 纯前端单文件产物

**🌐 在线体验：<https://zhiqi2210-sketch.github.io/cosmos/>**（无需安装、无需登录，计算全部在本地浏览器完成）

![COSMOS v2 太阳系场景](docs/screenshots/01-太阳系.png)

v2 把仓库里两个 v1 实现——**GLM-5.4** 与 **Kimi K3.1 Pro**——取长补短合并为一个工程，并新增了自适应步长、Barnes–Hut 八叉树、RK4、恢复系数与能量基线审计。合并决策见 [docs/MERGE.md](docs/MERGE.md)，v1 原貌保留在 [legacy/](legacy/)。

---

## v2 有什么

| 能力 | 说明 | 来源 |
| --- | --- | --- |
| N 体引力 | 成对牛顿引力 + Plummer 软化，可选 **Barnes–Hut**（θ 可调，O(N log N)） | GLM + v2 |
| 四种积分器 | Velocity Verlet / Leapfrog KDK / **RK4** / Semi-implicit Euler | GLM + v2 |
| 自适应步长 | τ = √(d³/(G(m₁+m₂)))，实际 Δt 取 min(ΔT, η·τ)，界面实时显示 | v2 |
| 碰撞模型 | 合并 / 完全非弹性（保留两体）/ 弹性（恢复系数 e∈[0,1]）/ 关闭，固定天体按无穷大质量处理 | GLM + Kimi |
| 姿态编辑 | 检查器直接改位置、速度、质量、半径、颜色、固定与碰撞开关；提交即暂停并重建基线 | Kimi |
| 失稳保护 | 非有限状态自动暂停、横幅提示、一键恢复初始状态 | Kimi |
| 数据分析 | 能量/动量/角动量/误差/天体运动学四图，时间范围、实验对比、PNG、守恒量 CSV、逐体轨迹 CSV | GLM + Kimi |
| 实验库 | IndexedDB（回退 localStorage），导入导出 JSON 带 schemaVersion 与逐字段校验，可覆盖保存/另存/复制/删除 | GLM + Kimi |
| 预设与生成器 | 12 个预设（含 480 体小行星带、弹性碰撞对照）+ 双星/三体/碰撞参数化生成器 | GLM + v2 |
| 视觉 | 程序化行星纹理、星云/银河、吸积盘、光子环、Bloom/Vignette/Noise、轨迹/密切轨道/矢量、PNG 截图 | GLM |
| 视图 | 透视/俯视切换、世界坐标网格、系统质心标记、标签 Sprite 化（无 DOM 逐帧开销） | Kimi + v2 |

---

## 快速开始

```bash
npm install
npm run dev        # 开发入口 http://localhost:5173/app.html
```

> 源码入口是 **`app.html`**；仓库根 `index.html` 是发布用的单文件产物（由脚本生成），这样构建产物不会覆盖源码入口。

```bash
npm run build      # 类型检查 + 生产构建 → dist/
npm run preview    # 预览 dist（http://localhost:4173/app.html）
npm test           # 18 项 Vitest（17 项物理自检 + 用例覆盖）
npm run typecheck  # tsc --noEmit
```

### 重新生成线上单文件

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-single-file.ps1
git add index.html; git commit -m "chore: rebuild single-file bundle"; git push
```

脚本会把 CSS/JS 内联进 `index.html` 并校验没有 `/assets/` 外链。GitHub Pages（`main` 分支 / 根目录）1–2 分钟后自动重建。

### 一分钟上手

1. 顶部切换实验模式（宇宙 / 双体 / 三体 / 碰撞 / 黑洞），或从左侧「预设」载入 12 个实验之一。
2. 鼠标左键拖动旋转，滚轮缩放，右键平移；单击天体选中，双击让相机跟随。
3. 右侧「检查器」可改质量/半径/颜色/固定/碰撞，以及**位置与速度**（提交后自动暂停）。
4. 右侧「系统」调积分器、Δt、自适应 η、Barnes–Hut θ、碰撞模型与恢复系数，并查看有效 Δt、步/秒、能量基线。
5. 右上角图标：实验库、数据分析、物理自检、设置、关于、帮助；「保存实验」写入 IndexedDB。
6. 快捷键：空格暂停、`S` 单步、`R` 恢复初始、`F` 适配视图、`G` 俯视、`P` 截图、`Esc` 关闭弹层、`?` 帮助。

---

## 物理与数值

| 项目 | 实现 |
| --- | --- |
| 引力 | aᵢ = Σⱼ≠ᵢ G mⱼ(rⱼ−rᵢ)/(\|rⱼ−rᵢ\|²+ε²)^{3/2}，直接求和严格满足牛顿第三定律 |
| 近似 | Barnes–Hut 八叉树：s/d < θ 时单极近似；θ=0.5、200 体实测逐体最大误差 0.831% |
| 积分 | Verlet/Leapfrog 辛且时间可逆；RK4 四阶非辛（短期精度高、长期能量漂移）；Euler 作对照 |
| 自适应 | 按最近两体动力学时间缩放步长，默认 η=0.02；实测把 10 天粗步长的 ΔE/E 从 2.05e-4 降到 1.58e-6 |
| 碰撞 | 合并（质量/动量/等密度体积守恒）、完全非弹性共同速度、弹性冲量（恢复系数）、固定天体无穷大质量 |
| 守恒诊断 | K、U、E、P、L 与相对能量误差；基线 E₀ 在载入实验/编辑天体/非弹性碰撞/改变力律后重建并标注原因 |
| 密切轨道 | 由当前位置速度反解开普勒根数（a、e、i、T、近/远点），多体下仅瞬时近似 |

自检 17/17 通过（`npm test` / 应用内「物理自检」）。代表指标：

- 两体引力相对误差 **1.84e-16**；动量漂移 **2.09e-14**；角动量漂移 **9.09e-15**
- 日地 5000 步能量漂移 **ΔE/E = 1.42e-12**；圆轨道 8766 步闭合偏差 **3.19e-5**
- RK4 单步（10 天）位置误差 **1.87e-6**，同期 Verlet **8.48e-4**
- Barnes–Hut θ=0.5 / 200 体逐体最大相对误差 **0.831%**
- 固定天体碰撞、恢复系数 e=0.5 的动能比 0.2500、非弹性共同速度等边界用例全部通过

完整数据与复现方式见 [docs/TEST_REPORT.md](docs/TEST_REPORT.md)。

---

## 项目结构

```
cosmos/
├── app.html                  # 源码入口（Vite）
├── index.html                # 发布产物：全内联单文件（由脚本生成）
├── src/
│   ├── physics/              # 物理内核（不依赖 React/DOM）
│   │   ├── constants.ts      # G / AU / M☉ / R☉ / c / 单位换算
│   │   ├── gravity.ts        # 直接求和 + 统一力入口
│   │   ├── barnesHut.ts      # 八叉树单极近似
│   │   ├── integrators.ts    # Verlet / Leapfrog / RK4 / Euler
│   │   ├── collisions.ts     # 合并 / 非弹性 / 弹性
│   │   ├── conservation.ts   # K/U/E/P/L 与逐体能量
│   │   ├── engine.ts         # SimulationController：推进、自适应、采样、轨迹、基线
│   │   ├── orbit.ts          # 密切轨道根数
│   │   ├── presets.ts        # 12 个实验 + 参数化构造
│   │   └── physics.test.ts   # Vitest
│   ├── validation/physicsTests.ts  # 17 项自检（UI 与测试共用）
│   ├── store/                 # Zustand 状态 + 控制器单例
│   ├── storage/               # IndexedDB + 实验记录校验
│   ├── scenes/                # R3F 场景（天体、轨迹、轨道、矢量、吸积盘、标签）
│   ├── components/            # 面板、图表、弹窗、物理循环
│   ├── utils/                 # 格式化、下载、随机数
│   └── styles/global.css      # 设计系统
├── scripts/
│   ├── build-single-file.ps1  # 单文件打包（写根 index.html）
│   ├── qa.mjs                 # 17 项真实浏览器验收
│   └── qa-edge.mjs            # 深链/快捷键/失稳/导入校验
├── docs/                      # ARCHITECTURE / PHYSICS / TEST_REPORT / KNOWN_ISSUES / MERGE
├── legacy/                    # v1 归档入口（GLM-5.4 / Kimi K3.1 Pro）
├── glm-5.4/                   # v1 单文件产物（保留）
└── kimi-k3.1-pro/             # v1 单文件产物 + 源码（保留）
```

---

## 文档

| 文档 | 内容 |
| --- | --- |
| [docs/MERGE.md](docs/MERGE.md) | 两版如何取舍、修了哪些 v1 缺陷、新增了什么、验收结果 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 分层、数据流、状态与性能、构建/发布入口 |
| [docs/PHYSICS.md](docs/PHYSICS.md) | 公式、积分器、Barnes–Hut、自适应、碰撞、守恒量 |
| [docs/TEST_REPORT.md](docs/TEST_REPORT.md) | 17 项自检实测值、构建与浏览器验收记录 |
| [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) | 已知限制与后续优先级 |

v1 两个版本的原始说明与截图在 [legacy/](legacy/) 与 `glm-5.4/`、`kimi-k3.1-pro/` 中保留。

---

## 部署（GitHub Pages）

- 页面来源：`main` 分支、`/ (root)`，入口是根 `index.html`。
- 单文件产物没有任何 `/assets/` 绝对路径，放在任意子路径下都能渲染。
- v1 的两个版本仍在 `/glm-5.4/` 与 `/kimi-k3.1-pro/` 可直接访问。

## 技术说明（一句话版）

物理层以 SI 单位独立运行，渲染层只读取物理状态并按 1 AU = 34 场景单位缩放绘制；天体半径经非线性压缩以便观察，**视觉大小不代表真实比例**。默认 Δt = 3600 s、软化长度 1.496×10⁸ m；状态快照 10 Hz 推给 React，渲染在 `useFrame` 中直读物理对象，不经过 React 重渲染。
