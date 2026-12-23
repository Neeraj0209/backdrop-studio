export interface LocalUser {
  id: string
  name: string
  email: string
  phone: string
  city: string
  occupation: string
  createdAt: number
}

export interface HistoryItem {
  id: string
  userId: string
  fileName: string
  backgroundName: string
  format: string
  width: number
  height: number
  blob: Blob
  createdAt: number
}

const USERS_KEY = 'removebg_local_users_v1'
const SESSION_KEY = 'removebg_active_user_id_v1'

const DB_NAME = 'removebg_history_db_v1'
const STORE_NAME = 'history'
const DB_VERSION = 1
const MAX_ITEMS_PER_USER = 24

function readUsers(): LocalUser[] {
  try {
    const raw = localStorage.getItem(USERS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeUsers(users: LocalUser[]) {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(users))
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

export const GOOGLE_SHEET_URL =
  'https://script.google.com/macros/s/AKfycbyfuGLBhAdge-STqulchbJ384ocbKLnDvRjvGr8wNGZLdWjusvWkc1F7F8FQUDZqc6W/exec'

/**
 * Sends voluntarily submitted profile fields to the owner's Google Sheet.
 * Uses text/plain + no-cors so Google Apps Script accepts JSON cleanly without
 * failing a browser CORS preflight request.
 */
export async function submitProfileToSheet(input: {
  name: string
  email: string
  phone: string
  city: string
  occupation: string
}): Promise<void> {
  try {
    await fetch(GOOGLE_SHEET_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        phone: input.phone.trim(),
        city: input.city.trim(),
        occupation: input.occupation.trim(),
      }),
    })
  } catch {
    // Keep local sign-in working smoothly even if offline or blocked
  }
}

export function getActiveUser(): LocalUser | null {
  try {
    const activeId = localStorage.getItem(SESSION_KEY)
    if (!activeId) return null
    return readUsers().find((u) => u.id === activeId) ?? null
  } catch {
    return null
  }
}

export function signInLocalUser(input: {
  name: string
  email: string
  phone: string
  city: string
  occupation: string
}): LocalUser {
  const email = input.email.trim().toLowerCase()
  const name = input.name.trim()
  const phone = input.phone.trim()
  const city = input.city.trim()
  const occupation = input.occupation.trim()
  const users = readUsers()
  const existingIdx = users.findIndex((u) => u.email === email)

  let user: LocalUser
  if (existingIdx >= 0) {
    user = { ...users[existingIdx], name, phone, city, occupation }
    users[existingIdx] = user
  } else {
    user = {
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      email,
      phone,
      city,
      occupation,
      createdAt: Date.now(),
    }
    users.unshift(user)
  }

  writeUsers(users)
  try {
    localStorage.setItem(SESSION_KEY, user.id)
  } catch {
    // ignore
  }
  return user
}

export function signOutLocalUser() {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    // ignore
  }
}

function openHistoryDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' })
        store.createIndex('userId', 'userId', { unique: false })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function getUserHistory(userId: string): Promise<HistoryItem[]> {
  try {
    const db = await openHistoryDB()
    return await new Promise<HistoryItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const idx = tx.objectStore(STORE_NAME).index('userId')
      const req = idx.getAll(IDBKeyRange.only(userId))
      req.onsuccess = () => {
        const items = (req.result as HistoryItem[]) ?? []
        items.sort((a, b) => b.createdAt - a.createdAt)
        resolve(items)
      }
      req.onerror = () => reject(req.error)
    })
  } catch {
    return []
  }
}

export async function addHistoryItem(
  item: Omit<HistoryItem, 'id' | 'createdAt'>
): Promise<HistoryItem | null> {
  try {
    const db = await openHistoryDB()
    const record: HistoryItem = {
      ...item,
      id: `h_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now(),
    }

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(record)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })

    // Trim oldest entries beyond MAX_ITEMS_PER_USER
    const all = await getUserHistory(item.userId)
    if (all.length > MAX_ITEMS_PER_USER) {
      const toDelete = all.slice(MAX_ITEMS_PER_USER)
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite')
        const store = tx.objectStore(STORE_NAME)
        toDelete.forEach((old) => store.delete(old.id))
        tx.oncomplete = () => resolve()
        tx.onerror = () => resolve()
      })
    }

    return record
  } catch {
    return null
  }
}

export async function deleteHistoryItem(id: string): Promise<void> {
  try {
    const db = await openHistoryDB()
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    })
  } catch {
    // ignore
  }
}

export async function clearUserHistory(userId: string): Promise<void> {
  try {
    const items = await getUserHistory(userId)
    const db = await openHistoryDB()
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      items.forEach((it) => store.delete(it.id))
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    })
  } catch {
    // ignore
  }
}
