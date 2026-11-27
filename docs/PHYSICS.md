# COSMOS 物理模型说明

本文档说明 COSMOS 实际求解的方程、数值方法与适用边界。所有公式与代码一一对应，可在 `src/physics/` 中逐行核对。

---

## 1. 基本假设与单位

| 项 | 取值 / 说明 |
| --- | --- |
| 引力常数 | \( G = 6.6743\times10^{-11}\ \mathrm{m^3\,kg^{-1}\,s^{-2}} \) |
| 天文单位 | \( 1\,\mathrm{AU} = 1.495978707\times10^{11}\ \mathrm{m} \) |
| 太阳质量 | \( M_\odot = 1.98847\times10^{30}\ \mathrm{kg} \) |
| 太阳半径 | \( R_\odot = 6.957\times10^{8}\ \mathrm{m} \) |
| 地球质量 | \( M_\oplus = 5.97237\times10^{24}\ \mathrm{kg} \) |
| 光速 | \( c = 2.99792458\times10^{8}\ \mathrm{m/s} \) |

- **物理内核统一使用 SI 单位**（米、千克、秒、焦耳），UI 层负责换算显示。
- 位置、速度、质量、半径均为 double（JavaScript `number`，IEEE-754 64 位）。
- 模拟为**纯牛顿引力**，不含广义相对论修正、辐射压、潮汐耗散或磁场。

---

## 2. 引力模型

对每个天体 \( i \)，加速度为所有其他天体贡献之和：

\[
\mathbf{a}_i = \sum_{j\ne i} \frac{G\,m_j\,\left(\mathbf{r}_j-\mathbf{r}_i\right)}{\left(\left|\mathbf{r}_j-\mathbf{r}_i\right|^2+\varepsilon^2\right)^{3/2}}
\]

其中 \( \varepsilon \) 为 **Plummer 软化长度**（默认 \( 1.496\times10^{8}\ \mathrm{m} \approx 0.001\ \mathrm{AU} \)）。

**为什么需要软化**：当天体彼此靠近时，\( 1/r^2 \) 会产生近乎无穷大的加速度，导致积分器失稳（能量爆炸）。软化把奇点替换为光滑核，代价是近距离处引力略偏小。这是天体物理 N 体模拟的标准做法（Barnes & Hut 1986 等均使用）。

实现上采用对称化：同一对天体只计算一次，同时加到 \( \mathbf{a}_i \) 与 \( \mathbf{a}_j \) 上，既省一半计算量，又**在机器精度内严格保证牛顿第三定律**。

---

## 3. 数值积分

COSMOS 提供三种**辛（或半隐式）积分器**，均为固定步长 \( \Delta t \)（默认 3600 s）。

### 3.1 Velocity Verlet（默认）

\[
\mathbf{r}(t+\Delta t)=\mathbf{r}(t)+\mathbf{v}(t)\Delta t+\tfrac12\mathbf{a}(t)\Delta t^2
\]
\[
\mathbf{v}(t+\Delta t)=\mathbf{v}(t)+\tfrac12\left[\mathbf{a}(t)+\mathbf{a}(t+\Delta t)\right]\Delta t
\]

- 时间可逆、辛性质，能量长期漂移极小。
- 每步只需一次完整的力计算（先算新位置，再算新加速度）。
- 复杂度 \( O(N^2) \)。

### 3.2 Leapfrog (KDK)

\[
\mathbf{v}(t+\tfrac{\Delta t}{2})=\mathbf{v}(t)+\tfrac{\Delta t}{2}\mathbf{a}(t)
\]
\[
\mathbf{r}(t+\Delta t)=\mathbf{r}(t)+\mathbf{v}(t+\tfrac{\Delta t}{2})\Delta t
\]
\[
\mathbf{v}(t+\Delta t)=\mathbf{v}(t+\tfrac{\Delta t}{2})+\tfrac{\Delta t}{2}\mathbf{a}(t+\Delta t)
\]

与 Velocity Verlet 在数学上等价（仅相空间坐标排列不同），用于交叉验证。

### 3.3 Semi-implicit Euler

\[
\mathbf{v}(t+\Delta t)=\mathbf{v}(t)+\mathbf{a}(t)\Delta t,\qquad
\mathbf{r}(t+\Delta t)=\mathbf{r}(t)+\mathbf{v}(t+\Delta t)\Delta t
\]

一阶精度，但**仍是辛的**（对可分离哈密顿系统），能量有界振荡而不发散。保留它作为教学对照：自检 C2 显示在 5000 步日地积分中，Verlet 的相对能量误差为 \( 1.42\times10^{-12} \)，Semi-implicit Euler 为 \( 4.90\times10^{-7} \)——**相差五个数量级**。

### 3.4 时间推进策略

```
simSeconds = speed(天/秒) × 86400 × dtReal
accumulator += simSeconds
while (accumulator >= Δt && steps < maxStepsPerFrame):
    stepOnce()
    accumulator -= Δt
if (steps >= maxStepsPerFrame) accumulator = 0   // 防止卡顿累积导致"雪崩"
```

`maxStepsPerFrame` 默认 1200，用于在低性能设备上牺牲模拟速度换取交互流畅。

---

## 4. 碰撞

当两天体中心距离小于半径之和时触发（仅对 `collisionEnabled` 的天体生效）。

### 4.1 完全非弹性合并（默认）

- 质量：\( m = m_1+m_2 \)
- 速度：动量守恒 \( \mathbf{v} = \dfrac{m_1\mathbf{v}_1+m_2\mathbf{v}_2}{m_1+m_2} \)
- 半径：体积守恒 \( r = \left(r_1^3+r_2^3\right)^{1/3} \)
- 动能损失全部转化为"内能"（不显式建模），系统总动能下降、温度不上升——这是该模型的主要近似。

### 4.2 弹性碰撞

等质量对心碰撞时速度交换，满足动量守恒与动能守恒（自检 G2：\( \Delta P/P = 0 \)，\( \Delta KE/KE = 0 \)）。

### 4.3 关闭

仅引力作用，天体可以互相穿过（适合研究轨道而非吸积）。

---

## 5. 守恒量诊断

每个采样点计算：

\[
K=\sum_i \tfrac12 m_i v_i^2,\qquad
U=-\sum_{i<j}\frac{Gm_im_j}{\sqrt{r_{ij}^2+\varepsilon^2}},\qquad
E=K+U
\]
\[
\mathbf{P}=\sum_i m_i\mathbf{v}_i,\qquad
\mathbf{L}=\sum_i m_i\,\mathbf{r}_i\times\mathbf{v}_i
\]

- **能量**：用于判断积分质量（`|E−E₀|/|E₀|` 曲线）。
- **动量**：封闭系统应守恒；若系统存在"固定不动"的天体，则外力做功，动量不守恒属正常现象。
- **角动量**：相对坐标原点计算，封闭系统守恒。
- UI 上的 ΔE 以**百分比**显示，阈值 `<1e-6%` 表示优秀。

---

## 6. 密切轨道根数

把当前的位置与速度视为二体问题，反解瞬时开普勒轨道：

\[
\mu = G(M+m),\quad \mathbf{h}=\mathbf{r}\times\mathbf{v},\quad
\mathbf{e}=\frac{\mathbf{v}\times\mathbf{h}}{\mu}-\frac{\mathbf{r}}{r}
\]
\[
a=-\frac{\mu}{2E},\quad E=\frac{v^2}{2}-\frac{\mu}{r},\quad
i=\arccos\left(\frac{h_y}{|\mathbf{h}|}\right)
\]

参考平面为黄道面（代码中为 XZ 平面，法线 \( +Y \)）。**在强 N 体环境中这只是瞬时近似**：地球的密切轨道根数会因木星摄动而缓慢变化，这本身就是教学价值的一部分。

中心天体选取规则：系统中质量最大的其他天体。当选中的就是最重天体时，面板会说明它是系统主天体，并显示「距系统质心」。

---

## 7. 精度与适用边界

| 场景 | 表现 |
| --- | --- |
| 行星际轨道（太阳系） | 优秀，能量漂移 ~1e-12/5000 步 |
| 双星、三体 | 良好；近距离交会时误差上升 |
| 黑洞测试粒子 | 仅牛顿近似；无引力透镜的物理计算（视觉上有近似效果） |
| 恒星级碰撞 | 合并模型忽略物质抛射与激波 |
| 长期（>10⁴ 年）演化 | 固定步长会累积误差，需减小 Δt |

**已知限制**详见 [KNOWN_ISSUES.md](KNOWN_ISSUES.md)。

---

## 8. 与代码的对应关系

| 公式/概念 | 文件 |
| --- | --- |
| 引力加速度 + 软化 | `src/physics/gravity.ts` |
| 三种积分器 | `src/physics/integrators.ts` |
| 碰撞检测与合并 | `src/physics/collisions.ts` |
| 能量/动量/角动量 | `src/physics/conservation.ts` |
| 时间推进与采样 | `src/physics/engine.ts` |
| 密切轨道 | `src/physics/orbit.ts` |
| 常数与单位换算 | `src/physics/constants.ts` |
