# COSMOS · 交互式天体物理实验室

一个运行在浏览器中的**真实 N 体引力模拟器**。没有预设动画、没有关键帧插值——你看到的每一条轨迹、每一次碰撞、每一张能量曲线，都是数值积分器在实时求解牛顿引力方程的结果。

> 版本 v1.0 · React 19 + TypeScript + Three.js（React Three Fiber）+ Zustand + Chart.js

**🌐 在线体验：<https://zhiqi2210-sketch.github.io/cosmos/>** —— 无需安装、无需登录，打开即用（计算全部在本地浏览器完成）。

本仓库是一个**模型对照作品集**：同一份需求文档、同一套验收标准，由两个模型各自独立实现。

| 版本 | 入口 | 单文件体积 | 物理自检 |
| --- | --- | --- | --- |
| GLM-5.4 | <https://zhiqi2210-sketch.github.io/cosmos/glm-5.4/> | 1,614,895 B | 11 项全通过 |
| Kimi K3.1 Pro | <https://zhiqi2210-sketch.github.io/cosmos/kimi-k3.1-pro/> | 1,531,692 B | 10 项全通过 |

两者差异见 [docs/COMPARISON.md](docs/COMPARISON.md)。

---

## 一分钟上手

```bash
cd cosmos
npm install
npm run dev        # 开发模式，默认 http://localhost:5173
```

```bash
npm run build      # 生产构建，输出到 dist/
npm run preview    # 预览生产构建
npm test           # 运行物理引擎自检（Vitest）
npm run typecheck  # TypeScript 严格类型检查
```

打开页面后：

1. 顶部选择实验模式（**宇宙 / 双体 / 三体 / 碰撞 / 黑洞**），或从左侧「预设」载入 10 个内置实验。
2. **鼠标左键拖动**旋转视角，**滚轮**缩放，**右键拖动**平移。
3. **单击天体**选中并在右侧检查器查看实时物理量；**双击天体**让相机跟随它。
4. 空格键 **Space** 暂停/继续，**S** 单步，**R** 重置，**F** 适配视图。
5. 右上角图标依次是：实验库、数据分析、物理自检、设置、帮助。

---

## 核心能力

### 真实物理

| 能力 | 说明 |
| --- | --- |
| N 体引力 | 所有天体两两相互吸引，\( F = G m_1 m_2 / r^2 \)，带 Plummer 软化项 \( \varepsilon \) |
| 数值积分 | Velocity Verlet（默认）/ Leapfrog (KDK) / Semi-implicit Euler，可实时切换 |
| 碰撞模型 | 完全非弹性合并（体积守恒）/ 弹性碰撞 / 关闭碰撞 |
| 守恒诊断 | 实时计算动能、势能、机械能、动量、角动量与相对能量误差 |
| 密切轨道 | 用当前位置速度反解瞬时开普勒根数（半长轴、偏心率、倾角、周期、近/远点） |

自检结果（`npm test`，10/10 通过）：

- 两体引力相对误差 **1.84e-16**
- 日地系统 5000 步能量漂移 **ΔE/E = 1.42e-12**
- 动量守恒 **2.09e-14**、角动量守恒 **9.09e-15**
- 圆轨道积分 8766 步后闭合偏差 **3.19e-5**

### 实验系统

- **10 个内置实验**：太阳系（73 体）、内太阳系、双星圆/椭圆/逃逸轨道、拉格朗日三角解、8 字形周期解、混沌三体、碰撞吸积、黑洞测试粒子。
- **天体创建器**：输入质量、半径、位置、速度，一键「设为圆轨道」自动计算切向速度。
- **实验库**：IndexedDB 持久化（不可用时自动回退 localStorage），支持载入、复制、删除、导出/导入 JSON。
- **深链接**：`?preset=blackhole&focus=地球&paused=1&analysis=1` 可直接打开指定实验与视角。

### 数据分析

- 四张实时曲线：能量分解（K/U/E）、动量与角动量、相对能量误差、选中天体的速度与距离。
- 数据来自引擎每 20 个积分步采样一次，超出 1500 点自动抽稀。
- 一键导出 CSV 与实验配置 JSON。

### 视觉

- 程序化生成的行星纹理（地球、火星、木星、土星环、恒星、黑洞吸积盘），无外部贴图资源。
- 程序化星空 + 银河带 + 三层星云，Bloom / Vignette / Noise 后期。
- 轨迹尾迹、密切轨道虚线、速度/加速度矢量、天体标签、跟随相机。
- 恒星点光源（最多 4 盏）与全局环境光，行星有昼夜明暗与大气辉光。

---

## 项目结构

```
cosmos/
├── index.html             # 对比首页：两个模型版本的入口
├── glm-5.4/               # GLM-5.4 版单文件产物（index.html + 预览图）
├── kimi-k3.1-pro/         # Kimi K3.1 Pro 版单文件产物 + 该版本独立源码与文档
├── src/
│   ├── physics/          # 物理内核：不依赖 React / Three.js，可独立测试
│   │   ├── constants.ts      # G、AU、M☉、R☉、c、单位换算
│   │   ├── body.ts           # 天体构造、克隆、ID
│   │   ├── gravity.ts        # 引力加速度（含软化）
│   │   ├── integrators.ts    # Verlet / Leapfrog / Semi-implicit Euler
│   │   ├── collisions.ts     # 合并 / 弹性碰撞
│   │   ├── conservation.ts   # 能量、动量、角动量
│   │   ├── engine.ts         # SimulationController：步进、事件、采样、轨迹
│   │   ├── orbit.ts          # 密切轨道根数
│   │   ├── presets.ts        # 10 个实验系统
│   │   └── physics.test.ts   # A–G 自检
│   ├── celestial/presets.ts   # 真实天文数据（行星质量、半径、轨道）
│   ├── validation/physicsTests.ts  # 自检用例（供 UI 面板调用）
│   ├── store/             # Zustand 状态 + 控制器单例
│   ├── storage/           # IndexedDB / localStorage + 实验记录
│   ├── scenes/            # React Three Fiber 场景
│   ├── components/        # UI 面板、图表、弹窗
│   ├── utils/             # 格式化、下载、随机数
│   └── styles/global.css  # 设计系统（CSS 变量）
├── docs/                  # 架构、物理、测试报告、已知问题
├── HANDOFF.md             # 交接说明（供后续开发/AI 读取）
└── dist/                  # 生产构建
```

---

## 部署（GitHub Pages）

线上站点由仓库根目录的 `index.html` 直接提供——它是把 CSS 与 JS 全部内联的单文件产物，不含任何 `/assets/` 绝对路径，所以放在仓库任意子路径下都能正确渲染。修改源码后更新线上：

```powershell
pwsh scripts/build-single-file.ps1     # 重新构建单文件，产出 COSMOS.html
Copy-Item COSMOS.html index.html -Force # 覆盖 Pages 入口
git add index.html; git commit -m "chore: rebuild single-file bundle"; git push
```

Pages 约 1–2 分钟后自动重建。仓库设置 → Pages → Source 为 `Deploy from a branch`，分支 `main`、目录 `/ (root)`。

---

## 文档索引

| 文档 | 内容 |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 分层架构、数据流、状态管理、渲染管线、关键设计决策 |
| [docs/PHYSICS.md](docs/PHYSICS.md) | 引力模型、积分器推导、碰撞、守恒量、单位与尺度、适用边界 |
| [docs/TEST_REPORT.md](docs/TEST_REPORT.md) | 自检 A–G 的完整指标、构建与类型检查结果、视觉验收记录 |
| [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) | 已知问题、性能边界、精度限制 |
| [HANDOFF.md](HANDOFF.md) | 当前完成度、如何继续开发、待办清单、关键文件索引 |

---

## 技术说明（一句话版）

物理层以 SI 单位独立运行，渲染层只读取物理状态并按 \( 1\,\text{AU} = 34 \) 场景单位缩放绘制；天体半径经过非线性压缩以便观察，**视觉大小不代表真实比例**（文档中有明确说明）。默认时间步长 3600 s，软化长度 \( 1.496\times10^8 \) m（约 0.001 AU），用于避免近距离奇点并提升数值稳定性。
