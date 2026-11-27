import { useMemo } from 'react'
import { Crosshair, Trash2, Copy, Activity, Settings2 } from 'lucide-react'
import { useStore } from '../store/useStore'
import {
  formatMass,
  formatRadius,
  formatDistance,
  formatSpeed,
  formatAcceleration,
  formatEnergy,
  formatMomentum,
  formatAngularMomentum,
  formatSimTime,
  sci,
} from '../utils/format'
import { bodyEnergies } from '../physics/conservation'
import { findPrimary, solveOsculatingOrbit } from '../physics/orbit'
import { G, AU, SOLAR_MASS, SOLAR_RADIUS, EARTH_MASS } from '../physics/constants'
import { TYPE_LABEL } from '../physics/body'
import { Button, IconButton, SectionLabel, Stat, Toggle, NumberField, Segmented } from './ui'
import type { Body } from '../types'

function Inspector() {
  const uiTick = useStore((s) => s.uiTick)
  const selectedId = useStore((s) => s.selectedId)
  const bodies = useStore((s) => s.bodies)
  const updateBody = useStore((s) => s.updateBody)
  const removeBody = useStore((s) => s.removeBody)
  const duplicateBody = useStore((s) => s.duplicateBody)
  const focusBody = useStore((s) => s.focusBody)
  const params = useStore((s) => s.params)
  void uiTick

  const body = bodies.find((b) => b.id === selectedId) ?? null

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
    // 系统质心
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
  }, [body, bodies, params.softening])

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
        <span
          className="body-swatch"
          style={{ background: body.color, color: body.color, width: 11, height: 11 }}
        />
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

      <SectionLabel>物理属性</SectionLabel>
      <div className="field-row">
        <NumberField
          label="质量"
          unit={massFmt.unit}
          value={body.mass}
          scale={massScale}
          precision={4}
          onChange={(v) => updateBody(body.id, { mass: v })}
        />
        <NumberField
          label="半径"
          unit={radiusFmt.unit}
          value={body.radius}
          scale={radiusScale}
          precision={3}
          onChange={(v) => updateBody(body.id, { radius: v })}
        />
      </div>
      <div className="field-row">
        <div className="field">
          <label>颜色</label>
          <input
            type="color"
            value={body.color}
            onChange={(e) => updateBody(body.id, { color: e.target.value })}
          />
        </div>
        <div className="field" style={{ justifyContent: 'flex-end' }}>
          <Toggle
            checked={body.isStatic}
            onChange={(v) => updateBody(body.id, { isStatic: v })}
            label="固定不动"
          />
        </div>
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
      ) : orbit && (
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
            <Stat label="远点距" value={orbit.apoapsis ? (orbit.apoapsis / AU).toFixed(3) : '∞'} unit={orbit.apoapsis ? 'AU' : ''} />
          </div>
          <p style={{ fontSize: 9.5, color: 'var(--dim)', marginTop: 8, lineHeight: 1.6 }}>
            以系统中最重的天体为参考中心解出的二体密切轨道，多体环境下仅为瞬时近似。
          </p>
        </>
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
  const showTrails = useStore((s) => s.showTrails)
  const showOrbits = useStore((s) => s.showOrbits)
  const showLabels = useStore((s) => s.showLabels)
  const showVectors = useStore((s) => s.showVectors)
  const setShow = useStore((s) => s.setShow)
  void uiTick

  const t = formatSimTime(simTime)
  const pmag = Math.hypot(snapshot.Px, snapshot.Py, snapshot.Pz)
  const lmag = Math.hypot(snapshot.Lx, snapshot.Ly, snapshot.Lz)

  return (
    <div className="panel-body">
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

      <SectionLabel>数值参数</SectionLabel>
      <div className="field-row">
        <div className="field">
          <label>时间步长 <span className="val">s</span></label>
          <input
            className="input"
            value={params.dt}
            onChange={(e) => {
              const v = Number(e.target.value)
              if (Number.isFinite(v) && v > 0) setParam('dt', v)
            }}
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
            <option value="semiImplicit">Semi-implicit Euler</option>
          </select>
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label>软化 ε <span className="val">m</span></label>
          <input
            className="input"
            value={params.softening.toExponential(2)}
            onChange={(e) => {
              const v = Number(e.target.value)
              if (Number.isFinite(v) && v >= 0) setParam('softening', v)
            }}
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
            <option value="elastic">弹性碰撞</option>
            <option value="none">关闭</option>
          </select>
        </div>
      </div>

      <SectionLabel>显示</SectionLabel>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <Toggle checked={showTrails} onChange={(v) => setShow('showTrails', v)} label="轨迹尾迹" />
        <Toggle checked={showOrbits} onChange={(v) => setShow('showOrbits', v)} label="密切轨道" />
        <Toggle checked={showLabels} onChange={(v) => setShow('showLabels', v)} label="名称标签" />
        <Toggle checked={showVectors} onChange={(v) => setShow('showVectors', v)} label="矢量箭头" />
      </div>

      <SectionLabel>系统构成</SectionLabel>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {bodies.slice(0, 12).map((b) => (
          <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 10 }}>
            <span style={{ width: 6, height: 6, borderRadius: 3, background: b.color }} />
            <span style={{ flex: 1, color: 'var(--muted)' }}>{b.name}</span>
            <span style={{ fontFamily: 'var(--mono)', color: 'var(--dim)' }}>
              {formatMass(b.mass).value} {formatMass(b.mass).unit}
            </span>
          </div>
        ))}
        {bodies.length > 12 && (
          <div style={{ fontSize: 9, color: 'var(--dim)' }}>… 以及其他 {bodies.length - 12} 个天体</div>
        )}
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
