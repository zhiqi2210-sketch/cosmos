import { useMemo, useState } from 'react'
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
} from 'chart.js'
import { Download, FileJson, X } from 'lucide-react'
import { useStore } from '../store/useStore'
import { controller } from '../store/controller'
import { Modal, Button, Segmented } from './ui'
import { sci, formatSimTime } from '../utils/format'
import { downloadText, csvEscape } from '../utils/download'
import { exportExperiment, buildRecord } from '../storage/experiments'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler)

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
      decimation: { enabled: true, algorithm: 'lttb' as const, samples: 260 },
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
          label: (c: any) =>
            ` ${c.dataset.label}: ${sci(c.parsed.y, 3)}`,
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

function ChartCard({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="chart-card">
      <div className="chart-title">
        <h4>{title}</h4>
        <span>{sub}</span>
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
  const [range, setRange] = useState<'all' | 'half' | 'tail'>('all')
  void metricsTick

  const data = useMemo(() => {
    const n = metrics.length
    const slice =
      range === 'all' ? metrics : range === 'half' ? metrics.slice(Math.floor(n / 2)) : metrics.slice(Math.max(0, n - 60))
    const toDays = (t: number) => t / 86400
    return {
      energy: {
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
      },
      momentum: {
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
      },
      error: {
        datasets: [
          {
            label: '|E−E₀|/|E₀|',
            data: slice.map((m) => ({ x: toDays(m.t), y: Math.abs(m.E - (slice[0]?.E ?? m.E)) / Math.max(1e-30, Math.abs(slice[0]?.E ?? 1)) })),
            borderColor: '#ff8fa3',
            backgroundColor: 'rgba(255,143,163,0.12)',
            borderWidth: 1.4,
            pointRadius: 0,
            fill: true,
          },
        ],
      },
    }
  }, [metrics, range])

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
      rows.push([
        m.t,
        m.t / 86400,
        m.K,
        m.U,
        m.E,
        m.Px,
        m.Py,
        m.Pz,
        m.Lx,
        m.Ly,
        m.Lz,
      ])
    }
    downloadText(
      `cosmos_metrics_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '')}.csv`,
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
      width={980}
      footer={
        <>
          <Button onClick={exportCsv}>
            <Download size={13} /> 导出 CSV
          </Button>
          <Button onClick={() => exportExperiment(buildRecord())}>
            <FileJson size={13} /> 导出实验配置
          </Button>
          <Button variant="primary" onClick={() => toggle('analysisOpen')}>
            <X size={13} /> 关闭
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <span style={{ fontSize: 10, color: 'var(--dim)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
          时间范围
        </span>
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
        <span style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--dim)', fontFamily: 'var(--mono)' }}>
          {metrics.length} 个采样点
        </span>
      </div>

      {metrics.length < 2 ? (
        <div className="empty" style={{ padding: 40 }}>
          <b>数据不足</b>
          <span>让模拟运行片刻后即可看到曲线</span>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <ChartCard title="能量分解" sub="K / U / E · J">
            <Line data={data.energy} options={baseOptions()} />
          </ChartCard>
          <ChartCard title="动量与角动量" sub="|P| kg·m/s · |L| kg·m²/s">
            <Line
              data={data.momentum}
              options={{
                ...baseOptions(),
                scales: {
                  x: baseOptions().scales.x,
                  y: { ...baseOptions().scales.y, position: 'left' as const },
                  y1: {
                    type: 'linear' as const,
                    position: 'right' as const,
                    grid: { drawOnChartArea: false },
                    border: { color: 'rgba(181,140,255,0.3)' },
                    ticks: {
                      color: '#b58cff',
                      font: { family: MONO, size: 9 },
                      callback: (v: any) => {
                        const n = Number(v)
                        return Math.abs(n) >= 1e4 || (Math.abs(n) < 1e-3 && n !== 0) ? n.toExponential(1) : `${n}`
                      },
                    },
                  },
                },
              }}
            />
          </ChartCard>
          <ChartCard title="相对能量误差" sub="|E−E₀|/|E₀|">
            <Line data={data.error} options={baseOptions()} />
          </ChartCard>
          <ChartCard title={selected ? `${selected.name} · 运动学` : '天体运动学'} sub="|v| km/s · |r| AU">
            {bodyData ? (
              <Line
                data={bodyData}
                options={{
                  ...baseOptions(),
                  scales: {
                    x: baseOptions().scales.x,
                    y: { ...baseOptions().scales.y, position: 'left' as const },
                    y1: {
                      type: 'linear' as const,
                      position: 'right' as const,
                      grid: { drawOnChartArea: false },
                      border: { color: 'rgba(255,180,84,0.3)' },
                      ticks: {
                        color: '#ffb454',
                        font: { family: MONO, size: 9 },
                        callback: (v: any) => {
                          const n = Number(v)
                          return Math.abs(n) >= 1e4 || (Math.abs(n) < 1e-3 && n !== 0) ? n.toExponential(1) : `${n}`
                        },
                      },
                    },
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
        说明：图表数据来自模拟器的守恒量采样（每 {20} 个积分步采样一次，超过 1500 点自动抽稀）。
        能量误差按初始能量 E₀ 归一化；封闭系统的能量与动量应在数值误差范围内保持稳定。
      </div>
    </Modal>
  )
}
