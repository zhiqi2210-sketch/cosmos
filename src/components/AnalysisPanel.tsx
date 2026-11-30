import { useMemo, useRef, useState } from 'react'
import { Line } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler,
  Decimation,
} from 'chart.js'
import { Download, FileJson, ImageDown, X } from 'lucide-react'
import { useStore } from '../store/useStore'
import { controller } from '../store/controller'
import { Modal, Button, Segmented } from './ui'
import { sci } from '../utils/format'
import { downloadText, csvEscape } from '../utils/download'
import { exportExperiment, buildRecord } from '../storage/experiments'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler, Decimation)

const GRID = 'rgba(120,160,255,0.08)'
const TICK = '#6b7a96'
const MONO = "'SF Mono', 'JetBrains Mono', monospace"

function baseOptions(yTitle?: string): any {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false as const,
    parsing: false as const,
    interaction: { mode: 'index' as const, intersect: false },
    plugins: {
      legend: { display: false },
      decimation: { enabled: true, algorithm: 'lttb' as const, samples: 300 },
      tooltip: {
        backgroundColor: 'rgba(10,16,30,0.95)',
        borderColor: 'rgba(120,170,255,0.3)',
        borderWidth: 1,
        titleFont: { family: MONO, size: 10 },
        bodyFont: { family: MONO, size: 10 },
        padding: 8,
        displayColors: true,
        boxWidth: 8,
        boxHeight: 8,
        callbacks: {
          label: (c: any) => ` ${c.dataset.label}: ${sci(c.parsed.y, 3)}`,
        },
      },
    },
    scales: {
      x: {
        type: 'linear' as const,
        grid: { color: GRID },
        border: { color: 'rgba(120,160,255,0.16)' },
        ticks: {
          color: TICK,
          font: { family: MONO, size: 9 },
          maxTicksLimit: 7,
          callback: (v: any) => {
            const days = Number(v)
            if (Math.abs(days) >= 365) return `${(days / 365.25).toFixed(1)}y`
            if (Math.abs(days) >= 1) return `${days.toFixed(1)}d`
            return `${(days * 24).toFixed(1)}h`
          },
        },
      },
      y: {
        type: 'linear' as const,
        title: yTitle ? { display: true, text: yTitle, color: TICK, font: { size: 9 } } : undefined,
        grid: { color: GRID },
        border: { color: 'rgba(120,160,255,0.16)' },
        ticks: {
          color: TICK,
          font: { family: MONO, size: 9 },
          callback: (v: any) => {
            const n = Number(v)
            return Math.abs(n) >= 1e4 || (Math.abs(n) < 1e-3 && n !== 0) ? n.toExponential(1) : `${n}`
          },
        },
      },
    },
  }
}

function rightAxis(color: string) {
  return {
    type: 'linear' as const,
    position: 'right' as const,
    grid: { drawOnChartArea: false },
    border: { color: `${color}55` },
    ticks: {
      color,
      font: { family: MONO, size: 9 },
      callback: (v: any) => {
        const n = Number(v)
        return Math.abs(n) >= 1e4 || (Math.abs(n) < 1e-3 && n !== 0) ? n.toExponential(1) : `${n}`
      },
    },
  }
}

function ChartCard({
  title,
  sub,
  chartRef,
  children,
}: {
  title: string
  sub: string
  chartRef?: React.RefObject<any>
  children: React.ReactNode
}) {
  const savePng = () => {
    const chart = chartRef?.current
    if (!chart?.canvas) return
    const url = chart.canvas.toDataURL('image/png')
    const a = document.createElement('a')
    a.href = url
    a.download = `${title.replace(/[\\/:*?"<>|\s]+/g, '_')}.png`
    a.click()
  }
  return (
    <div className="chart-card">
      <div className="chart-title">
        <h4>{title}</h4>
        <span>{sub}</span>
        {chartRef && (
          <button className="mini-btn" title="导出 PNG" onClick={savePng} style={{ marginLeft: 'auto' }}>
            <ImageDown size={12} />
          </button>
        )}
      </div>
      <div className="chart-box">{children}</div>
    </div>
  )
}

export default function AnalysisPanel() {
  const open = useStore((s) => s.analysisOpen)
  const toggle = useStore((s) => s.togglePanel)
  const metrics = useStore((s) => s.metrics)
  const metricsTick = useStore((s) => s.metricsTick)
  const selectedId = useStore((s) => s.selectedId)
  const bodies = useStore((s) => s.bodies)
  const E0 = useStore((s) => s.snapshot.E0)
  const experiments = useStore((s) => s.experiments)
  const applyExperiment = useStore((s) => s.applyExperiment)
  const [range, setRange] = useState<'all' | 'half' | 'tail'>('all')
  const [compareId, setCompareId] = useState<string>('')
  void metricsTick

  const energyRef = useRef<any>(null)
  const momentumRef = useRef<any>(null)
  const errorRef = useRef<any>(null)
  const bodyRef = useRef<any>(null)

  const compared = experiments.find((e) => e.id === compareId) ?? null

  const data = useMemo(() => {
    const n = metrics.length
    const slice =
      range === 'all' ? metrics : range === 'half' ? metrics.slice(Math.floor(n / 2)) : metrics.slice(Math.max(0, n - 60))
    const toDays = (t: number) => t / 86400
    const cmp = compared?.metrics ?? []
    const cmpSlice = range === 'all' ? cmp : range === 'half' ? cmp.slice(Math.floor(cmp.length / 2)) : cmp.slice(Math.max(0, cmp.length - 60))
    const cmpE0 = compared?.baselineEnergy ?? cmpSlice[0]?.E ?? 0
    const energy: any = {
      datasets: [
        {
          label: '动能 K',
          data: slice.map((m) => ({ x: toDays(m.t), y: m.K })),
          borderColor: '#3ee6d8',
          backgroundColor: 'rgba(62,230,216,0.1)',
          borderWidth: 1.4,
          pointRadius: 0,
          tension: 0.2,
        },
        {
          label: '势能 U',
          data: slice.map((m) => ({ x: toDays(m.t), y: m.U })),
          borderColor: '#7b8cff',
          borderWidth: 1.4,
          pointRadius: 0,
          tension: 0.2,
        },
        {
          label: '机械能 E',
          data: slice.map((m) => ({ x: toDays(m.t), y: m.E })),
          borderColor: '#ffb454',
          borderWidth: 1.8,
          pointRadius: 0,
          tension: 0.2,
        },
      ],
    }
    if (cmpSlice.length > 1) {
      energy.datasets.push({
        label: `对比·${compared?.name ?? ''} E`,
        data: cmpSlice.map((m) => ({ x: toDays(m.t), y: m.E })),
        borderColor: '#ff8fa3',
        borderDash: [5, 4],
        borderWidth: 1.4,
        pointRadius: 0,
      })
    }

    const momentum: any = {
      datasets: [
        {
          label: '|动量 P|',
          data: slice.map((m) => ({ x: toDays(m.t), y: Math.hypot(m.Px, m.Py, m.Pz) })),
          borderColor: '#3ee6d8',
          borderWidth: 1.4,
          pointRadius: 0,
          yAxisID: 'y',
        },
        {
          label: '|角动量 L|',
          data: slice.map((m) => ({ x: toDays(m.t), y: Math.hypot(m.Lx, m.Ly, m.Lz) })),
          borderColor: '#b58cff',
          borderWidth: 1.4,
          pointRadius: 0,
          yAxisID: 'y1',
        },
      ],
    }
    if (cmpSlice.length > 1) {
      momentum.datasets.push({
        label: `对比·${compared?.name ?? ''} |P|`,
        data: cmpSlice.map((m) => ({ x: toDays(m.t), y: Math.hypot(m.Px, m.Py, m.Pz) })),
        borderColor: '#ff8fa3',
        borderDash: [5, 4],
        borderWidth: 1.2,
        pointRadius: 0,
        yAxisID: 'y',
      })
      momentum.datasets.push({
        label: `对比·${compared?.name ?? ''} |L|`,
        data: cmpSlice.map((m) => ({ x: toDays(m.t), y: Math.hypot(m.Lx, m.Ly, m.Lz) })),
        borderColor: '#d9b0ff',
        borderDash: [5, 4],
        borderWidth: 1.2,
        pointRadius: 0,
        yAxisID: 'y1',
      })
    }

    const error: any = {
      datasets: [
        {
          label: '|E−E₀|/|E₀|',
          data: slice.map((m) => ({ x: toDays(m.t), y: Math.abs(m.E - E0) / Math.max(1e-30, Math.abs(E0)) })),
          borderColor: '#ff8fa3',
          backgroundColor: 'rgba(255,143,163,0.12)',
          borderWidth: 1.4,
          pointRadius: 0,
          fill: true,
        },
      ],
    }
    if (cmpSlice.length > 1 && cmpE0 !== 0) {
      error.datasets.push({
        label: `对比·${compared?.name ?? ''}`,
        data: cmpSlice.map((m) => ({ x: toDays(m.t), y: Math.abs(m.E - cmpE0) / Math.abs(cmpE0) })),
        borderColor: '#8fb3ff',
        borderDash: [5, 4],
        borderWidth: 1.2,
        pointRadius: 0,
      })
    }
    return { energy, momentum, error }
  }, [metrics, range, compared, E0])

  const bodyData = useMemo(() => {
    const s = selectedId ? controller.getBodySeries(selectedId) : undefined
    if (!s || s.t.length < 2) return null
    return {
      datasets: [
        {
          label: '|v| km/s',
          data: s.t.map((t, i) => ({ x: t / 86400, y: (s.speed[i] ?? 0) / 1000 })),
          borderColor: '#3ee6d8',
          borderWidth: 1.5,
          pointRadius: 0,
          yAxisID: 'y',
        },
        {
          label: '|r| AU',
          data: s.t.map((t, i) => ({ x: t / 86400, y: (s.dist[i] ?? 0) / 1.495978707e11 })),
          borderColor: '#ffb454',
          borderWidth: 1.5,
          pointRadius: 0,
          yAxisID: 'y1',
        },
      ],
    }
  }, [selectedId, metricsTick])

  const exportCsv = () => {
    const rows: (string | number)[][] = [
      ['t_s', 't_days', 'K_J', 'U_J', 'E_J', 'Px', 'Py', 'Pz', 'Lx', 'Ly', 'Lz'],
    ]
    for (const m of metrics) {
      rows.push([m.t, m.t / 86400, m.K, m.U, m.E, m.Px, m.Py, m.Pz, m.Lx, m.Ly, m.Lz])
    }
    downloadText(
      `cosmos_conservation_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '')}.csv`,
      rows.map((r) => r.map(csvEscape).join(',')).join('\n'),
      'text/csv;charset=utf-8',
    )
  }

  const exportBodyCsv = () => {
    const ids = bodies.map((b) => b.id)
    const names = bodies.map((b) => b.name)
    const rows: (string | number)[][] = [
      ['t_s', 't_days', ...ids.flatMap((id, i) => [`${names[i]}_x_au`, `${names[i]}_y_au`, `${names[i]}_z_au`])],
    ]
    const series = ids.map((id) => controller.getBodySeries(id))
    for (const m of metrics) {
      const row: (string | number)[] = [m.t, m.t / 86400]
      // 以时间最近的采样点近似对齐（轨迹采样频率与守恒量采样一致）
      for (const s of series) {
        if (!s || s.t.length < 2) {
          row.push('', '', '')
          continue
        }
        let lo = 0
        let hi = s.t.length - 1
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1
          if (s.t[mid] < m.t) lo = mid
          else hi = mid
        }
        const pick = Math.abs(s.t[lo] - m.t) <= Math.abs(s.t[hi] - m.t) ? lo : hi
        row.push(
          (s.px[pick] / 1.495978707e11).toFixed(6),
          (s.py[pick] / 1.495978707e11).toFixed(6),
          (s.pz[pick] / 1.495978707e11).toFixed(6),
        )
      }
      rows.push(row)
    }
    downloadText(
      `cosmos_bodies_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '')}.csv`,
      rows.map((r) => r.map(csvEscape).join(',')).join('\n'),
      'text/csv;charset=utf-8',
    )
  }

  if (!open) return null

  const selected = bodies.find((b) => b.id === selectedId)

  return (
    <Modal
      title="科学数据分析"
      subtitle="Data Analysis · 所有曲线均来自物理引擎实时输出"
      onClose={() => toggle('analysisOpen')}
      width={1040}
      footer={
        <>
          <Button onClick={exportCsv}>
            <Download size={13} /> 守恒量 CSV
          </Button>
          <Button onClick={exportBodyCsv}>
            <Download size={13} /> 逐体轨迹 CSV
          </Button>
          <Button onClick={() => exportExperiment(buildRecord())}>
            <FileJson size={13} /> 导出实验 JSON
          </Button>
          <Button variant="primary" onClick={() => toggle('analysisOpen')}>
            <X size={13} /> 关闭
          </Button>
        </>
      }
    >
      <div className="analysis-toolbar">
        <span className="toolbar-label">时间范围</span>
        <Segmented
          size="sm"
          value={range}
          onChange={setRange}
          options={[
            { value: 'all', label: '全部' },
            { value: 'half', label: '后半段' },
            { value: 'tail', label: '最近 60 点' },
          ]}
        />
        <span className="toolbar-label" style={{ marginLeft: 10 }}>
          对比实验
        </span>
        <select
          className="select"
          style={{ width: 190, height: 26, fontSize: 11 }}
          value={compareId}
          onChange={(e) => setCompareId(e.target.value)}
        >
          <option value="">不对比</option>
          {experiments.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}（{e.metrics?.length ?? 0} 点）
            </option>
          ))}
        </select>
        {compared && (
          <Button size="sm" onClick={() => applyExperiment(compared)}>
            载入对比实验
          </Button>
        )}
        <span style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--dim)', fontFamily: 'var(--mono)' }}>
          {metrics.length} 个采样点 · 基线 E₀ = {sci(E0, 3)} J
        </span>
      </div>

      {metrics.length < 2 ? (
        <div className="empty" style={{ padding: 40 }}>
          <b>数据不足</b>
          <span>让模拟运行片刻后即可看到曲线</span>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <ChartCard title="能量分解" sub="K / U / E · J" chartRef={energyRef}>
            <Line ref={energyRef} data={data.energy} options={baseOptions()} />
          </ChartCard>
          <ChartCard title="动量与角动量" sub="|P| kg·m/s · |L| kg·m²/s" chartRef={momentumRef}>
            <Line
              ref={momentumRef}
              data={data.momentum}
              options={{
                ...baseOptions(),
                scales: {
                  x: baseOptions().scales.x,
                  y: { ...baseOptions().scales.y, position: 'left' as const },
                  y1: rightAxis('#b58cff'),
                },
              }}
            />
          </ChartCard>
          <ChartCard title="相对能量误差" sub="|E−E₀|/|E₀|" chartRef={errorRef}>
            <Line ref={errorRef} data={data.error} options={baseOptions()} />
          </ChartCard>
          <ChartCard title={selected ? `${selected.name} · 运动学` : '天体运动学'} sub="|v| km/s · |r| AU" chartRef={bodyRef}>
            {bodyData ? (
              <Line
                ref={bodyRef}
                data={bodyData}
                options={{
                  ...baseOptions(),
                  scales: {
                    x: baseOptions().scales.x,
                    y: { ...baseOptions().scales.y, position: 'left' as const },
                    y1: rightAxis('#ffb454'),
                  },
                }}
              />
            ) : (
              <div className="empty">
                <b>未选择天体</b>
                <span>选中一个天体后显示其速度与位置曲线</span>
              </div>
            )}
          </ChartCard>
        </div>
      )}

      <div style={{ marginTop: 14, fontSize: 10, color: 'var(--dim)', lineHeight: 1.7 }}>
        说明：曲线来自守恒量采样（每 20 个积分步采样一次，超过 2400 点自动抽稀）。能量误差以基线 E₀ 归一化，
        基线在载入实验、编辑天体或非弹性碰撞后重建（可在系统面板查看基线时刻）。
        对比实验按各自的模拟时间绘制，不做插值对齐。
      </div>
    </Modal>
  )
}
