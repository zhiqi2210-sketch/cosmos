import { useEffect, useRef, useState } from 'react'
import { FolderOpen, Copy, Download, Trash2, Upload, Save, Plus } from 'lucide-react'
import { useStore } from '../store/useStore'
import { Modal, Button, Empty } from './ui'
import { formatDate } from '../utils/format'
import {
  deleteExperiment,
  duplicateExperiment,
  exportExperiment,
  importExperimentFile,
  refreshExperimentList,
  saveAsNewExperiment,
  saveCurrentExperiment,
} from '../storage/experiments'
import type { ExperimentRecord } from '../types'

const MODE_LABEL: Record<string, string> = {
  universe: '宇宙',
  twoBody: '双体',
  threeBody: '三体',
  collision: '碰撞',
  blackhole: '黑洞',
}

export default function ExperimentManager() {
  const open = useStore((s) => s.managerOpen)
  const toggle = useStore((s) => s.togglePanel)
  const experiments = useStore((s) => s.experiments)
  const applyExperiment = useStore((s) => s.applyExperiment)
  const currentId = useStore((s) => s.currentExperimentId)
  const pushToast = useStore((s) => s.pushToast)
  const [loading, setLoading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setLoading(true)
      refreshExperimentList().finally(() => setLoading(false))
    }
  }, [open])

  if (!open) return null

  return (
    <Modal
      title="实验库"
      subtitle={`Experiment Library · IndexedDB 本地存储 · schema v2 · ${experiments.length} 个实验`}
      onClose={() => toggle('managerOpen')}
      width={760}
      footer={
        <>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (f) await importExperimentFile(f)
              e.target.value = ''
            }}
          />
          <Button onClick={() => fileRef.current?.click()}>
            <Upload size={13} /> 导入 JSON
          </Button>
          <Button
            onClick={async () => {
              const name = prompt('新实验名称', `${useStore.getState().experimentName} 副本`)
              if (name) await saveAsNewExperiment(name.trim())
            }}
          >
            <Plus size={13} /> 另存为新实验
          </Button>
          <Button variant="primary" onClick={() => saveCurrentExperiment()}>
            <Save size={13} /> 保存当前（覆盖）
          </Button>
        </>
      }
    >
      {loading ? (
        <div className="empty">读取实验库…</div>
      ) : experiments.length === 0 ? (
        <Empty title="还没有保存的实验" hint="点击右上角「保存实验」把当前系统存入 IndexedDB" />
      ) : (
        <div className="exp-list">
          {experiments.map((e) => (
            <ExperimentRow
              key={e.id}
              record={e}
              active={e.id === currentId}
              onLoad={() => {
                applyExperiment(e)
                toggle('managerOpen')
                pushToast('已载入实验', e.name, 'success')
              }}
              onDuplicate={() => duplicateExperiment(e)}
              onExport={() => exportExperiment(e)}
              onDelete={() => {
                if (confirm(`删除实验「${e.name}」？此操作不可撤销。`)) deleteExperiment(e.id)
              }}
            />
          ))}
        </div>
      )}
      <p style={{ fontSize: 10, color: 'var(--dim)', marginTop: 14, lineHeight: 1.7 }}>
        实验保存内容包括：天体列表、初始条件、引擎参数（积分器 / Δt / 软化 / 碰撞 / 自适应 / 求解器）、
        模拟速度、时间序列与能量基线。导出的 JSON 带 schemaVersion 与 exportedAt，可在其他设备导入复现；
        导入时会逐字段校验天体与参数，非法文件会被拒绝并提示具体原因。
      </p>
    </Modal>
  )
}

function ExperimentRow({
  record,
  active,
  onLoad,
  onDuplicate,
  onExport,
  onDelete,
}: {
  record: ExperimentRecord
  active: boolean
  onLoad: () => void
  onDuplicate: () => void
  onExport: () => void
  onDelete: () => void
}) {
  const dt = record.params?.dt ?? 0
  const mode = MODE_LABEL[record.mode] ?? record.mode
  const solver = record.params?.gravityModel === 'barnesHut' ? 'BH' : 'O(N²)'
  return (
    <div className="exp-row" style={active ? { borderColor: 'rgba(62,230,216,0.4)' } : undefined}>
      <div className="exp-row-main">
        <div className="exp-row-name">
          {record.name}
          {active && (
            <span className="badge accent" style={{ marginLeft: 6 }}>
              当前
            </span>
          )}
          <span className="badge" style={{ marginLeft: 6 }}>
            v{record.schemaVersion ?? 1}
          </span>
        </div>
        <div className="exp-row-meta">
          {mode} · {record.bodies.length} 天体 · Δt {dt >= 3600 ? `${(dt / 3600).toFixed(1)}h` : `${dt}s`} · {solver} ·{' '}
          {formatDate(record.updatedAt)}
        </div>
      </div>
      <Button size="sm" variant="primary" onClick={onLoad}>
        <FolderOpen size={12} /> 载入
      </Button>
      <button className="mini-btn" title="复制" onClick={onDuplicate}>
        <Copy size={13} />
      </button>
      <button className="mini-btn" title="导出 JSON" onClick={onExport}>
        <Download size={13} />
      </button>
      <button className="mini-btn danger" title="删除" onClick={onDelete}>
        <Trash2 size={13} />
      </button>
    </div>
  )
}
