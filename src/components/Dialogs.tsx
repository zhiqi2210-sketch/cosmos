import { useEffect, useState } from 'react'
import { Trash2, RefreshCw, Check, X } from 'lucide-react'
import { useStore } from '../store/useStore'
import { Modal, Button, SectionLabel, Slider, Toggle } from './ui'
import { runPhysicsTests, type TestResult } from '../validation/physicsTests'
import { experimentDB } from '../storage/db'
import { formatSpeedRate } from '../utils/format'
import { DEFAULT_PARAMS } from '../store/controller'

/* ============================ 设置 ============================ */
export function SettingsModal() {
  const open = useStore((s) => s.settingsOpen)
  const toggle = useStore((s) => s.togglePanel)
  const params = useStore((s) => s.params)
  const setParam = useStore((s) => s.setParam)
  const pushToast = useStore((s) => s.pushToast)
  const showTrails = useStore((s) => s.showTrails)
  const showOrbits = useStore((s) => s.showOrbits)
  const showLabels = useStore((s) => s.showLabels)
  const showVectors = useStore((s) => s.showVectors)
  const setShow = useStore((s) => s.setShow)

  if (!open) return null

  return (
    <Modal
      title="模拟设置"
      subtitle="Numerical Parameters · 修改后立即生效"
      onClose={() => toggle('settingsOpen')}
      width={620}
      footer={
        <>
          <Button
            onClick={() => {
              setParam('dt', DEFAULT_PARAMS.dt)
              setParam('integrator', DEFAULT_PARAMS.integrator)
              setParam('softening', DEFAULT_PARAMS.softening)
              setParam('collisionMode', DEFAULT_PARAMS.collisionMode)
              setParam('trailLength', DEFAULT_PARAMS.trailLength)
              pushToast('已恢复默认参数', '', 'info')
            }}
          >
            恢复默认
          </Button>
          <Button variant="primary" onClick={() => toggle('settingsOpen')}>
            完成
          </Button>
        </>
      }
    >
      <SectionLabel>数值积分</SectionLabel>
      <div className="field-row">
        <div className="field">
          <label>时间步长 Δt <span className="val">{params.dt} s</span></label>
          <Slider
            logarithmic
            min={60}
            max={86400 * 5}
            value={params.dt}
            onChange={(v) => setParam('dt', Math.round(v))}
            format={(v) => `${v >= 3600 ? (v / 3600).toFixed(1) + ' h' : v + ' s'}`}
          />
        </div>
        <div className="field">
          <label>积分算法</label>
          <select
            className="select"
            value={params.integrator}
            onChange={(e) => setParam('integrator', e.target.value as never)}
          >
            <option value="verlet">Velocity Verlet（默认）</option>
            <option value="leapfrog">Leapfrog / KDK</option>
            <option value="semiImplicit">Semi-implicit Euler</option>
          </select>
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label>软化长度 ε <span className="val">{params.softening.toExponential(2)} m</span></label>
          <Slider
            logarithmic
            min={1}
            max={1e10}
            value={params.softening}
            onChange={(v) => setParam('softening', Math.round(v))}
          />
        </div>
        <div className="field">
          <label>碰撞模型</label>
          <select
            className="select"
            value={params.collisionMode}
            onChange={(e) => setParam('collisionMode', e.target.value as never)}
          >
            <option value="merge">完全非弹性（合并）</option>
            <option value="elastic">弹性碰撞（e = 1）</option>
            <option value="none">关闭碰撞</option>
          </select>
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label>轨迹长度 <span className="val">{params.trailLength} 点</span></label>
          <Slider
            min={40}
            max={1600}
            step={20}
            value={params.trailLength}
            onChange={(v) => setParam('trailLength', v)}
          />
        </div>
        <div className="field">
          <label>每帧最大步数 <span className="val">{params.maxStepsPerFrame}</span></label>
          <Slider
            min={200}
            max={4000}
            step={100}
            value={params.maxStepsPerFrame}
            onChange={(v) => setParam('maxStepsPerFrame', v)}
          />
        </div>
      </div>

      <SectionLabel>显示</SectionLabel>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Toggle checked={showTrails} onChange={(v) => setShow('showTrails', v)} label="轨迹尾迹" />
        <Toggle checked={showOrbits} onChange={(v) => setShow('showOrbits', v)} label="密切轨道虚线" />
        <Toggle checked={showLabels} onChange={(v) => setShow('showLabels', v)} label="天体名称标签" />
        <Toggle checked={showVectors} onChange={(v) => setShow('showVectors', v)} label="速度/加速度/引力矢量" />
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
        软化参数 ε 仅用于避免距离趋近于零时的数值奇异，不属于真实物理；ε = 0 时恢复纯牛顿引力。
        减小 Δt 可提高精度，但会增加计算量；增大 Δt 可能导致能量漂移或轨道失真。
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
      subtitle="COSMOS · Interactive Astrophysics Laboratory v1.0"
      onClose={() => toggle('helpOpen')}
      width={820}
      footer={
        <Button variant="primary" onClick={() => toggle('helpOpen')}>
          开始探索
        </Button>
      }
    >
      <SectionLabel>快速开始</SectionLabel>
      <ol style={{ margin: '0 0 8px', paddingLeft: 18, fontSize: 12, lineHeight: 2, color: 'var(--muted)' }}>
        <li>顶部切换实验模式（宇宙 / 双体 / 三体 / 碰撞 / 黑洞），每个模式会载入对应默认实验。</li>
        <li>鼠标左键拖拽旋转视角，滚轮缩放，右键拖拽平移；点击天体选中，双击天体跟随。</li>
        <li>左侧「创建」添加天体，右侧「检查器」编辑质量、半径、颜色与固定状态。</li>
        <li>底部控制播放 / 暂停 / 单步 / 恢复初始状态，滑块调节模拟速度（天/秒）。</li>
        <li>右上角「保存实验」写入 IndexedDB，「实验管理」可载入、复制、导入导出。</li>
      </ol>

      <SectionLabel>快捷键</SectionLabel>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 11, color: 'var(--muted)' }}>
        <div><b style={{ color: 'var(--text)' }}>空格</b> · 播放 / 暂停</div>
        <div><b style={{ color: 'var(--text)' }}>S</b> · 单步推进</div>
        <div><b style={{ color: 'var(--text)' }}>R</b> · 恢复初始状态</div>
        <div><b style={{ color: 'var(--text)' }}>F</b> · 适配视图</div>
      </div>

      <SectionLabel>物理模型</SectionLabel>
      <div style={{ fontSize: 11.5, lineHeight: 1.9, color: 'var(--muted)' }}>
        <p style={{ margin: '0 0 6px' }}>
          内部统一使用 SI 单位制：质量 kg、距离 m、时间 s、能量 J。显示单位（AU、M☉、km/s）仅在界面层换算。
        </p>
        <p style={{ margin: '0 0 6px' }}>
          <b style={{ color: 'var(--text)' }}>引力</b>：牛顿万有引力 F = Gm₁m₂/r²，完整 N 体成对计算，
          每个天体都受到其他所有天体的作用（无单向中心引力近似）。
        </p>
        <p style={{ margin: '0 0 6px' }}>
          <b style={{ color: 'var(--text)' }}>积分</b>：默认 Velocity Verlet（辛积分、时间可逆），
          另提供 Leapfrog(KDK) 与 Semi-implicit Euler 作为对照。所有轨道均由加速度积分得到，无预设动画。
        </p>
        <p style={{ margin: '0 0 6px' }}>
          <b style={{ color: 'var(--text)' }}>软化</b>：ε 仅用于避免 r→0 的数值奇异，可在设置中调整，ε=0 为纯牛顿引力。
        </p>
        <p style={{ margin: '0 0 6px' }}>
          <b style={{ color: 'var(--text)' }}>碰撞</b>：完全非弹性合并满足动量守恒与等密度体积守恒；
          弹性碰撞沿法线施加冲量（恢复系数 e=1）。不包含潮汐、碎裂、熔融等真实过程。
        </p>
        <p style={{ margin: '0 0 6px' }}>
          <b style={{ color: 'var(--text)' }}>密切轨道</b>：以系统最重天体为中心，由当前位置/速度解出的瞬时二体轨道，
          多体环境下只是近似，用于定性观察。
        </p>
        <p style={{ margin: 0 }}>
          <b style={{ color: 'var(--text)' }}>黑洞</b>：第一版采用牛顿近似（r_s = 2GM/c² 计算事件视界），
          背景引力透镜使用弱场偏折 α ≈ 2r_s/(D·sinθ) 的视觉近似，<b style={{ color: 'var(--warn)' }}>不是</b>广义相对论光线追踪。
          吸积盘为着色器视觉效果，非辐射转移计算。
        </p>
      </div>

      <SectionLabel>可视化说明</SectionLabel>
      <p style={{ fontSize: 11.5, lineHeight: 1.8, color: 'var(--muted)', margin: 0 }}>
        天体半径经过非线性压缩（视觉半径），否则真实比例下行星在恒星系尺度下不可见；
        位置与轨道仍按真实物理坐标线性缩放显示。轨迹与图表数据全部来自物理引擎实时输出。
      </p>
    </Modal>
  )
}

/* ============================ 物理自检 ============================ */
export function TestPanel() {
  const open = useStore((s) => s.testsOpen)
  const toggle = useStore((s) => s.togglePanel)
  const [results, setResults] = useState<TestResult[]>([])
  const [ran, setRan] = useState(false)

  useEffect(() => {
    if (open && !ran) {
      setResults(runPhysicsTests())
      setRan(true)
    }
  }, [open, ran])

  if (!open) return null

  const passed = results.filter((r) => r.passed).length

  return (
    <Modal
      title="物理正确性自检"
      subtitle="Physics Self-Check · 独立于当前场景运行"
      onClose={() => toggle('testsOpen')}
      width={720}
      footer={
        <>
          <Button
            onClick={() => {
              setResults(runPhysicsTests())
              setRan(true)
            }}
          >
            <RefreshCw size={13} /> 重新运行
          </Button>
          <Button variant="primary" onClick={() => toggle('testsOpen')}>
            关闭
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div
          style={{
            flex: 1,
            height: 6,
            borderRadius: 3,
            background: 'rgba(120,160,255,0.12)',
            overflow: 'hidden',
          }}
        >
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
          {passed}/{results.length}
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
      </div>

      <p style={{ fontSize: 10, color: 'var(--dim)', marginTop: 14, lineHeight: 1.7 }}>
        自检覆盖：两体引力、牛顿第三定律、能量守恒、积分器精度对照、动量/角动量守恒、圆轨道闭合性、
        逃逸轨道、非弹性/弹性碰撞。测试在独立的临时天体系统上运行，不影响当前实验。
      </p>
    </Modal>
  )
}
