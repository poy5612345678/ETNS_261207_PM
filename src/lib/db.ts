// IndexedDB 경량 래퍼 (PRD 부록 A-3). 모든 데이터는 이 브라우저에만 저장된다.

export const DB_NAME = 'payroll-exception-queue'
const DB_VERSION = 1
export type StoreName = 'session' | 'reviews' | 'settings' | 'meta'
const STORES: StoreName[] = ['session', 'reviews', 'settings', 'meta']

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s)
      req.transaction?.objectStore('meta').put({ version: DB_VERSION }, 'schema')
    }
    req.onsuccess = () => {
      const db = req.result
      // 다른 탭에서 DB를 삭제하면 연결을 닫는다
      db.onversionchange = () => { db.close(); dbPromise = null }
      resolve(db)
    }
    req.onerror = () => { dbPromise = null; reject(req.error) }
    req.onblocked = () => reject(new Error('다른 탭에서 이 앱을 사용 중이라 저장소를 열 수 없습니다.'))
  })
  return dbPromise
}

function run<T>(store: StoreName, mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode)
        const req = op(tx.objectStore(store))
        tx.oncomplete = () => resolve(req.result)
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error)
      }),
  )
}

export const idbGet = <T>(store: StoreName, key: IDBValidKey) =>
  run<T | undefined>(store, 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>)

export const idbGetAll = <T>(store: StoreName) => run<T[]>(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>)

export const idbPut = (store: StoreName, key: IDBValidKey, value: unknown) =>
  run(store, 'readwrite', (s) => s.put(value, key)).then(() => undefined)

export const idbDelete = (store: StoreName, key: IDBValidKey) =>
  run(store, 'readwrite', (s) => s.delete(key)).then(() => undefined)

export const idbClear = (store: StoreName) => run(store, 'readwrite', (s) => s.clear()).then(() => undefined)

/** 데이터 전체 삭제: DB 자체를 지운다 */
export async function deleteDatabase(): Promise<void> {
  if (dbPromise) (await dbPromise).close()
  dbPromise = null
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
    req.onblocked = () => resolve()
  })
}
