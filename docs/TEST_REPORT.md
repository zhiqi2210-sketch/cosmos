# COSMOS v2 测试报告

> **口径**：物理数值来自本机应用内“物理自检”面板，与 `src/validation/physicsTests.ts` 是同一套代码；不是跨机基准，也不是性能测试。浏览器项是功能断言（通过/失败），不记录 FPS 基线。

## 1. 环境与本次复跑

| 项目 | 值 |
| --- | --- |
| 平台 | Windows（本机） |
| Node | v26.13.0 |
| 测试运行器 | Vitest 5.1.2 |
| 浏览器验收 | Edge headless + SwiftShader（`playwright-core`，`scripts/qa.mjs`） |
| 单文件产物 | `index.html` 1,670,960 字节（约 1.59 MB） |

本次文档修订在本机重跑了：`npx vitest run` → **18/18 通过**（218 ms）；`npx tsc --noEmit` → **0 错误**；`scripts/qa.mjs` 对仓库根单文件产物 → **17/17**；`scripts/qa-edge.mjs` → **10/10**（2026-11-30 20:59，Edge headless + SwiftShader，静态服务器 127.0.0.1:5199）。

## 2. 自动化测试

```text
Test Files  1 passed (1)
     Tests  18 passed (18)
  Duration  218ms
```

18 项 = 17 项物理自检（A–N）+ 1 项“覆盖全部 A–N 测试项”的 ID 顺序断言。自检面板与 vitest 共用 `runPhysicsTests()`，因此两处结果一致（面板显示 17/17）。

## 3. 物理自检 A–N（实测）

| 编号 | 检查内容 | 实测 | 判据 |
| --- | --- | --- | --- |
| A | 两体引力大小 | F = 5.965e27 N，相对误差 **1.84e-16** | <1e-12 |
| B | 牛顿第三定律 | \|F₁₂\|=\|F₂₁\|=7.899e27 N，合力 0 | 相对偏差 <1e-12 |
| C | 能量守恒（Verlet） | 日地 5000 步（Δt=3600 s），**ΔE/E=1.42e-12** | <1e-6 |
| C2 | 积分器精度对照 | Verlet **1.42e-12** / Semi-implicit Euler **4.90e-7** | Verlet ≤1.5×Euler |
| D | 动量守恒 | \|P\|=1.779e29 kg·m/s，**ΔP/P=2.09e-14** | <1e-9 |
| D2 | 角动量守恒 | \|L\|=2.661e40 kg·m²/s，**ΔL/L=9.09e-15** | <1e-9 |
| E | 圆轨道闭合性 | 周期 365.3 天、8766 步，最大半径偏差 **2.03e-5**，闭合偏差 **3.19e-5** | 均 <1e-2 |
| F | 逃逸轨道 | 初速 1.2×v_esc（v_esc=42.1 km/s），**E=2.331e33 J>0**，**r_max=15.57 AU** | E>0 且 r_max>1.5 AU |
| G | 完全非弹性合并 | m=6.000e24 kg，\|P\|=8.000e26 kg·m/s，半径 **12599.2 km**，剩 1 体 | 质量/动量/体积守恒 |
| G2 | 弹性碰撞 e=1 | 等质量对心碰撞后 A=−1000、B=+2000 m/s，**ΔP/P=0，ΔKE/KE=0** | 相对误差 <1e-9 |
| H | 完全非弹性（保留两体） | **v_cm=−100 m/s**，两体同速，**ΔP=0**，仍为 2 体 | 相对误差 <1e-12 |
| I | 恢复系数与动能损失 | e=0.5 时 **KE₁/KE₀=0.2500**（理论 e²=0.2500） | 相对误差 <1e-9 |
| J | 固定天体碰撞边界 | 锚点速度恒 0，撞击体 **−20.0 → +20.0 km/s** | 锚点不动且反弹 |
| K | 自适应步长 | 设定 Δt=10 天（864000 s），**Δt_eff=100415 s**；ΔE/E 固定 **2.05e-4** / 自适应 **1.58e-6** | 自适应步长更小且误差更低 |
| L | Barnes–Hut 精度 | θ=0.5、200 体，逐体最大相对误差 **0.831%** | <2% |
| M | RK4 单步精度 | 10 天单步对照解析圆轨道：**RK4 1.87e-6** / **Verlet 8.48e-4** | RK4 < Verlet/10 |
| N | 能量分解一致性 | **ΣK_body/K_system=1.000000** | 相对误差 <1e-12 |

说明：E 的 8766 步 = 365.256 天 / 3600 s；G 的半径按 `∛(r₁³+r₂³)` 计算，等密度假设下即体积守恒；J 的“反弹”来自弹性分支把固定天体按无穷大质量处理，不建模材料强度或形变（`merge` 分支没有该特例）。

## 4. 构建与类型检查

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| TypeScript strict | `npx tsc --noEmit` | 本次重跑：通过（0 错误，exit 0） |
| 生产构建 | `npm run build`（= `tsc --noEmit && vite build`） | 既有产物：`dist/app.html` + `dist/assets/` |
| 单文件打包 | `scripts/build-single-file.ps1` | 根 `index.html` 1,670,960 字节；脚本会断言无 `/assets/` 外链 |
| 模块体积 | — | 约 1.59 MB / 单文件；无代码分割 |

构建与打包行依据本次实际执行（`npm run build` 与 `scripts/build-single-file.ps1` 均成功，字节数为当前产物）。

## 5. 浏览器验收 17/17

`node scripts/qa.mjs`（Edge headless + SwiftShader，1600×900，对仓库根单文件产物运行）。17 项断言：

| # | 检查 | 观测 |
| --- | --- | --- |
| 1 | 首屏载入太阳系 | 73 体 |
| 2 | 检查器读数随模拟刷新 | 1.2 s 内 `.stat` 文本变化 |
| 3 | 合并碰撞后 store 只剩 1 体 | `bodies.length === 1` |
| 4 | 合并后列表行数同步 | `.body-row` = 1 |
| 5 | 合并后选中项不悬空 | 选中 ID 为空或仍存在于 bodies |
| 6 | 自适应步长自动缩小 | Δt_eff < 设定 2 天 |
| 7 | 482 体 Barnes–Hut 运行 | 482 体、`gravityModel='barnesHut'`、步/秒 >0 |
| 8 | 俯视视图可切换 | 俯视 + 网格 + 质心截图 |
| 9 | 分析面板 4 张图 | 4 个 chart canvas |
| 10 | 物理自检 17 项全部通过 | 17 项、0 失败 |
| 11 | 编辑姿态自动暂停并重建基线 | 暂停，基线原因含“编辑” |
| 12 | 预设参数不串味 | 黑洞（ε=0）后载入太阳系，ε 回到 1.496e8、direct、merge |
| 13 | 弹性碰撞反弹且能量守恒 | 2 体、vx 反号、ΔE/E<1e-3 |
| 14 | 实验保存到 IndexedDB | 实验库 ≥1 条 |
| 15 | 实验可载入并保持暂停 | 名称/天体数一致且暂停 |
| 16 | 画面导出 PNG | 触发下载事件 |
| 17 | 无 JS 运行时错误 | 0 个 page error / console error（WebGL/SwiftShader 警告除外） |

边界脚本 `scripts/qa-edge.mjs` 另有 10 项（深链、空格/S/G 快捷键、失稳暂停与恢复、非法导入拒绝、关于弹层、Esc 关闭、无 JS 错误）记录为 10/10，未计入上表。

## 6. 复现方式

```powershell
cd C:\Users\栉期\Documents\deepseek-harness\default-workspace\cosmos
npm install
npx tsc --noEmit
npx vitest run
npm run dev                                   # http://localhost:5173/app.html
npm run build
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-single-file.ps1
node scripts\qa.mjs                            # 需先 npm run dev，且安装 playwright-core + Edge
node scripts\qa-edge.mjs
```

应用内复现：右上角烧瓶图标 → “物理正确性自检” → 17 项与上表一致；测试在独立的临时系统上运行，不影响当前实验。

## 7. 未覆盖 / 不应过度解读

- 没有测固定硬件上的 FPS、步/秒或内存占用；`throttled`、`stepsPerSecond` 只用于运行时诊断。
- 浏览器验收跑在 SwiftShader 软件渲染下，真实 GPU 的帧率与后期效果可能不同。
- K 的对比只说明该场景下自适应缩小步长后误差更低，不代表任意场景都优于固定步长；η 过大仍可能失稳。
- L 的 0.831% 是单次随机分布（固定种子）的最大逐体误差，不构成 BH 的误差上界。

