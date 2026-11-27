import type { ExperimentRecord } from '../types'

const DB_NAME = 'cosmos-lab'
const DB_VERSION = 1
const STORE = 'experiments'
const LS_KEY = 'cosmos-lab:experiments'

let dbPromise: Promise<IDBDatabase> | null = null

function hasIndexedDB(): boolean {
  return typeof indexedDB !== 'undefined'
}

function openDb(): Promise<IDBDatabase> {
  if (!hasIndexedDB()) return Promise.reject(new Error('IndexedDB 不可用'))
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id' })
          store.createIndex('updatedAt', 'updatedAt')
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error ?? new Error('无法打开 IndexedDB'))
    })
  }
  return dbPromise
}

function lsRead(): ExperimentRecord[] {
  try {
    const raw = localStorage.getItem(LS_KEY)
    return raw ? (JSON.parse(raw) as ExperimentRecord[]) : []
  } catch {
    return []
  }
}

function lsWrite(list: ExperimentRecord[]) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(list))
  } catch {
    /* 配额不足时静默失败 */
  }
}

export const experimentDB = {
  async list(): Promise<ExperimentRecord[]> {
    try {
      const db = await openDb()
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly')
        const req = tx.objectStore(STORE).getAll()
        req.onsuccess = () =>
          resolve((req.result as ExperimentRecord[]).sort((a, b) => b.updatedAt - a.updatedAt))
        req.onerror = () => reject(req.error)
      })
    } catch {
      return lsRead().sort((a, b) => b.updatedAt - a.updatedAt)
    }
  },

  async put(record: ExperimentRecord): Promise<void> {
    try {
      const db = await openDb()
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        tx.objectStore(STORE).put(record)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
    } catch {
      const list = lsRead()
      const idx = list.findIndex((x) => x.id === record.id)
      if (idx >= 0) list[idx] = record
      else list.unshift(record)
      lsWrite(list)
    }
  },

  async get(id: string): Promise<ExperimentRecord | null> {
    try {
      const db = await openDb()
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly')
        const req = tx.objectStore(STORE).get(id)
        req.onsuccess = () => resolve((req.result as ExperimentRecord) ?? null)
        req.onerror = () => reject(req.error)
      })
    } catch {
      return lsRead().find((x) => x.id === id) ?? null
    }
  },

  async remove(id: string): Promise<void> {
    try {
      const db = await openDb()
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        tx.objectStore(STORE).delete(id)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
    } catch {
      lsWrite(lsRead().filter((x) => x.id !== id))
    }
  },

  async clear(): Promise<void> {
    try {
      const db = await openDb()
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        tx.objectStore(STORE).clear()
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
    } catch {
      lsWrite([])
    }
  },
}
