import { useEffect, useMemo, useRef, useState } from 'react'
import { Crosshair, Trash2, Copy, Activity, Settings2, RotateCcw, Ruler, Zap } from 'lucide-react'
import { useStore } from '../store/useStore'
import {
  formatMass,
  formatRadius,
  formatDistance,
  formatSpeed,
  formatSimTime,
  sci,
} from '../utils/format'
import { bodyEnergies } from '../physics/conservation'
import { findPrimary, solveOsculatingOrbit } from '../physics/orbit'
import { G, AU, SOLAR_MASS, SOLAR_RADIUS, EARTH_MASS } from '../physics/constants'
import { TYPE_LABEL } from '../physics/body'
import { Button, SectionLabel, Stat, Toggle, NumberField, Segmented, Slider } from './ui'
import type { Body, BodyType } from '../types'

/* ------------------------------------------------------------------ *
 * 三轴输入：失焦/回车提交，非法值就地报错，不打断正在进行的模拟
 * ------------------------------------------------------------------ */
function TripleInput({
  label,
  unit,
  values,
  scale,
  digits,
  onCommit,
}: {
  label: string
  unit: string
  values: [number, number, number]
  scale: number
  digits: number
  onCommit: (v: [number, number, number] | null) => void
}) {
  const fmt = (v: number) => (Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? (v / scale).toExponential(4) : (v / scale).toFixed(digits))
  const [draft, setDraft] = useState<string[]>(() => values.map(fmt))
  const [focused, setFocused] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!focused) {
      setDraft(values.map(fmt))
      setError(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values[0], values[1], values[2], focused])

  const commit = () => {
    const nums = draft.map((d) => Number(d))
    if (nums.some((n) => !Number.isFinite(n))) {
      setError('需要三个有限数值')
      onCommit(null)
      return
    }
    setError(null)
    const scaled: [number, number, number] = [nums[0] * scale, nums[1] * scale, nums[2] * scale]
    // 没有实际改动就什么都不做：避免「点进再点出」触发暂停与基线重建
    const changed = scaled.some((v, i) => Math.abs(v - values[i]) > Math.max(1e-9, Math.abs(values[i]) * 1e-6))
    if (!changed) {
      setDraft(values.map(fmt))
      return
    }
    onCommit(scaled)
  }

  return (
    <div className="field" style={{ marginBottom: 0 }}>
      <label>
        {label} <span className="val">{unit}</span>
      </label>
      <div className="triple-input">
        {(['X', 'Y', 'Z'] as const).map((axis, i) => (
          <input
            key={axis}
            className="input"
            value={draft[i]}
            placeholder={axis}
            onFocus={() => setFocused(true)}
            onChange={(e) => {
              const next = [...draft]
              next[i] = e.target.value
              setDraft(next)
            }}
            onBlur={() => {
              setFocused(false)
              commit()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
              if (e.key === 'Escape') {
                setDraft(values.map(fmt))
                setError(null)
                ;(e.target as HTMLInputElement).blur()
              }
            }}
          />
        ))}
      </div>
      {error && <div className="field-error">{error}</div>}
    </div>
  )
}

function Inspector() {
  const uiTick = useStore((s) => s.uiTick)
  const selectedId = useStore((s) => s.selectedId)
  const bodies = useStore((s) => s.bodies)
  const bodiesVersion = useStore((s) => s.bodiesVersion)
  const paused = useStore((s) => s.paused)
  const updateBody = useStore((s) => s.updateBody)
  const updateBodyPhysics = useStore((s) => s.updateBodyPhysics)
  const resetBodyToInitial = useStore((s) => s.resetBodyToInitial)
  const removeBody = useStore((s) => s.removeBody)
  const duplicateBody = useStore((s) => s.duplicateBody)
  const focusBody = useStore((s) => s.focusBody)
  const params = useStore((s) => s.params)
  void uiTick

  const body = bodies.find((b) => b.id === selectedId) ?? null

  // 实时读数：依赖 uiTick（10 Hz），而不是被就地 mutate 的 body 引用
  const info = useMemo(() => {
    if (!body) return null
    const v = Math.hypot(body.velocity.x, body.velocity.y, body.velocity.z)
    const a = Math.hypot(body.acceleration.x, body.acceleration.y, body.acceleration.z)
    const { kinetic, potential } = bodyEnergies(body, bodies, G, params.softening)
    const primary = findPrimary(body, bodies)
    const orbit = primary ? solveOsculatingOrbit(body, primary) : null
    const distToPrimary = primary
      ? Math.hypot(
          body.position.x - primary.position.x,
          body.position.y - primary.position.y,
          body.position.z - primary.position.z,
        )
      : 0
    let M = 0
    let cx = 0
    let cy = 0
    let cz = 0
    for (const b of bodies) {
      M += b.mass
      cx += b.position.x * b.mass
      cy += b.position.y * b.mass
      cz += b.position.z * b.mass
    }
    const distToBary = M > 0 ? Math.hypot(body.position.x - cx / M, body.position.y - cy / M, body.position.z - cz / M) : 0
    return { v, a, kinetic, potential, orbit, distToPrimary, distToBary, primary }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body, bodies, params.softening, uiTick])

  if (!body || !info) {
    return (
      <div className="panel-body">
        <div className="empty" style={{ marginTop: 40 }}>
          <Crosshair size={22} style={{ opacity: 0.4 }} />
          <b>未选中天体</b>
          <span>点击场景中的天体，或在左侧列表中选择</span>
        </div>
      </div>
    )
  }

  const massFmt = formatMass(body.mass)
  const radiusFmt = formatRadius(body.radius)
  const massScale = massFmt.unit === 'M☉' ? SOLAR_MASS : massFmt.unit === 'M⊕' ? EARTH_MASS : 1
  const radiusScale = radiusFmt.unit === 'R☉' ? SOLAR_RADIUS : 1000
  const orbit = info.orbit
  const isPrimary = info.primary ? info.primary.mass < body.mass : true

  return (
    <div className="panel-body">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <span className="body-swatch" style={{ background: body.color, color: body.color, width: 11, height: 11 }} />
        <input
          className="input"
          value={body.name}
          onChange={(e) => updateBody(body.id, { name: e.target.value })}
          style={{ flex: 1, height: 28 }}
        />
        <span className="badge accent">{TYPE_LABEL[body.type]}</span>
      </div>

      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        <Button size="sm" onClick={() => focusBody(body.id)} style={{ flex: 1 }}>
          <Crosshair size={12} /> 聚焦
        </Button>
        <Button size="sm" onClick={() => duplicateBody(body.id)} style={{ flex: 1 }}>
          <Copy size={12} /> 复制
        </Button>
        <Button size="sm" variant="danger" onClick={() => removeBody(body.id)} style={{ flex: 1 }}>
          <Trash2 size={12} /> 删除
        </Button>
      </div>

      {!paused && (
        <div className="inline-hint">
          <Zap size={11} /> 模拟运行中。修改质量/姿态会先暂停，并把修改后的状态设为新的初始条件。
        </div>
      )}

      <SectionLabel>物理属性</SectionLabel>
      <div className="field-row">
        <NumberField
          label="质量"
          unit={massFmt.unit}
          value={body.mass}
          scale={massScale}
          precision={4}
          min={1e-6}
          onChange={(v) => updateBodyPhysics(body.id, { mass: v })}
        />
        <NumberField
          label="半径"
          unit={radiusFmt.unit}
          value={body.radius}
          scale={radiusScale}
          precision={3}
          min={1}
          onChange={(v) => updateBodyPhysics(body.id, { radius: v })}
        />
      </div>
      <div className="field-row">
        <div className="field">
          <label>颜色</label>
          <input type="color" value={body.color} onChange={(e) => updateBody(body.id, { color: e.target.value })} />
        </div>
        <div className="field">
          <label>类型</label>
          <select
            className="select"
            value={body.type}
            onChange={(e) => updateBody(body.id, { type: e.target.value as BodyType })}
          >
            {(Object.keys(TYPE_LABEL) as BodyType[]).map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 4 }}>
        <Toggle
          checked={body.isStatic}
          onChange={(v) => updateBodyPhysics(body.id, { isStatic: v })}
          label="固定不动"
        />
        <Toggle
          checked={body.collisionEnabled}
          onChange={(v) => updateBody(body.id, { collisionEnabled: v })}
          label="参与碰撞"
        />
      </div>

      <SectionLabel>姿态 · 提交后暂停并设为新初始条件</SectionLabel>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} key={`${body.id}-${bodiesVersion}`}>
        <TripleInput
          label="位置"
          unit="AU"
          values={[body.position.x, body.position.y, body.position.z]}
          scale={AU}
          digits={6}
          onCommit={(v) => {
            if (!v) return
            updateBodyPhysics(body.id, { position: { x: v[0], y: v[1], z: v[2] } })
          }}
        />
        <TripleInput
          label="速度"
          unit="km/s"
          values={[body.velocity.x, body.velocity.y, body.velocity.z]}
          scale={1000}
          digits={6}
          onCommit={(v) => {
            if (!v) return
            updateBodyPhysics(body.id, { velocity: { x: v[0], y: v[1], z: v[2] } })
          }}
        />
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
        <Button size="sm" onClick={() => resetBodyToInitial(body.id)} style={{ flex: 1 }}>
          <RotateCcw size={12} /> 恢复该天体初始姿态
        </Button>
        <Button
          size="sm"
          onClick={() => {
            const primary = info.primary
            if (!primary) return
            const r = Math.hypot(body.position.x, body.position.y, body.position.z) || AU
            const v = Math.sqrt((G * primary.mass) / r)
            const rho = Math.hypot(body.position.x, body.position.z) || 1
            updateBodyPhysics(body.id, {
              velocity: {
                x: (body.position.z / rho) * v,
                y: 0,
                z: (-body.position.x / rho) * v,
              },
            })
          }}
          title="以当前位置相对系统主天体计算圆轨道速度（XZ 平面，顺行）"
          style={{ flex: 1 }}
        >
          <Ruler size={12} /> 设为圆轨道
        </Button>
      </div>

      <SectionLabel>实时状态</SectionLabel>
      <div className="stat-grid">
        <Stat label="速度" value={formatSpeed(info.v).value} unit="km/s" tone="accent" />
        <Stat label="加速度" value={sci(info.a, 2)} unit="m/s²" />
        <Stat label="动能" value={sci(info.kinetic, 2)} unit="J" />
        <Stat label="势能" value={sci(info.potential, 2)} unit="J" />
        {(() => {
          const d = formatDistance(Math.hypot(body.position.x, body.position.y, body.position.z))
          return <Stat label="距原点" value={d.value} unit={d.unit} />
        })()}
        {(() => {
          const d = formatDistance(isPrimary ? info.distToBary : info.distToPrimary)
          return <Stat label={isPrimary ? '距系统质心' : '距中心天体'} value={d.value} unit={d.unit} />
        })()}
      </div>

      {isPrimary ? (
        <>
          <SectionLabel>系统主天体</SectionLabel>
          <p style={{ fontSize: 10, color: 'var(--dim)', lineHeight: 1.7 }}>
            该天体是当前系统中质量最大的天体，其他天体的密切轨道以它为参考中心解算。
            系统总动量与角动量在「系统」标签页查看。
          </p>
        </>
      ) : (
        orbit && (
          <>
            <SectionLabel>密切轨道（瞬时开普勒近似）</SectionLabel>
            <div className="stat-grid">
              <Stat label="半长轴 a" value={orbit.aAU.toFixed(3)} unit="AU" />
              <Stat label="偏心率 e" value={orbit.e.toFixed(4)} tone={orbit.e > 1 ? 'warn' : undefined} />
              <Stat label="轨道倾角 i" value={orbit.inc.toFixed(2)} unit="°" />
              <Stat
                label="周期 T"
                value={orbit.period ? formatSimTime(orbit.period).value : '—'}
                unit={orbit.period ? formatSimTime(orbit.period).unit : ''}
              />
              <Stat label="近点距" value={(orbit.periapsis / AU).toFixed(3)} unit="AU" />
              <Stat
                label="远点距"
                value={orbit.apoapsis ? (orbit.apoapsis / AU).toFixed(3) : '∞'}
                unit={orbit.apoapsis ? 'AU' : ''}
              />
            </div>
            <p style={{ fontSize: 9.5, color: 'var(--dim)', marginTop: 8, lineHeight: 1.6 }}>
              以系统中最重的天体为参考中心解出的二体密切轨道，多体环境下仅为瞬时近似。
            </p>
          </>
        )
      )}
    </div>
  )
}

function SystemPanel() {
  const uiTick = useStore((s) => s.uiTick)
  const snapshot = useStore((s) => s.snapshot)
  const simTime = useStore((s) => s.simTime)
  const bodies = useStore((s) => s.bodies)
  const params = useStore((s) => s.params)
  const setParam = useStore((s) => s.setParam)
  const rebaseline = useStore((s) => s.rebaselineEnergy)
  const clearTrails = useStore((s) => s.clearTrails)
  const baselineAt = useStore((s) => s.baselineAt)
  const baselineReason = useStore((s) => s.baselineReason)
  const showTrails = useStore((s) => s.showTrails)
  const showOrbits = useStore((s) => s.showOrbits)
  const showLabels = useStore((s) => s.showLabels)
  const showVectors = useStore((s) => s.showVectors)
  const showGrid = useStore((s) => s.showGrid)
  const showBarycenter = useStore((s) => s.showBarycenter)
  const setShow = useStore((s) => s.setShow)
  void uiTick

  const t = formatSimTime(simTime)
  const pmag = Math.hypot(snapshot.Px, snapshot.Py, snapshot.Pz)
  const lmag = Math.hypot(snapshot.Lx, snapshot.Ly, snapshot.Lz)
  const dtEff = snapshot.effectiveDt || params.dt

  return (
    <div className="panel-body">
      <SectionLabel>运行诊断</SectionLabel>
      <div className="stat-grid">
        <Stat
          label="有效 Δt"
          value={dtEff >= 3600 ? (dtEff / 3600).toFixed(2) : dtEff.toFixed(1)}
          unit={dtEff >= 3600 ? 'h' : 's'}
          tone={params.adaptive && dtEff < params.dt * 0.98 ? 'warn' : undefined}
        />
        <Stat label="步数 / 秒" value={snapshot.stepsPerSecond < 10 ? snapshot.stepsPerSecond.toFixed(1) : Math.round(snapshot.stepsPerSecond)} />
        <Stat label="本帧步数" value={snapshot.stepsLastFrame} />
        <Stat label="求解器" value={params.gravityModel === 'direct' ? '直接 O(N²)' : `BH θ=${params.theta.toFixed(2)}`} />
      </div>
      {snapshot.throttled && (
        <div className="inline-hint warn">
          <Activity size={11} /> 计算预算已满：模拟时间推进慢于请求速度。可增大计算预算、减小天体数，或切换到 Barnes–Hut。
        </div>
      )}

      <SectionLabel>系统守恒量</SectionLabel>
      <div className="stat-grid">
        <Stat label="动能 K" value={sci(snapshot.K, 3)} unit="J" />
        <Stat label="势能 U" value={sci(snapshot.U, 3)} unit="J" />
        <Stat label="机械能 E" value={sci(snapshot.E, 3)} unit="J" tone="accent" />
        <Stat
          label="相对能量误差"
          value={`${(snapshot.energyError * 100).toExponential(2)}%`}
          tone={snapshot.energyError > 1e-3 ? 'warn' : undefined}
        />
        <Stat label="|动量 P|" value={sci(pmag, 3)} unit="kg·m/s" />
        <Stat label="|角动量 L|" value={sci(lmag, 3)} unit="kg·m²/s" />
        <Stat label="天体数" value={snapshot.bodyCount} />
        <Stat label="模拟时间" value={t.value} unit={t.unit} />
      </div>
      <div className="baseline-note">
        基线 E₀ = {sci(snapshot.E0, 3)} J · 建立于 {formatSimTime(baselineAt).value} {formatSimTime(baselineAt).unit}
        <br />
        原因：{baselineReason}
        <div style={{ marginTop: 6 }}>
          <Button size="sm" onClick={() => rebaseline('手动重建')}>
            <RotateCcw size={11} /> 重建能量基线
          </Button>
        </div>
      </div>

      <SectionLabel>积分与自适应</SectionLabel>
      <div className="field-row">
        <div className="field">
          <label>
            Δt <span className="val">s</span>
          </label>
          <input
            className="input"
            defaultValue={params.dt}
            key={`dt-${params.dt}`}
            onBlur={(e) => {
              const v = Number(e.target.value)
              if (Number.isFinite(v) && v > 0 && v < 86400 * 365) setParam('dt', v)
            }}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
        </div>
        <div className="field">
          <label>积分器</label>
          <select
            className="select"
            value={params.integrator}
            onChange={(e) => setParam('integrator', e.target.value as never)}
          >
            <option value="verlet">Velocity Verlet</option>
            <option value="leapfrog">Leapfrog (KDK)</option>
            <option value="rk4">Runge–Kutta 4</option>
            <option value="semiImplicit">Semi-implicit Euler</option>
          </select>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
        <Toggle checked={params.adaptive} onChange={(v) => setParam('adaptive', v)} label={`自适应步长 η=${params.adaptiveEta.toFixed(3)}`} />
        <Toggle
          checked={params.gravityModel === 'barnesHut'}
          onChange={(v) => setParam('gravityModel', v ? 'barnesHut' : 'direct')}
          label={`Barnes–Hut θ=${params.theta.toFixed(2)}`}
        />
      </div>
      {params.adaptive && (
        <div className="field" style={{ marginBottom: 8 }}>
          <label>
            安全系数 η <span className="val">{params.adaptiveEta.toFixed(3)}</span>
          </label>
          <Slider min={0.002} max={0.2} step={0.002} value={params.adaptiveEta} onChange={(v) => setParam('adaptiveEta', v)} />
        </div>
      )}
      {params.gravityModel === 'barnesHut' && (
        <div className="field" style={{ marginBottom: 8 }}>
          <label>
            张开角 θ <span className="val">{params.theta.toFixed(2)}</span>
          </label>
          <Slider min={0.2} max={1.2} step={0.05} value={params.theta} onChange={(v) => setParam('theta', v)} />
        </div>
      )}

      <SectionLabel>碰撞</SectionLabel>
      <div className="field-row">
        <div className="field">
          <label>模型</label>
          <select
            className="select"
            value={params.collisionMode}
            onChange={(e) => setParam('collisionMode', e.target.value as never)}
          >
            <option value="merge">完全非弹性（合并）</option>
            <option value="inelastic">完全非弹性（保留两体）</option>
            <option value="elastic">弹性（恢复系数）</option>
            <option value="none">关闭</option>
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

      <SectionLabel>显示</SectionLabel>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <Toggle checked={showTrails} onChange={(v) => setShow('showTrails', v)} label="轨迹尾迹" />
        <Toggle checked={showOrbits} onChange={(v) => setShow('showOrbits', v)} label="密切轨道" />
        <Toggle checked={showLabels} onChange={(v) => setShow('showLabels', v)} label="名称标签" />
        <Toggle checked={showVectors} onChange={(v) => setShow('showVectors', v)} label="矢量箭头" />
        <Toggle checked={showGrid} onChange={(v) => setShow('showGrid', v)} label="坐标网格" />
        <Toggle checked={showBarycenter} onChange={(v) => setShow('showBarycenter', v)} label="质心标记" />
      </div>
      <Button size="sm" onClick={clearTrails} style={{ marginTop: 10 }}>
        <RotateCcw size={11} /> 清空轨迹与历史（保留当前状态为新基线）
      </Button>

      <SectionLabel>系统构成</SectionLabel>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {bodies.slice(0, 14).map((b) => (
          <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 10 }}>
            <span style={{ width: 6, height: 6, borderRadius: 3, background: b.color }} />
            <span style={{ flex: 1, color: 'var(--muted)' }}>{b.name}</span>
            <span style={{ fontFamily: 'var(--mono)', color: 'var(--dim)' }}>
              {formatMass(b.mass).value} {formatMass(b.mass).unit}
            </span>
          </div>
        ))}
        {bodies.length > 14 && <div style={{ fontSize: 9, color: 'var(--dim)' }}>… 以及其他 {bodies.length - 14} 个天体</div>}
      </div>
    </div>
  )
}

export default function RightPanel() {
  const tab = useStore((s) => s.rightTab)
  const setTab = useStore((s) => s.setRightTab)
  const mobilePanel = useStore((s) => s.mobilePanel)
  const energyError = useStore((s) => s.snapshot.energyError)
  const bodyCount = useStore((s) => s.bodies.length)

  return (
    <aside className={`panel panel-right ${mobilePanel === 'right' ? 'open' : ''}`}>
      <div className="panel-head">
        <span className="panel-title">
          <b>检查器</b>
        </span>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          {energyError > 1e-3 && <span className="badge warn">ΔE {(energyError * 100).toFixed(2)}%</span>}
          <Segmented
            size="sm"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'inspector', label: '天体' },
              { value: 'system', label: `系统 ${bodyCount}` },
            ]}
          />
        </div>
      </div>
      {tab === 'inspector' ? <Inspector /> : <SystemPanel />}
    </aside>
  )
}
