import { experimentDB } from './db'
import { useStore } from '../store/useStore'
import { controller } from '../store/controller'
import { cloneBodies, newId } from '../physics/body'
import { downloadJson } from '../utils/download'
import type { ExperimentRecord } from '../types'

export function buildRecord(): ExperimentRecord {
  const s = useStore.getState()
  const now = Date.now()
  return {
    id: s.currentExperimentId ?? newId(),
    name: s.experimentName.trim() || '未命名实验',
    createdAt: s.currentCreatedAt ?? now,
    updatedAt: now,
    mode: s.mode,
    params: { ...s.params },
    speed: s.speed,
    bodies: cloneBodies(s.bodies),
    initialBodies: cloneBodies(controller.initialBodies),
    simTime: controller.time,
    metrics: controller.metrics.slice(-800),
  }
}

export async function saveCurrentExperiment(silent = false): Promise<ExperimentRecord | null> {
  const store = useStore.getState()
  if (!store.bodies.length) {
    store.pushToast('没有可保存的天体', '请先创建或载入一个实验', 'warning')
    return null
  }
  const record = buildRecord()
  try {
    await experimentDB.put(record)
    store.setCurrentExperiment(record.id, record.createdAt)
    store.markDirty(false)
    const list = await experimentDB.list()
    store.setExperiments(list)
    if (!silent) store.pushToast('实验已保存', `${record.name} · ${record.bodies.length} 个天体`, 'success')
    return record
  } catch (e) {
    store.pushToast('保存失败', e instanceof Error ? e.message : '未知错误', 'danger')
    return null
  }
}

export async function refreshExperimentList() {
  const list = await experimentDB.list()
  useStore.getState().setExperiments(list)
  return list
}

export async function deleteExperiment(id: string) {
  await experimentDB.remove(id)
  await refreshExperimentList()
  const s = useStore.getState()
  if (s.currentExperimentId === id) s.setCurrentExperiment(null, null)
  s.pushToast('实验已删除', '', 'info')
}

export async function duplicateExperiment(record: ExperimentRecord) {
  const copy: ExperimentRecord = {
    ...record,
    id: newId(),
    name: `${record.name} 副本`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    bodies: cloneBodies(record.bodies),
    initialBodies: cloneBodies(record.initialBodies),
  }
  await experimentDB.put(copy)
  await refreshExperimentList()
  useStore.getState().pushToast('实验已复制', copy.name, 'success')
  return copy
}

export function exportExperiment(record: ExperimentRecord) {
  downloadJson(`${record.name.replace(/[\\/:*?"<>|]/g, '_')}.cosmos.json`, record)
}

export async function importExperimentFile(file: File): Promise<ExperimentRecord | null> {
  try {
    const text = await file.text()
    const data = JSON.parse(text) as ExperimentRecord
    if (!data || !Array.isArray(data.bodies)) throw new Error('文件格式不正确')
    const record: ExperimentRecord = {
      ...data,
      id: data.id ?? newId(),
      name: data.name ?? '导入的实验',
      createdAt: data.createdAt ?? Date.now(),
      updatedAt: Date.now(),
      bodies: cloneBodies(data.bodies),
      initialBodies: cloneBodies(data.initialBodies ?? data.bodies),
    }
    await experimentDB.put(record)
    await refreshExperimentList()
    useStore.getState().pushToast('实验已导入', record.name, 'success')
    return record
  } catch (e) {
    useStore.getState().pushToast('导入失败', e instanceof Error ? e.message : '未知错误', 'danger')
    return null
  }
}
