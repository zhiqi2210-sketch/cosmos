# COSMOS 测试报告

- **测试日期**：2026-11-27
- **版本**：v1.0
- **环境**：Linux 云主机（2 核 / 3 GB），Node v22.23.4，npm 10.9.9，Chromium 无头模式 + SwiftShader（软件 WebGL）

---

## 1. 自动化测试结果

命令：`npx vitest run`

```
Test Files  1 passed (1)
     Tests  11 passed (11)
  Duration  701ms
```

### 1.1 物理自检 A–G（10 项，全部通过）

| 编号 | 测试项 | 关键指标 | 结论 |
| --- | --- | --- | --- |
| A | 两体引力大小 | \( F = 5.965\times10^{27}\ \mathrm{N} \)，相对误差 **1.84e-16** | ✅ |
| B | 牛顿第三定律 | \( |F_{12}| = |F_{21}| = 7.899\times10^{27}\ \mathrm{N} \)，合力 0 | ✅ |
| C | 能量守恒（Velocity Verlet） | 日地系统 5000 步（Δt = 3600 s），**ΔE/E = 1.42e-12** | ✅ |
| C2 | 积分器精度对照 | Verlet **1.42e-12** vs Semi-implicit Euler **4.90e-7** | ✅ |
| D | 动量守恒 | \( |P| = 1.779\times10^{29}\ \mathrm{kg\,m/s} \)，**ΔP/P = 2.09e-14** | ✅ |
| D2 | 角动量守恒 | \( |L| = 2.661\times10^{40}\ \mathrm{kg\,m^2/s} \)，**ΔL/L = 9.09e-15** | ✅ |
| E | 圆轨道闭合性 | 周期 365.3 天，8766 步，最大半径偏差 **2.03e-5**，闭合偏差 **3.19e-5** | ✅ |
| F | 逃逸轨道 | 初速 \( 1.2 v_{esc} \)（42.1 km/s），\( E = 2.331\times10^{33}\ \mathrm{J} > 0 \)，\( r_{max} = 15.57\ \mathrm{AU} \) | ✅ |
| G | 完全非弹性碰撞 | \( m = 6.000\times10^{24}\ \mathrm{kg} \)，\( |P| = 8.000\times10^{26}\ \mathrm{kg\,m/s} \)，体积守恒半径 12599.2 km | ✅ |
| G2 | 弹性碰撞 | 等质量对心碰撞速度交换，**ΔP/P = 0，ΔKE/KE = 0** | ✅ |

### 1.2 测试说明

- 测试 A 用地月距离与地月质量验证平方反比定律，误差为双精度浮点极限。
- 测试 C/C2 使用日地系统，步长 3600 s，运行 5000 步（约 208 天），对比能量漂移。
- 测试 E 积分整圈地球轨道（8766 步），检查回到初始位置附近的闭合误差。
- 测试 F 验证逃逸条件：总机械能为正且距离单调增大。
- 测试 G/G2 验证碰撞前后守恒关系。

---

## 2. 构建与类型检查

| 检查项 | 命令 | 结果 |
| --- | --- | --- |
| TypeScript 严格类型检查 | `npx tsc --noEmit` | ✅ 通过（0 错误） |
| 生产构建 | `npm run build` | ✅ 通过 |
| 构建产物体积 | — | JS 1,596.63 kB（gzip 465.31 kB），CSS 17.63 kB，HTML 0.67 kB |
| 模块转换 | — | 2754 modules |

> 体积偏大主要来自 three.js + postprocessing + chart.js。如需优化，可对 Chart.js 与后期特效做动态 import 分包。

---

## 3. 视觉验收（无头 Chromium + SwiftShader）

使用以下命令在软件 WebGL 环境中渲染并截图：

```bash
chromium --headless=new --no-sandbox --disable-dev-shm-usage \
  --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist \
  --window-size=1600,900 --virtual-time-budget=12000 \
  --screenshot=/tmp/shot.png http://127.0.0.1:5173/?preset=solar
```

| 场景 | 验收结果 |
| --- | --- |
| 太阳系全景（73 体） | ✅ 太阳、8 大行星、小行星带、轨道虚线、星空与银河带正常；天体列表折叠小行星后可读 |
| 内太阳系 | ✅ 内行星轨道清晰，行星以彩色远点呈现 |
| 地球特写（`?focus=地球`） | ✅ 程序化大陆/海洋纹理、大气辉光、选中环；检查器显示 1 M⊕ / 6371 km |
| 双星系统 | ✅ 两颗恒星、绕质心轨道、辉光 |
| 黑洞 | ✅ 纯黑视界 + 光子环 + 吸积盘（内缘高温、外缘暗红）+ 3 颗测试粒子轨道；Δt=12 s 时 ΔE = 1.0e-5% |
| 碰撞实验 | ✅ 中心恒星 + 目标行星 + 撞击体 |
| 数据分析面板 | ✅ 4 张图表（能量/动量角动量/能量误差/天体运动学）正常绘制 |
| 物理自检面板 | ✅ 10/10 通过，实时显示指标 |
| 实验管理 | ✅ IndexedDB 保存/载入/复制/删除/导出 JSON |
| 设置面板 | ✅ Δt、积分器、软化、碰撞模型、轨迹长度、显示开关 |

---

## 4. 交互回归（真实浏览器）

在豆包浏览器（无 WebGL，用于验证 UI 与物理逻辑）中执行：

| 用例 | 操作 | 结果 |
| --- | --- | --- |
| 创建天体 | 「创建」→ 选「月球」预设 → 设为圆轨道 → 创建天体 | ✅ 场景 9 → 10，速度自动填 24.319 km/s，Toast「已创建天体 月球」 |
| 保存实验 | 点击「保存实验」 | ✅ Toast「实验已保存」，标题「未保存」标记消失 |
| 实验库 | 打开实验管理 | ✅ 列出记录，含「当前」徽标、载入/复制/导出/删除按钮 |
| 分析面板 | 打开数据分析 | ✅ 采样点从 0 增长到 288，四张图表绘制 |
| 物理自检 | 打开自检面板 | ✅ 10/10，指标与命令行测试一致 |
| 设置面板 | 打开设置 | ✅ 参数滑块与下拉框正常显示 |

**关键修复**：物理循环原先挂在 R3F 的 `useFrame` 内，WebGL 不可用时物理也会停摆。已迁移为独立的 `PhysicsLoop` 组件（`requestAnimationFrame`），使物理与数据在无 WebGL 环境下依然可用——上表第 4 项即在此环境验证通过。

---

## 5. 已知问题

见 [KNOWN_ISSUES.md](KNOWN_ISSUES.md)。

---

## 6. 复现方式

```bash
cd cosmos
npm install
npm run typecheck && npm test && npm run build
```

无头截图验收：

```bash
npm run dev &          # 需先启动开发服务器
chromium --headless=new --no-sandbox --use-angle=swiftshader \
  --enable-unsafe-swiftshader --window-size=1600,900 \
  --virtual-time-budget=12000 --screenshot=shot.png \
  http://127.0.0.1:5173/?preset=solar
```
