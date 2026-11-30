# COSMOS v2 物理模型

> 公式、常量与行为均对应 v2 源码 `src/physics/`。文中的实测值来自本机应用内“物理自检”（与 `src/validation/physicsTests.ts` 同一套代码）。

## 1. 单位与常量

物理内核统一 SI：m、kg、s、J。界面层才换算 AU、M☉、km/s。

| 常量 | 值 | 位置 |
| --- | --- | --- |
| `G` | 6.6743e-11 m³·kg⁻¹·s⁻² | `src/physics/constants.ts` |
| `AU` | 1.495978707e11 m | 同上 |
| `SOLAR_MASS` | 1.98847e30 kg | 同上 |
| `SOLAR_RADIUS` | 6.957e8 m | 同上 |
| `EARTH_MASS` | 5.97237e24 kg | 同上 |
| `C_LIGHT` | 299792458 m/s | 同上 |
| `DEFAULT_DT` / `DEFAULT_SOFTENING` | 3600 s / 1.496e8 m（≈0.001 AU） | 同上 |

## 2. 引力与 Plummer 软化

对天体 \(i\)：

\[
\mathbf a_i=\sum_{j\ne i}\frac{G\,m_j\,(\mathbf r_j-\mathbf r_i)}
{\left(|\mathbf r_j-\mathbf r_i|^2+\varepsilon^2\right)^{3/2}},
\qquad
U=-\sum_{i<j}\frac{G\,m_i m_j}{\sqrt{r_{ij}^2+\varepsilon^2}} .
\]

`src/physics/gravity.ts` 的直接求和只对每一对计算一次，同时把等值反向的力累加到双方，因此在双精度内严格满足牛顿第三定律（自检 B：合力 0）。软化把 \(1/r^2\) 奇点换成光滑核，代价是近距离引力略偏小；\(\varepsilon=0\) 时恢复纯牛顿形式（黑洞预设即如此）。

## 3. 四种积分器

记 \(\mathbf a_n=\mathbf a(\mathbf r_n)\)，步长 \(\Delta t\)。

| 积分器 | 公式 | 阶数 | 辛/可逆 | 每步力计算 |
| --- | --- | --- | --- | --- |
| Velocity Verlet（默认） | \(\mathbf v_{n+\frac12}=\mathbf v_n+\frac{\Delta t}{2}\mathbf a_n;\ \mathbf r_{n+1}=\mathbf r_n+\Delta t\,\mathbf v_{n+\frac12};\ \mathbf v_{n+1}=\mathbf v_{n+\frac12}+\frac{\Delta t}{2}\mathbf a_{n+1}\) | 2 | 是 / 是 | 2 |
| Leapfrog（KDK） | 同上，按“半步 kick → drift → 半步 kick”分三段实现 | 2 | 是 / 是 | 2 |
| RK4 | \(k_1=f(y_n),\ k_2=f(y_n+\tfrac{\Delta t}{2}k_1),\ k_3=f(y_n+\tfrac{\Delta t}{2}k_2),\ k_4=f(y_n+\Delta t k_3);\ y_{n+1}=y_n+\tfrac{\Delta t}{6}(k_1+2k_2+2k_3+k_4)\)，\(y=(\mathbf r,\mathbf v)\) | 4 | 否 / 否 | 4 |
| Semi-implicit Euler | \(\mathbf v_{n+1}=\mathbf v_n+\Delta t\,\mathbf a_n;\ \mathbf r_{n+1}=\mathbf r_n+\Delta t\,\mathbf v_{n+1}\) | 1 | 是 / 否 | 1 |

**稳定性语义**：Verlet 与 Leapfrog 数学等价，能量误差有界振荡、无长期漂移；RK4 单步精度极高（局部误差 \(O(\Delta t^5)\)），但不是辛方法，长期能量单调漂移；Semi-implicit Euler 虽辛，相位误差大。实测（自检 C2，日地 5000 步、\(\Delta t=3600\) s）Verlet 的 \(\Delta E/E=1.42\times10^{-12}\)，Euler 为 \(4.90\times10^{-7}\)。自检 M 用 10 天单步对照解析圆轨道：RK4 位置误差 \(1.87\times10^{-6}\)，Verlet \(8.48\times10^{-4}\)——精度高不等于长期稳定，这是保留两种方法的目的。

`isStatic` 天体在四种积分器中都被跳过，速度恒为 0。

## 4. Barnes–Hut 八叉树

`src/physics/barnesHut.ts` 递归八等分空间，每个节点保存子树总质量与质心。对目标天体 \(b\)，节点边长 \(s\)、到节点质心距离 \(d\)：

- 若 \(s^2/d^2<\theta^2\)（即 \(s/d<\theta\)）且节点**不包含** \(b\)，用单极子近似：\(\mathbf a\mathrel{+}=G M_{\rm node}(\mathbf r_{\rm com}-\mathbf r_b)/(d^2+\varepsilon^2)^{3/2}\)；
- 否则递归子节点。单天体叶子在不含 \(b\) 时总是精确项。
- **自作用规避**：`contains(node, r_b)` 为真的节点一律展开，直达 \(b\) 所在叶子；叶子 `node.body === b` 直接跳过。
- 最大深度 24；位置完全重合的极端情形折叠为额外质量。

复杂度 \(O(N\log N)\)，但牛顿第三定律不再逐对成立，且返回的 `potential` 是单极近似，主循环不拿它计算守恒量（采样时另做精确求和）。θ 越小越准也越慢。实测（自检 L，200 体、θ=0.5、ε=1e8 m）逐体加速度最大相对误差 **0.831%**（判据 <2%）。天体数 < 24 时即使选 BH 也自动退回直接求和。

## 5. 自适应步长

取最近两体间距 \(d\)（不含软化）定义动力学时间

\[
\tau=\sqrt{\frac{d^3}{G(m_1+m_2)}},\qquad
\Delta t_{\rm eff}=\min\left(\Delta t,\ \eta\,\tau\right),
\]

并设下限 \(\Delta t\times10^{-4}\)。η 默认 0.02；引擎内 clamp 到 \([0.001,0.5]\)，界面滑杆 0.002–0.2。Barnes–Hut 模式拿不到逐对距离，退化为 \(\eta\sqrt{s/a_{\max}}\)，\(s=\varepsilon\)（\(\varepsilon=0\) 时取 \(10^{-3}\) AU）。每接受一步后用新诊断量重算。

自检 K（日地系统、设定 \(\Delta t=10\) 天）实测：自适应把步长压到 **100415 s**，200 天后的 \(\Delta E/E\) 从固定步长的 **2.05e-4** 降到 **1.58e-6**。这是启发式缩放，不是带局部截断误差估计与步长拒绝的误差控制器（见 `KNOWN_ISSUES.md`）。

## 6. 碰撞模型

每个积分步结束后做一次离散重叠检测：两天体中心距 \(< (r_1+r_2)\times\text{threshold}\)，默认阈值 0.9（界面 0.5–1.5）。仅 `collisionEnabled` 的天体参与；双方都 `isStatic` 时跳过。弹性/非弹性还要求接近速度 \(>10^{-6}\) m/s，避免分离时重复触发。

| 模式 | 速度处理 | 其他 |
| --- | --- | --- |
| `merge` | 动量守恒：\(\mathbf v=(m_1\mathbf v_1+m_2\mathbf v_2)/(m_1+m_2)\) | 质量相加；位置取质心；半径 \(r=\sqrt[3]{r_1^3+r_2^3}\)（等密度体积守恒）；密度重算；类型优先级 黑洞 > 恒星 > 较大者；仅双方都固定时才固定 |
| `inelastic` | 两体都取共同质心速度（一方固定时两体都置 0） | 保留两体，按重叠量与 \(1/m\) 反比推开 |
| `elastic` | 法向冲量 \(J=(1+e)\,v_{\rm close}/(1/m_1+1/m_2)\)，\(\mathbf v_1\mathrel{-}=\frac{J}{m_1}\mathbf n,\ \mathbf v_2\mathrel{+}=\frac{J}{m_2}\mathbf n\) | \(e\in[0,1]\)；等质量对心、\(e=1\) 时交换速度 |
| `none` | — | 仅引力，可互相穿过 |

**固定天体的语义**：在 `inelastic` 与 `elastic` 中按无穷大质量处理（\(1/m=0\)），不改变速度，另一体按恢复系数反弹（自检 J：撞击体 \(-20.0\) km/s → \(+20.0\) km/s，锚点不动）。`merge` 没有这个特例：固定体按普通质量参与质心与动量合成，合并结果通常不再固定。

等质量对心碰撞的动能保留比例为 \(e^2\)，自检 I 中 \(e=0.5\) 实测 \(KE_1/KE_0=0.2500\)。弹性碰撞的 \(\Delta P/P\) 与 \(\Delta KE/KE\) 在机器精度内为 0（G2）。

分离函数把重叠量加 \(10^{-3}\min(r_1,r_2)\) 沿法线推开，位移按逆质量加权；固定天体不参与位移。模型不含潮汐、碎裂、熔融、自转与连续碰撞检测。

## 7. 守恒量与能量基线

\[
K=\sum_i\tfrac12 m_i v_i^2,\quad U=-\sum_{i<j}\frac{Gm_im_j}{\sqrt{r_{ij}^2+\varepsilon^2}},\quad E=K+U,
\]
\[
\mathbf P=\sum_i m_i\mathbf v_i,\qquad
\mathbf L=\sum_i m_i\,\mathbf r_i\times\mathbf v_i .
\]

`energyError = |E−E₀|/|E₀|`（\(E_0=0\) 时分母取 1），`energyDrift = E−E₀`。基线 \(E_0\) 是**可审计**的：

- `reset()` 建立初始基线，原因“初始条件”；
- 力律变化（`softening`、`gravityModel`、`theta`）、增删天体、编辑姿态、清空历史、载入实验、任何碰撞事件都会 `rebaseline()`（实现上弹性碰撞也会触发，见 `KNOWN_ISSUES.md` 第 6 条）；
- 改 `dt`、积分器、碰撞模式不会立即重建；界面在系统面板显示 `E₀`、建立时刻与原因，可手动重建；
- 相对误差 >10% 时只发警告，不中断；出现非有限质量/半径/坐标/速度才暂停并显示横幅。

注意：任何碰撞事件都会触发重建。非弹性/合并耗散的机械能因此不会记入新的 \(\Delta E/E\)；弹性碰撞后曲线同样会分段（见 `KNOWN_ISSUES.md` 第 6 条）。

## 8. 密切轨道

以系统最重天体为中心，把当前位置速度当二体问题：

\[
\mu=G(M+m),\quad \mathbf h=\mathbf r\times\mathbf v,\quad
\mathbf e=\frac{(v^2-\mu/r)\mathbf r-(\mathbf r\cdot\mathbf v)\mathbf v}{\mu},
\]
\[
a=-\frac{\mu}{2\mathcal E},\quad \mathcal E=\frac{v^2}{2}-\frac{\mu}{r},\quad p=\frac{h^2}{\mu},\quad i=\arccos\frac{h_y}{|\mathbf h|}.
\]

按 \(r=p/(1+e\cos\theta)\) 采样轨道（双曲线截断在渐近线前 0.12 rad），返回 \(a,e,i,T\)、近点/远点与类型。参考平面是 XZ（法线 +Y）。在 N 体中它只是**瞬时**开普勒近似，不是预设动画。

## 9. 尺度与视觉

物理坐标线性映射到场景：`AU_TO_SCENE = 34`，`M_TO_SCENE = 34/AU`。半径不按真实比例：`visualRadius(r) = clamp(0.5·(r/R⊕)^0.45, 0.14, 3.6)`，恒星再乘 2.4；黑洞显示半径取 `max(0.4, r_s·M_TO_SCENE)`，\(r_s=2GM/c^2\)。视觉大小仅为可读性服务。

## 10. 适用边界

- 纯牛顿引力，无广义相对论、无光线偏折计算。黑洞是牛顿点质量 + 史瓦西半径标注；天空的“透镜”是着色器视觉近似（强度约 \(\min(0.9,2r_s/D)\)），不参与动力学。
- 不含辐射压、潮汐耗散、自转、磁场、碎裂与物质抛射。
- 碰撞检测是离散的：一步内位移超过半径和即可能穿透（高速小天体尤甚）。
- 固定/启发式步长的长期积分会累积相位与能量误差；BH 的力（及其返回的势诊断）为单极近似。
