# COSMOS · 两个模型版本对照

需求输入同一份，验收标准同一套，分别由 **GLM-5.4** 与 **Kimi K3.1 Pro** 从零实现。两份产物都是纯前端单文件应用，计算全部在浏览器本地完成。下表只记录能在仓库里直接核对的事实，不写主观评价。

| 维度 | GLM-5.4 | Kimi K3.1 Pro |
| --- | --- | --- |
| 入口 | `glm-5.4/index.html` | `kimi-k3.1-pro/index.html` |
| 在线地址 | `https://zhiqi2210-sketch.github.io/cosmos/glm-5.4/` | `https://zhiqi2210-sketch.github.io/cosmos/kimi-k3.1-pro/` |
| 技术栈 | React 19 · TypeScript · Three.js (R3F) · Zustand · Chart.js · Vite 8 | React 19 · TypeScript strict · Three.js (R3F + Drei) · Chart.js · Dexie · Vite 7 |
| 单文件体积 | 1,614,895 B（1.54 MB） | 1,531,692 B（1.46 MB） |
| 主包体积 | JS 1559.3 KB · CSS 17.2 KB（内联进单文件） | JS 1483.6 KB / gzip 438 KB · CSS 47.6 KB；2180 个模块 |
| 积分器 | Verlet / Leapfrog / Semi-implicit Euler | Velocity Verlet（默认）/ Semi-implicit Euler |
| 物理自检 | Vitest 11 项全部通过（A–G） | Vitest 10 项全部通过（A–G + 重复性 + 拉格朗日三体） |
| 能量精度 | 日地 5000 步 ΔE/E = 1.42e-12（实测值留档） | 圆轨道相对能量误差 `<1e-5`（报告给的是容差，未留实测值） |
| 动量 / 角动量 | 2.09e-14 / 9.09e-15（归一化漂移） | 双体 5000 步归一化漂移 `<1e-12` |
| 默认场景规模 | 73 天体（太阳 + 8 行星 + 64 颗小行星带） | 5 天体（太阳 + 4 行星），可按需增删 |
| 场景尺度 | 1 AU = 34 场景单位 | 1 AU = 30 场景单位，界面标注「天体尺寸为感知缩放」 |
| 界面结构 | 三栏 + 顶部 5 个实验模式（宇宙 / 双体 / 三体 / 碰撞 / 黑洞） | 三栏 + 顶部 2 个视图（宇宙视图 / 数据分析），实验从「实验库 / 预设」进入 |
| 持久化 | IndexedDB + localStorage，实验记录可载入 / 复制 / 导出 | Dexie（IndexedDB），保存实验、导出 CSV / JSON |
| 文档 | ARCHITECTURE / PHYSICS / TEST_REPORT / KNOWN_ISSUES / HANDOFF / README | ARCHITECTURE / PHYSICS / TEST_REPORT / KNOWN_ISSUES / PUBLISH / README |
| 验收截图 | 8 张（`docs/screenshots/`） | 5 张（`kimi-k3.1-pro/qa/`） |
| 单文件脚本 | `scripts/build-single-file.ps1`（PowerShell） | `kimi-k3.1-pro/scripts/build-single-file.sh`（bash） |

## 复现方式

两份源码彼此独立，互不引用，各自在自己的目录里跑：

```powershell
# GLM-5.4
cd D:\glm5.4\cosmos
npm install; npm run build; pwsh scripts/build-single-file.ps1

# Kimi K3.1 Pro
cd D:\glm5.4\cosmos\kimi-k3.1-pro
npm install; npm run build; bash scripts/build-single-file.sh
```

注意 `package-lock.json` 与 `node_modules` 都不能跨机器、跨系统复用：GLM 版的 lock 是在 Linux 上生成的，拿到 Windows 上会让 Vite 8 的 rolldown 缺原生绑定（`@rolldown/binding-wasm32-wasi` 找不到）。换机器一律先删 `node_modules` 和 `package-lock.json` 重装。

## 怎么比才公平

1. 用同一个预设对比：太阳系全景、双星系统、黑洞吸积盘各点一遍，看帧率、相机手感、轨迹表现。
2. 打开数据分析面板，对同一初态跑同样的时间，比较能量曲线的量级和抖动。
3. 进物理自检面板，看各自跑出的指标数字（GLM 版会给出 A–G 的实测值）。
4. 看源码组织：`src/physics/` 是否脱离 React 独立、有没有单元测试覆盖守恒量。这是两版最本质的差别所在，比 UI 好看更重要。

## 目前已知的差异结论（可复核）

- 默认场景的「宏大感」不同：GLM 版开局就是 73 天体带小行星带，Kimi 版是 5 天体的精简场景，靠用户自己加。
- 精度透明度不同：GLM 版把实测数字写进 `TEST_REPORT.md`（ΔE/E = 1.42e-12），Kimi 版给的是测试容差（`<1e-5`）、未列实测值。想比精度就得自己跑一遍看数字。
- 体积：Kimi 版小 83 KB，但两者都在 1.5 MB 量级，首屏加载差别不大。
