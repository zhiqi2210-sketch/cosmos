import { useEffect, useState } from 'react'
import { Trash2, RefreshCw, Check, X, ExternalLink, Sparkles } from 'lucide-react'
import { useStore } from '../store/useStore'
import { Modal, Button, SectionLabel, Slider, Toggle } from './ui'
import { runPhysicsTests, type TestResult } from '../validation/physicsTests'
import { experimentDB } from '../storage/db'
import { DEFAULT_PARAMS } from '../store/controller'

/* ============================ 设置 ============================ */
export function SettingsModal() {
  const open = useStore((s) => s.settingsOpen)
  const toggle = useStore((s) => s.togglePanel)
  const params = useStore((s) => s.params)
  const setParam = useStore((s) => s.setParam)
  const rebaselineEnergy = useStore((s) => s.rebaselineEnergy)
  const pushToast = useStore((s) => s.pushToast)
  const showTrails = useStore((s) => s.showTrails)
  const showOrbits = useStore((s) => s.showOrbits)
  const showLabels = useStore((s) => s.showLabels)
  const showVectors = useStore((s) => s.showVectors)
  const showGrid = useStore((s) => s.showGrid)
  const showBarycenter = useStore((s) => s.showBarycenter)
  const setShow = useStore((s) => s.setShow)

  if (!open) return null

  return (
    <Modal
      title="模拟设置"
      subtitle="Numerical Parameters · 修改后立即生效，能量基线在力律变化时自动重建"
      onClose={() => toggle('settingsOpen')}
      width={760}
      footer={
        <>
          <Button
            onClick={() => {
              for (const [k, v] of Object.entries(DEFAULT_PARAMS)) {
                setParam(k as never, v as never)
              }
              pushToast('已恢复默认参数', '时间步长 / 积分器 / 碰撞模型 / 性能预算全部重置', 'info')
            }}
          >
            恢复默认
          </Button>
          <Button onClick={() => rebaselineEnergy('手动重建')}>重建能量基线</Button>
          <Button variant="primary" onClick={() => toggle('settingsOpen')}>
            完成
          </Button>
        </>
      }
    >
      <SectionLabel>数值积分</SectionLabel>
      <div className="field-row">
        <div className="field">
          <label>
            时间步长 Δt <span className="val">{params.dt >= 3600 ? `${(params.dt / 3600).toFixed(2)} h` : `${params.dt} s`}</span>
          </label>
          <Slider
            logarithmic
            min={1}
            max={86400 * 10}
            value={params.dt}
            onChange={(v) => setParam('dt', Math.max(0.01, Math.round(v)))}
          />
        </div>
        <div className="field">
          <label>积分算法</label>
          <select
            className="select"
            value={params.integrator}
            onChange={(e) => setParam('integrator', e.target.value as never)}
          >
            <option value="verlet">Velocity Verlet（辛，默认）</option>
            <option value="leapfrog">Leapfrog / KDK（辛）</option>
            <option value="rk4">Runge–Kutta 4（高阶，非辛）</option>
            <option value="semiImplicit">Semi-implicit Euler（一阶）</option>
          </select>
        </div>
      </div>

      <SectionLabel>自适应步长与引力求解</SectionLabel>
      <div className="field-row">
        <div className="field" style={{ justifyContent: 'flex-end', paddingBottom: 6 }}>
          <Toggle
            checked={params.adaptive}
            onChange={(v) => setParam('adaptive', v)}
            label="自适应步长（按最近两体动力学时间缩短 Δt）"
          />
        </div>
        <div className="field">
          <label>
            安全系数 η <span className="val">{params.adaptiveEta.toFixed(3)}</span>
          </label>
          <Slider
            min={0.002}
            max={0.2}
            step={0.002}
            value={params.adaptiveEta}
            onChange={(v) => setParam('adaptiveEta', v)}
          />
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label>引力求解器</label>
          <select
            className="select"
            value={params.gravityModel}
            onChange={(e) => setParam('gravityModel', e.target.value as never)}
          >
            <option value="direct">直接求和 O(N²)（精确，默认）</option>
            <option value="barnesHut">Barnes–Hut 八叉树 O(N log N)</option>
          </select>
        </div>
        <div className="field">
          <label>
            张开角 θ <span className="val">{params.theta.toFixed(2)}</span>
          </label>
          <Slider
            min={0.2}
            max={1.2}
            step={0.05}
            value={params.theta}
            onChange={(v) => setParam('theta', v)}
          />
        </div>
      </div>
      <p style={{ fontSize: 10, color: 'var(--dim)', lineHeight: 1.7, marginTop: 2 }}>
        θ 越小越精确、越慢；θ = 0.5 时加速度相对误差通常在 1% 量级（见物理自检测试 L）。
        天体数少于 24 时即使选择 Barnes–Hut 也会自动退回直接求和。
      </p>

      <SectionLabel>碰撞模型</SectionLabel>
      <div className="field-row">
        <div className="field">
          <label>模型</label>
          <select
            className="select"
            value={params.collisionMode}
            onChange={(e) => setParam('collisionMode', e.target.value as never)}
          >
            <option value="merge">完全非弹性（合并为一天体）</option>
            <option value="inelastic">完全非弹性（保留两体）</option>
            <option value="elastic">弹性碰撞（恢复系数可调）</option>
            <option value="none">关闭碰撞</option>
          </select>
        </div>
        <div className="field">
          <label>
            恢复系数 e <span className="val">{params.restitution.toFixed(2)}</span>
          </label>
          <Slider
            min={0}
            max={1}
            step={0.05}
            value={params.restitution}
            onChange={(v) => setParam('restitution', v)}
          />
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label>
            判定阈值 <span className="val">{params.collisionThreshold.toFixed(2)} × (r₁+r₂)</span>
          </label>
          <Slider
            min={0.5}
            max={1.5}
            step={0.05}
            value={params.collisionThreshold}
            onChange={(v) => setParam('collisionThreshold', v)}
          />
        </div>
        <div className="field">
          <label>软化长度 ε <span className="val">{params.softening.toExponential(2)} m</span></label>
          <Slider
            logarithmic
            min={1}
            max={1e10}
            value={Math.max(1, params.softening)}
            onChange={(v) => setParam('softening', Math.round(v))}
          />
        </div>
      </div>

      <SectionLabel>性能与轨迹</SectionLabel>
      <div className="field-row">
        <div className="field">
          <label>
            每帧计算预算 <span className="val">{params.stepBudgetMs} ms</span>
          </label>
          <Slider min={2} max={40} step={1} value={params.stepBudgetMs} onChange={(v) => setParam('stepBudgetMs', v)} />
        </div>
        <div className="field">
          <label>
            每帧最大步数 <span className="val">{params.maxStepsPerFrame}</span>
          </label>
          <Slider
            min={100}
            max={20000}
            step={100}
            value={params.maxStepsPerFrame}
            onChange={(v) => setParam('maxStepsPerFrame', v)}
          />
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label>
            轨迹长度 <span className="val">{params.trailLength} 点</span>
          </label>
          <Slider
            min={20}
            max={1200}
            step={20}
            value={params.trailLength}
            onChange={(v) => setParam('trailLength', v)}
          />
        </div>
        <div className="field">
          <label>
            采样间隔 <span className="val">每 {params.sampleEvery} 步</span>
          </label>
          <Slider
            min={1}
            max={120}
            step={1}
            value={params.sampleEvery}
            onChange={(v) => setParam('sampleEvery', v)}
          />
        </div>
      </div>

      <SectionLabel>显示</SectionLabel>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Toggle checked={showTrails} onChange={(v) => setShow('showTrails', v)} label="轨迹尾迹" />
        <Toggle checked={showOrbits} onChange={(v) => setShow('showOrbits', v)} label="密切轨道虚线" />
        <Toggle checked={showLabels} onChange={(v) => setShow('showLabels', v)} label="天体名称标签" />
        <Toggle checked={showVectors} onChange={(v) => setShow('showVectors', v)} label="速度/加速度/引力矢量" />
        <Toggle checked={showGrid} onChange={(v) => setShow('showGrid', v)} label="坐标网格" />
        <Toggle checked={showBarycenter} onChange={(v) => setShow('showBarycenter', v)} label="系统质心标记" />
      </div>

      <SectionLabel>数据</SectionLabel>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <Button
          variant="danger"
          onClick={async () => {
            if (confirm('清空全部已保存实验？此操作不可撤销。')) {
              await experimentDB.clear()
              useStore.getState().setExperiments([])
              pushToast('实验库已清空', '', 'warning')
            }
          }}
        >
          <Trash2 size={13} /> 清空实验库
        </Button>
        <span style={{ fontSize: 10, color: 'var(--dim)' }}>仅删除浏览器 IndexedDB 中的记录</span>
      </div>

      <p style={{ fontSize: 10, color: 'var(--dim)', marginTop: 16, lineHeight: 1.7 }}>
        软化参数 ε 仅用于避免距离趋近于零时的数值奇异，不属于真实物理；ε → 0 时恢复纯牛顿引力。
        修改 ε、引力求解器或 θ 会改变力律，系统会自动重建能量基线；其余参数不会。
      </p>
    </Modal>
  )
}

/* ============================ 帮助 ============================ */
export function HelpModal() {
  const open = useStore((s) => s.helpOpen)
  const toggle = useStore((s) => s.togglePanel)

  if (!open) return null

  return (
    <Modal
      title="使用说明与物理模型"
      subtitle="COSMOS v2 · 融合版 · Interactive Astrophysics Laboratory"
      onClose={() => toggle('helpOpen')}
      width={860}
      footer={
        <Button variant="primary" onClick={() => toggle('helpOpen')}>
          开始探索
        </Button>
      }
    >
      <SectionLabel>一分钟上手</SectionLabel>
      <ol style={{ margin: '0 0 8px', paddingLeft: 18, fontSize: 12, lineHeight: 2, color: 'var(--muted)' }}>
        <li>顶部切换实验模式（宇宙 / 双体 / 三体 / 碰撞 / 黑洞），每个模式载入对应默认实验。</li>
        <li>鼠标左键拖动旋转、滚轮缩放、右键平移；单击天体选中，双击让相机跟随。</li>
        <li>右侧「检查器」可直接编辑质量、半径、颜色、固定状态，以及最初的<strong>位置与速度</strong>（提交后自动暂停并重置轨迹）。</li>
        <li>底部控制播放/暂停/单步/恢复初始；右侧「系统」页可调积分器、Δt、碰撞模型、自适应步长与 Barnes–Hut。</li>
        <li>右上角：实验库、数据分析、物理自检、设置、帮助、保存实验。</li>
      </ol>

      <SectionLabel>快捷键</SectionLabel>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 11, color: 'var(--muted)' }}>
        <div><b style={{ color: 'var(--text)' }}>空格</b> · 播放 / 暂停</div>
        <div><b style={{ color: 'var(--text)' }}>S</b> · 单步推进（自动暂停）</div>
        <div><b style={{ color: 'var(--text)' }}>R</b> · 恢复初始状态</div>
        <div><b style={{ color: 'var(--text)' }}>F</b> · 适配视图</div>
        <div><b style={{ color: 'var(--text)' }}>G</b> · 透视 / 俯视切换</div>
        <div><b style={{ color: 'var(--text)' }}>P</b> · 保存当前画面为 PNG</div>
        <div><b style={{ color: 'var(--text)' }}>Esc</b> · 关闭弹层 / 抽屉</div>
        <div><b style={{ color: 'var(--text)' }}>?</b> · 打开本帮助</div>
      </div>

      <SectionLabel>物理模型</SectionLabel>
      <div style={{ fontSize: 11.5, lineHeight: 1.9, color: 'var(--muted)' }}>
        <p style={{ margin: '0 0 6px' }}>
          内部统一使用 SI 单位制：质量 kg、距离 m、时间 s、能量 J。显示单位（AU、M☉、km/s）仅在界面层换算。
        </p>
        <p style={{ margin: '0 0 6px' }}>
          <b style={{ color: 'var(--text)' }}>引力</b>：牛顿万有引力 F = Gm₁m₂/r²，含 Plummer 软化 ε；
          完整 N 体成对计算，每个天体都受其他所有天体作用，无单向中心引力近似。
          可选 Barnes–Hut 八叉树（θ 控制精度）把复杂度从 O(N²) 降到 O(N log N)。
        </p>
        <p style={{ margin: '0 0 6px' }}>
          <b style={{ color: 'var(--text)' }}>积分</b>：默认 Velocity Verlet（辛、时间可逆），另提供 Leapfrog(KDK)、
          RK4（四阶、非辛）与 Semi-implicit Euler。所有轨道均由加速度积分得到，无预设动画。
        </p>
        <p style={{ margin: '0 0 6px' }}>
          <b style={{ color: 'var(--text)' }}>自适应步长</b>：τ = √(d³/(G(m₁+m₂)))，取最近两体的动力学时间乘以安全系数 η，
          与设定 Δt 取较小者。近距离交会时自动缩小步长，避免能量爆掉。
        </p>
        <p style={{ margin: '0 0 6px' }}>
          <b style={{ color: 'var(--text)' }}>碰撞</b>：完全非弹性合并（质量/动量/体积守恒）、完全非弹性保留两体（共同质心速度）、
          弹性碰撞（恢复系数 e ∈ [0,1]）。固定天体按无穷大质量处理。不含潮汐、碎裂与连续碰撞检测。
        </p>
        <p style={{ margin: '0 0 6px' }}>
          <b style={{ color: 'var(--text)' }}>能量基线</b>：ΔE/E 相对基线 E₀ 计算。载入实验、编辑天体、
          非弹性碰撞或改变力律后基线会重建，界面会标注重建时刻与原因。
        </p>
        <p style={{ margin: 0 }}>
          <b style={{ color: 'var(--text)' }}>黑洞</b>：牛顿点质量 + 史瓦西半径 r_s = 2GM/c²；
          吸积盘与光子环是视觉模型，<b style={{ color: 'var(--warn)' }}>不是</b>广义相对论光线追踪。
        </p>
      </div>

      <SectionLabel>可视化说明</SectionLabel>
      <p style={{ fontSize: 11.5, lineHeight: 1.8, color: 'var(--muted)', margin: 0 }}>
        天体半径经过非线性压缩（视觉半径），否则真实比例下行星在恒星系尺度下不可见；
        位置与轨道按真实物理坐标线性缩放（1 AU = 34 场景单位）。轨迹与图表数据全部来自物理引擎实时输出。
      </p>
    </Modal>
  )
}

/* ============================ 关于 / 版本谱系 ============================ */
export function AboutModal() {
  const open = useStore((s) => s.aboutOpen)
  const toggle = useStore((s) => s.togglePanel)
  if (!open) return null
  return (
    <Modal
      title="COSMOS v2 · 融合版"
      subtitle="一个应用，两条实现血脉：GLM-5.4 与 Kimi K3.1 Pro 取长补短"
      onClose={() => toggle('aboutOpen')}
      width={760}
      footer={
        <>
          <a className="btn" href="https://github.com/zhiqi2210-sketch/cosmos" target="_blank" rel="noreferrer">
            <ExternalLink size={13} /> GitHub 仓库
          </a>
          <Button variant="primary" onClick={() => toggle('aboutOpen')}>
            关闭
          </Button>
        </>
      }
    >
      <p style={{ fontSize: 12, lineHeight: 1.9, color: 'var(--muted)', marginTop: 0 }}>
        同一份需求由两个模型各自实现后，v2 把两者的强项合并为一个工程：
        物理内核采用严格 SI 单位、可独立测试的架构（GLM-5.4 线），
        交互层引入完整的姿态编辑、失稳保护、导入校验与实验对比（Kimi K3.1 Pro 线），
        并新增自适应步长、Barnes–Hut、RK4、恢复系数与能量基线管理。
      </p>

      <SectionLabel>来源对照</SectionLabel>
      <div className="merge-table">
        <div className="merge-row">
          <span>物理内核 / 4 种积分器 / 12 个预设</span>
          <span className="badge accent">GLM-5.4</span>
        </div>
        <div className="merge-row">
          <span>程序化纹理、星云、吸积盘、光子环、后期特效</span>
          <span className="badge accent">GLM-5.4</span>
        </div>
        <div className="merge-row">
          <span>姿态编辑、失稳自动暂停、导入校验、逐体导出、实验对比</span>
          <span className="badge">Kimi K3.1 Pro</span>
        </div>
        <div className="merge-row">
          <span>自适应步长、Barnes–Hut、RK4、恢复系数、能量基线审计</span>
          <span className="badge warn">v2 新增</span>
        </div>
      </div>

      <SectionLabel>技术栈</SectionLabel>
      <p style={{ fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.8 }}>
        React 19 · TypeScript strict · Vite · Three.js / React Three Fiber · Zustand · Chart.js · IndexedDB ·
        Vitest（17 项物理自检）· 纯前端单文件产物，无后端、无外部贴图。
      </p>

      <div style={{ display: 'flex', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
        <a className="btn ghost" href="legacy/" target="_blank" rel="noreferrer">
          <Sparkles size={12} /> 查看 v1 两版原貌
        </a>
        <a className="btn ghost" href="glm-5.4/" target="_blank" rel="noreferrer">
          GLM-5.4 版
        </a>
        <a className="btn ghost" href="kimi-k3.1-pro/" target="_blank" rel="noreferrer">
          Kimi K3.1 Pro 版
        </a>
      </div>
    </Modal>
  )
}

/* ============================ 物理自检 ============================ */
export function TestPanel() {
  const open = useStore((s) => s.testsOpen)
  const toggle = useStore((s) => s.togglePanel)
  const [results, setResults] = useState<TestResult[]>([])
  const [ran, setRan] = useState(false)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    if (open && !ran) {
      setRunning(true)
      window.setTimeout(() => {
        setResults(runPhysicsTests())
        setRan(true)
        setRunning(false)
      }, 30)
    }
  }, [open, ran])

  if (!open) return null

  const passed = results.filter((r) => r.passed).length

  return (
    <Modal
      title="物理正确性自检"
      subtitle="Physics Self-Check · 17 项，独立于当前场景运行"
      onClose={() => toggle('testsOpen')}
      width={760}
      footer={
        <>
          <Button
            disabled={running}
            onClick={() => {
              setRunning(true)
              window.setTimeout(() => {
                setResults(runPhysicsTests())
                setRan(true)
                setRunning(false)
              }, 30)
            }}
          >
            <RefreshCw size={13} /> {running ? '运行中…' : '重新运行'}
          </Button>
          <Button variant="primary" onClick={() => toggle('testsOpen')}>
            关闭
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div style={{ flex: 1, height: 6, borderRadius: 3, background: 'rgba(120,160,255,0.12)', overflow: 'hidden' }}>
          <div
            style={{
              width: `${results.length ? (passed / results.length) * 100 : 0}%`,
              height: '100%',
              background: 'linear-gradient(90deg,#3ee6d8,#4ade80)',
              transition: 'width .3s',
            }}
          />
        </div>
        <span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--accent)' }}>
          {running ? '…' : `${passed}/${results.length}`}
        </span>
      </div>

      <div className="test-list">
        {results.map((r) => (
          <div key={r.id} className={`test-item ${r.passed ? 'pass' : 'fail'}`}>
            <div className="test-status">{r.passed ? <Check size={11} /> : <X size={11} />}</div>
            <div>
              <div className="test-name">
                测试 {r.id} · {r.name}
              </div>
              <div className="test-detail">
                {r.detail}
                {r.metric && <div className="test-metric">{r.metric}</div>}
              </div>
            </div>
          </div>
        ))}
        {!results.length && <div className="empty">正在运行自检…</div>}
      </div>

      <p style={{ fontSize: 10, color: 'var(--dim)', marginTop: 14, lineHeight: 1.7 }}>
        自检覆盖：两体引力大小、牛顿第三定律、能量/动量/角动量守恒、积分器精度对照、圆轨道闭合性、逃逸轨道、
        合并与弹性碰撞、完全非弹性保留两体、恢复系数能量损失、固定天体边界、自适应步长、Barnes–Hut 精度、
        RK4 单步精度、能量分解一致性。测试在独立的临时系统上运行，不影响当前实验。
      </p>
    </Modal>
  )
}
