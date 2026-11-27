import { useEffect, useRef, useState } from 'react'
import { FolderOpen, Copy, Download, Trash2, Upload, Save } from 'lucide-react'
import { useStore } from '../store/useStore'
import { Modal, Button, Empty } from './ui'
import { formatDate } from '../utils/format'
import {
  deleteExperiment,
  duplicateExperiment,
  exportExperiment,
  importExperimentFile,
  refreshExperimentList,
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
  const [loading, setLoading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setLoading(true)
      refreshExperimentList().finally(() => setLoading(false))
    }
  }, [open])

  if (!open) return null

  const onImport = async (file: File) => {
    await importExperimentFile(file)
  }

  return (
    <Modal
      title="实验管理"
      subtitle="Experiment Library · IndexedDB 本地存储"
      onClose={() => toggle('managerOpen')}
      width={720}
      footer={
        <>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) onImport(f)
              e.target.value = ''
            }}
          />
          <Button onClick={() => fileRef.current?.click()}>
            <Upload size={13} /> 导入 JSON
          </Button>
          <Button onClick={() => saveCurrentExperiment()}>
            <Save size={13} /> 保存当前
          </Button>
          <Button variant="primary" onClick={() => toggle('managerOpen')}>
            关闭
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
        实验保存内容包括：天体列表、初始条件、积分算法、时间步长、软化参数、模拟时间与当前状态。
        导出的 JSON 可在其他设备导入，实现实验复现。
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
  return (
    <div className="exp-row" style={active ? { borderColor: 'rgba(62,230,216,0.4)' } : undefined}>
      <div className="exp-row-main">
        <div className="exp-row-name">
          {record.name}
          {active && <span className="badge accent" style={{ marginLeft: 6 }}>当前</span>}
        </div>
        <div className="exp-row-meta">
          {MODE_LABEL[record.mode] ?? record.mode} · {record.bodies.length} 个天体 ·{' '}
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
