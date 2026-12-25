import { eapiRequest } from './utils/index'

const maxConcurrent = 4
const maxCacheSize = 4096
const successTtl = 60 * 60 * 1000
const failureTtl = 60 * 1000

type Count = number | null
type Listener = (count: Count) => void

interface PendingRequest {
  started: boolean
  listeners: Set<Listener>
}

const cache = new Map<string, { count: Count, expiresAt: number }>()
const pending = new Map<string, PendingRequest>()
let activeRequests = 0

const fetchSongRedCount = async(songId: string): Promise<Count> => {
  const { body } = await eapiRequest('/api/song/red/count', { songId }).promise
  const response = body as { code?: number, data?: { count?: unknown } } | null
  const count = response?.data?.count
  return response?.code === 200 && typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 ? count : null
}

export const getCachedSongRedCount = (songId: string) => {
  const entry = cache.get(songId)
  if (entry && entry.expiresAt > Date.now()) return entry.count
  cache.delete(songId)
}

const startPendingRequests = () => {
  for (const [songId, request] of pending) {
    if (activeRequests >= maxConcurrent) break
    if (request.started) continue
    request.started = true
    activeRequests++

    void fetchSongRedCount(songId).catch(() => null).then(count => {
      const ttl = count === null ? failureTtl : successTtl
      cache.set(songId, { count, expiresAt: Date.now() + ttl })
      if (cache.size > maxCacheSize) {
        const oldest = cache.keys().next()
        if (!oldest.done) cache.delete(oldest.value)
      }
      activeRequests--
      pending.delete(songId)
      for (const listener of request.listeners) listener(count)
      startPendingRequests()
    })
  }
}

export const subscribeSongRedCount = (songId: string, listener: Listener) => {
  const cached = getCachedSongRedCount(songId)
  if (cached !== undefined) {
    listener(cached)
    return
  }

  let request = pending.get(songId)
  if (!request) {
    request = { started: false, listeners: new Set() }
    pending.set(songId, request)
  }
  const { listeners } = request
  listeners.add(listener)
  startPendingRequests()

  return () => {
    listeners.delete(listener)
    // 已发出的请求继续完成并缓存，离开屏幕且尚未发出的请求直接移除。
    if (!request.started && !listeners.size) pending.delete(songId)
  }
}
