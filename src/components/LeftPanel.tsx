import { useMemo, useState } from 'react'
import { Crosshair, Copy, Trash2, Plus, Maximize2, Sparkles, Orbit } from 'lucide-react'
import { useStore } from '../store/useStore'
import type { Body, BodyType } from '../types'
import { formatMass, formatSpeed } from '../utils/format'
import { AU, circularVelocity } from '../physics/constants'
import { createBody, TYPE_LABEL } from '../physics/body'
import { CELESTIAL_PRESETS, PRESET_MAP } from '../celestial/presets'
import { SYSTEM_PRESETS } from '../physics/presets'
import { Button, IconButton, Segmented, Toggle } from './ui'

const TYPE_ORDER: Record<BodyType, number> = {
  blackhole: 0,
  star: 1,
  planet: 2,
  moon: 3,
  comet: 4,
  asteroid: 5,
}

function BodyList() {
  const bodies = useStore((s) => s.bodies)
  const [showAsteroids, setShowAsteroids] = useState(false)
  const selectedId = useStore((s) => s.selectedId)
  const selectBody = useStore((s) => s.selectBody)
  const focusBody = useStore((s) => s.focusBody)
  const duplicateBody = useStore((s) => s.duplicateBody)
  const removeBody = useStore((s) => s.removeBody)
  const requestFit = useStore((s) => s.requestFit)

  const sorted = useMemo(
    () =>
      [...bodies].sort((a, b) => {
        const t = TYPE_ORDER[a.type] - TYPE_ORDER[b.type]
        if (t !== 0) return t
        return b.mass - a.mass
      }),
    [bodies],
  )

  const asteroidCount = bodies.filter((b) => b.type === 'asteroid').length
  const visible = showAsteroids ? sorted : sorted.filter((b) => b.type !== 'asteroid')

  return (
    <>
      <div className="panel-body">
        <div className="body-list">
          {visible.map((b) => (
            <div
              key={b.id}
              className={`body-row ${b.id === selectedId ? 'selected' : ''}`}
              onClick={() => selectBody(b.id)}
              onDoubleClick={() => focusBody(b.id)}
            >
              <span className="body-swatch" style={{ background: b.color, color: b.color }} />
              <div className="body-row-main">
                <div className="body-row-name">
                  {b.name}
                  {b.isStatic && <span className="badge">固定</span>}
                </div>
                <div className="body-row-meta">
                  {formatMass(b.mass).value} {formatMass(b.mass).unit} ·{' '}
                  {formatSpeed(Math.hypot(b.velocity.x, b.velocity.y, b.velocity.z)).value} km/s
                </div>
              </div>
              <div className="body-row-actions" onClick={(e) => e.stopPropagation()}>
                <button className="mini-btn" title="聚焦" onClick={() => focusBody(b.id)}>
                  <Crosshair size={12} />
                </button>
                <button className="mini-btn" title="复制" onClick={() => duplicateBody(b.id)}>
                  <Copy size={12} />
                </button>
                <button
                  className="mini-btn danger"
                  title="删除"
                  onClick={() => removeBody(b.id)}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
          {!bodies.length && <div className="empty"><b>暂无天体</b><span>在「创建」中添加第一个天体</span></div>}
        </div>
        {asteroidCount > 0 && (
          <button
            className="chip"
            style={{ width: '100%', marginTop: 10, justifyContent: 'center', display: 'flex' }}
            onClick={() => setShowAsteroids((v) => !v)}
          >
            {showAsteroids ? '收起' : '展开'}小行星带 · {asteroidCount} 颗
          </button>
        )}
      </div>
      <div className="panel-foot">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => requestFit()}
          style={{ width: '100%' }}
        >
          <Maximize2 size={12} /> 适配视图
        </Button>
      </div>
    </>
  )
}

interface FormState {
  name: string
  type: BodyType
  mass: number
  radiusKm: number
  color: string
  px: number
  py: number
  pz: number
  vx: number
  vy: number
  vz: number
  isStatic: boolean
}

const DEFAULT_FORM: FormState = {
  name: '新行星',
  type: 'planet',
  mass: 5.97237e24,
  radiusKm: 6371,
  color: '#4a9be8',
  px: 1.5,
  py: 0,
  pz: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  isStatic: false,
}

function CreatePanel() {
  const addBody = useStore((s) => s.addBody)
  const bodies = useStore((s) => s.bodies)
  const setLeftTab = useStore((s) => s.setLeftTab)
  const pushToast = useStore((s) => s.pushToast)
  const [form, setForm] = useState<FormState>(DEFAULT_FORM)

  const patch = (p: Partial<FormState>) => setForm((f) => ({ ...f, ...p }))

  const applyPreset = (key: string) => {
    const p = PRESET_MAP[key]
    if (!p) return
    setForm((f) => ({
      ...f,
      name: p.name,
      type: p.type,
      mass: p.mass,
      radiusKm: p.radius / 1000,
      color: p.color,
    }))
  }

  const setCircular = () => {
    const primary = bodies.reduce((a, b) => (b.mass > a.mass ? b : a), bodies[0])
    if (!primary) {
      pushToast('没有中心天体', '请先创建一颗恒星作为引力中心', 'warning')
      return
    }
    const r = Math.hypot(form.px, form.py, form.pz) * AU
    if (r <= 0) return
    const v = circularVelocity(primary.mass, r) / 1000
    // 在 XZ 平面内取逆时针（从 +Y 俯视）切向方向：t = (z, 0, -x)/|r|
    const rx = form.px
    const rz = form.pz
    const rho = Math.hypot(rx, rz) || 1
    patch({ vx: (rz / rho) * v, vy: 0, vz: (-rx / rho) * v })
  }

  const submit = () => {
    if (!form.name.trim()) {
      pushToast('名称不能为空', '', 'warning')
      return
    }
    const body = createBody({
      name: form.name.trim(),
      type: form.type,
      mass: form.mass,
      radius: form.radiusKm * 1000,
      color: form.color,
      isStatic: form.isStatic,
      position: { x: form.px * AU, y: form.py * AU, z: form.pz * AU },
      velocity: { x: form.vx * 1000, y: form.vy * 1000, z: form.vz * 1000 },
    })
    addBody(body)
    setLeftTab('bodies')
  }

  return (
    <div className="panel-body">
      <div className="field">
        <label>天体预设</label>
        <div className="chip-row">
          {CELESTIAL_PRESETS.filter((p) => ['sun', 'earth', 'moon', 'mars', 'jupiter', 'saturn'].includes(p.key)).map((p) => (
            <button key={p.key} className="chip" onClick={() => applyPreset(p.key)}>
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label>名称</label>
          <input className="input" value={form.name} onChange={(e) => patch({ name: e.target.value })} />
        </div>
        <div className="field">
          <label>类型</label>
          <select className="select" value={form.type} onChange={(e) => patch({ type: e.target.value as BodyType })}>
            {(Object.keys(TYPE_LABEL) as BodyType[]).map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label>质量 <span className="val">kg</span></label>
          <input
            className="input"
            value={form.mass.toExponential(4)}
            onChange={(e) => {
              const v = Number(e.target.value)
              if (Number.isFinite(v) && v > 0) patch({ mass: v })
            }}
          />
        </div>
        <div className="field">
          <label>半径 <span className="val">km</span></label>
          <input
            className="input"
            value={form.radiusKm}
            onChange={(e) => {
              const v = Number(e.target.value)
              if (Number.isFinite(v) && v > 0) patch({ radiusKm: v })
            }}
          />
        </div>
      </div>

      <div className="field">
        <label>颜色</label>
        <input type="color" value={form.color} onChange={(e) => patch({ color: e.target.value })} />
      </div>

      <div className="section-label">初始位置 / AU</div>
      <div className="field-row" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
        {(['px', 'py', 'pz'] as const).map((k) => (
          <div className="field" key={k} style={{ marginBottom: 0 }}>
            <label>{k.toUpperCase()}</label>
            <input
              className="input"
              value={form[k]}
              onChange={(e) => {
                const v = Number(e.target.value)
                if (Number.isFinite(v)) patch({ [k]: v } as Partial<FormState>)
              }}
            />
          </div>
        ))}
      </div>

      <div className="section-label">初始速度 / km·s⁻¹</div>
      <div className="field-row" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
        {(['vx', 'vy', 'vz'] as const).map((k) => (
          <div className="field" key={k} style={{ marginBottom: 0 }}>
            <label>V{k[1].toUpperCase()}</label>
            <input
              className="input"
              value={form[k]}
              onChange={(e) => {
                const v = Number(e.target.value)
                if (Number.isFinite(v)) patch({ [k]: v } as Partial<FormState>)
              }}
            />
          </div>
        ))}
      </div>

      <div style={{ margin: '12px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Toggle checked={form.isStatic} onChange={(v) => patch({ isStatic: v })} label="固定不动" />
        <Button size="sm" onClick={setCircular} title="按当前位置计算绕最重天体的圆轨道速度">
          <Orbit size={12} /> 设为圆轨道
        </Button>
      </div>

      <Button variant="primary" onClick={submit} style={{ width: '100%', height: 36 }}>
        <Plus size={14} /> 创建天体
      </Button>
      <p style={{ fontSize: 10, color: 'var(--dim)', marginTop: 10, lineHeight: 1.6 }}>
        创建后立即参与 N 体引力计算。质量与半径使用 SI 单位换算，位置以 AU 输入。
      </p>
    </div>
  )
}

function PresetPanel() {
  const loadPreset = useStore((s) => s.loadPreset)
  const addBody = useStore((s) => s.addBody)
  const bodies = useStore((s) => s.bodies)
  const pushToast = useStore((s) => s.pushToast)

  const quickAdd = (key: string) => {
    const p = PRESET_MAP[key]
    if (!p) return
    const primary = bodies.reduce((a, b) => (b.mass > a.mass ? b : a), bodies[0])
    if (!primary) {
      addBody(createBody({ name: p.name, type: p.type, mass: p.mass, radius: p.radius, color: p.color }))
      return
    }
    const planets = bodies.filter((b) => b.type === 'planet' && b.id !== primary.id)
    const maxD = planets.length
      ? Math.max(...planets.map((b) => Math.hypot(b.position.x, b.position.y, b.position.z)))
      : 0
    const r = maxD > 0 ? Math.min(maxD * 1.35, 32 * AU) : 1.2 * AU
    const ang = Math.random() * Math.PI * 2
    const v = circularVelocity(primary.mass, r)
    const body = createBody({
      name: p.name,
      type: p.type,
      mass: p.mass,
      radius: p.radius,
      color: p.color,
      position: {
        x: primary.position.x + r * Math.cos(ang),
        y: primary.position.y,
        z: primary.position.z + r * Math.sin(ang),
      },
      velocity: {
        x: primary.velocity.x + v * Math.sin(ang),
        y: primary.velocity.y,
        z: primary.velocity.z - v * Math.cos(ang),
      },
    })
    addBody(body)
    pushToast('已添加天体', `${p.name} · 圆轨道 ${(r / AU).toFixed(2)} AU`, 'success')
  }

  return (
    <div className="panel-body">
      <div className="section-label">快速添加单颗天体</div>
      <div className="chip-row" style={{ marginBottom: 12 }}>
        {CELESTIAL_PRESETS.map((p) => (
          <button key={p.key} className="chip" onClick={() => quickAdd(p.key)}>
            {p.name}
          </button>
        ))}
      </div>

      <div className="section-label">系统预设</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {SYSTEM_PRESETS.map((p) => (
          <div
            key={p.key}
            style={{
              padding: '10px 12px',
              borderRadius: 9,
              background: 'rgba(120,160,255,0.04)',
              border: '1px solid rgba(120,160,255,0.1)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
              <Sparkles size={12} color="var(--accent)" />
              <span style={{ fontSize: 12, fontWeight: 600 }}>{p.name}</span>
            </div>
            <div style={{ fontSize: 10, color: 'var(--muted)', lineHeight: 1.55 }}>{p.description}</div>
            <div style={{ display: 'flex', gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
              {p.tags?.map((t) => (
                <span key={t} className="badge">
                  {t}
                </span>
              ))}
            </div>
            <Button size="sm" style={{ marginTop: 8 }} onClick={() => loadPreset(p.key)}>
              载入实验
            </Button>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function LeftPanel() {
  const tab = useStore((s) => s.leftTab)
  const setTab = useStore((s) => s.setLeftTab)
  const count = useStore((s) => s.bodies.length)
  const mobilePanel = useStore((s) => s.mobilePanel)

  return (
    <aside className={`panel panel-left ${mobilePanel === 'left' ? 'open' : ''}`}>
      <div className="panel-head">
        <span className="panel-title">
          <b>场景</b> · {count}
        </span>
        <div style={{ marginLeft: 'auto' }}>
          <Segmented
            size="sm"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'bodies', label: '天体' },
              { value: 'create', label: '创建' },
              { value: 'presets', label: '预设' },
            ]}
          />
        </div>
      </div>
      {tab === 'bodies' && <BodyList />}
      {tab === 'create' && <CreatePanel />}
      {tab === 'presets' && <PresetPanel />}
    </aside>
  )
}
