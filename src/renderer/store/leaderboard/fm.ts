import { appSetting } from '@renderer/store/setting'
import { deduplicationList, toNewMusicInfo } from '@renderer/utils'
import { markRawList } from '@common/utils/vueTools'
import { getFmLimit } from '@renderer/utils/musicSdk/wy/recommend/utils'
import fm from '@renderer/utils/musicSdk/wy/recommend/fm'
import { type ListDetailInfo } from './state'

type RawList = Awaited<ReturnType<typeof fm.getList>>['list']
type Detail = Omit<ListDetailInfo, 'key' | 'id' | 'noItemLabel'>
type Listener = (detail: Detail) => void
interface CacheEntry {
  rawList: RawList
  detail: Detail
  complete: boolean
}
interface FmLoad {
  controller: AbortController
  current?: Detail
  first: Promise<Detail>
  done: Promise<Detail>
  listeners: Set<Listener>
}

const cache = new Map<string, CacheEntry>()
const pending = new Map<string, FmLoad>()
let cacheCookie: string | undefined
let cacheLimit: number

export const isFmBoard = (id: string) => id.startsWith('wy_fm__')

const getCache = (id: string) => {
  const cookie = appSetting['common.wyCookie']
  const limit = getFmLimit()
  if (cacheCookie !== cookie || cacheLimit !== limit) {
    cacheLimit = limit
    cacheCookie = cookie
    for (const load of pending.values()) load.controller.abort()
    pending.clear()
    cache.clear()
  }
  return cache.get(id)
}

const toDetail = (songs: RawList): Detail => {
  const list = markRawList(deduplicationList(songs.map(song => toNewMusicInfo(song)) as LX.Music.MusicInfoOnline[]))
  return { list, total: list.length, limit: list.length, source: 'wy', page: 1 }
}

export const getCachedFmDetail = (id: string) => getCache(id)?.detail

export const getFmLoad = (id: string, refresh = false): FmLoad => {
  const cached = getCache(id)
  const previousLoad = pending.get(id)
  if (previousLoad && !previousLoad.controller.signal.aborted) {
    if (!refresh) return previousLoad
    previousLoad.controller.abort()
  }

  const controller = new AbortController()
  const listeners = new Set<Listener>()
  if (!refresh && cached?.complete) {
    const detail = Promise.resolve(cached.detail)
    return { controller, current: cached.detail, first: detail, done: detail, listeners }
  }

  const initial = refresh ? undefined : cached
  const { promise: first, resolve, reject } = Promise.withResolvers<Detail>()
  const publish = (rawList: RawList) => {
    const detail = toDetail(rawList)
    cache.set(id, { rawList, detail, complete: false })
    load.current = detail
    resolve(detail)
    for (const listener of listeners) listener(detail)
  }
  const done = fm.getList(id, 1, { signal: controller.signal, initialList: initial?.rawList, onBatch: publish }).then(({ list }) => {
    controller.signal.throwIfAborted()
    const detail = load.current ?? (!list.length ? cached?.detail : undefined) ?? toDetail(list)
    if (list.length || !cached) cache.set(id, { rawList: list, detail, complete: true })
    return detail
  }).catch(err => {
    reject(err)
    throw err
  }).finally(() => {
    if (pending.get(id) === load) pending.delete(id)
    listeners.clear()
  })
  const load: FmLoad = { controller, current: initial?.detail, first, done, listeners }
  pending.set(id, load)
  if (initial) resolve(initial.detail)
  // 视图、播放与收藏只等待自己需要的阶段。
  void done.then(resolve, () => {})
  void first.catch(() => {})
  return load
}

export const getFullFmDetail = async(id: string, refresh: boolean) => {
  const cached = getCache(id)
  if (!refresh) {
    const load = pending.get(id)
    if (load && !load.controller.signal.aborted) {
      try {
        return await load.done
      } catch (err) {
        if (!load.controller.signal.aborted) throw err
        // 切离界面只能取消浏览请求，不能中途覆盖收藏或同步的歌单。
      }
    } else if (cached?.complete) return cached.detail
  }
  const { list } = await fm.getList(id, 1)
  return toDetail(list)
}
