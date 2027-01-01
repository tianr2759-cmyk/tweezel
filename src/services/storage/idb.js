// 极简 IndexedDB 封装：两个对象仓库。
//   kv        : { key, ... }        保存工程数据等键值记录
//   snapshots : { id, ifid, ... }   历史版本，按 ifid 建索引
// 只暴露存储层需要的少量操作；失败时抛出原始错误，由上层决定回退。

const DB_NAME = 'tweezel'
const DB_VERSION = 1
const STORE_KV = 'kv'
const STORE_SNAPSHOTS = 'snapshots'

let dbPromise = null

export function open() {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined' || !indexedDB) {
      reject(new Error('indexeddb_unavailable'))
      return
    }
    let request
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION)
    } catch (e) {
      reject(e)
      return
    }
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_KV)) db.createObjectStore(STORE_KV, { keyPath: 'key' })
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        const store = db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' })
        store.createIndex('ifid', 'ifid', { unique: false })
      }
    }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => {
        db.close()
        dbPromise = null
      }
      resolve(db)
    }
    request.onerror = () => reject(request.error || new Error('indexeddb_open_failed'))
    request.onblocked = () => reject(new Error('indexeddb_blocked'))
  })
  dbPromise.catch(() => {
    dbPromise = null
  })
  return dbPromise
}

const requestResult = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

const transactionDone = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve()
  tx.onerror = () => reject(tx.error)
  tx.onabort = () => reject(tx.error || new Error('transaction_aborted'))
})

export async function kvGet(key) {
  const db = await open()
  return requestResult(db.transaction(STORE_KV, 'readonly').objectStore(STORE_KV).get(key))
}

export async function kvPut(record) {
  const db = await open()
  const tx = db.transaction(STORE_KV, 'readwrite')
  tx.objectStore(STORE_KV).put(record)
  await transactionDone(tx)
}

export async function snapshotPut(snapshot) {
  const db = await open()
  const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite')
  tx.objectStore(STORE_SNAPSHOTS).put(snapshot)
  await transactionDone(tx)
}

export async function snapshotList(ifid) {
  const db = await open()
  return requestResult(db.transaction(STORE_SNAPSHOTS, 'readonly').objectStore(STORE_SNAPSHOTS).index('ifid').getAll(String(ifid)))
}

export async function snapshotGet(id) {
  const db = await open()
  return requestResult(db.transaction(STORE_SNAPSHOTS, 'readonly').objectStore(STORE_SNAPSHOTS).get(id))
}

export async function snapshotDelete(ids) {
  const db = await open()
  const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite')
  const store = tx.objectStore(STORE_SNAPSHOTS)
  for (const id of ids) store.delete(id)
  await transactionDone(tx)
}

// 仅供测试与"重置存储"使用。
export async function deleteDatabase() {
  if (dbPromise) {
    const db = await dbPromise.catch(() => null)
    if (db) db.close()
    dbPromise = null
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    request.onblocked = () => resolve()
  })
}
