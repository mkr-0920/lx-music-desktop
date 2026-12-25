import { tempListMeta, userLists } from '@renderer/store/list/state'
import { dialog } from '@renderer/plugins/Dialog'
import { toast } from '@renderer/plugins/Tips'
import syncSourceList from '@renderer/store/list/syncSourceList'
import { getListDetail, getListDetailAll } from '@renderer/store/leaderboard/action'
import { getFmLoad, isFmBoard } from '@renderer/store/leaderboard/fm'
import { addListMusics, createUserList, setTempList } from '@renderer/store/list/action'
import { ensureWyRemoteDraft } from '@renderer/store/list/wyRemoteDraft'
import { appendSourcePlayQueue, playList } from '@renderer/core/player/action'
import { playInfo } from '@renderer/store/player/state'
import { getPlayQueueGeneration } from '@renderer/store/player/action'
import { LIST_IDS } from '@common/constants'
import { toMD5 } from '@renderer/utils'

const getListId = (id: string) => `board__${id}`
let fmPlaybackGeneration = 0

const playFm = async(id: string, list: LX.Music.MusicInfoOnline[] | undefined, index: number) => {
  const generation = ++fmPlaybackGeneration
  const previousQueueGeneration = getPlayQueueGeneration()
  const previousTempListId = tempListMeta.id
  const stillRequested = () => generation === fmPlaybackGeneration && previousQueueGeneration === getPlayQueueGeneration()
  const load = getFmLoad(id)
  const listId = getListId(id)
  let songs: LX.Music.MusicInfoOnline[]
  let sameBatch: boolean
  try {
    songs = list?.length ? list : (await load.first).list
    if (!songs.length || !stillRequested() || tempListMeta.id !== previousTempListId) return

    // 若正在刷新而用户点了旧列表，仍播放旧列表，不把刷新后的歌曲加进来。
    const current = load.current?.list
    sameBatch = current != null && songs.every((song, i) => song.id === current[i]?.id)
    await setTempList(listId, [...songs])
  } catch {
    if (!load.controller.signal.aborted && stillRequested()) toast(window.i18n.t('list__load_failed'))
    return
  }
  if (!stillRequested() || tempListMeta.id !== listId) return
  playList(LIST_IDS.TEMP, index)
  if (!sameBatch) return

  const queueGeneration = getPlayQueueGeneration()
  let added = songs.length
  const append = (detail: Awaited<typeof load.first>) => {
    if (generation !== fmPlaybackGeneration ||
        tempListMeta.id !== listId ||
        playInfo.playerListId !== LIST_IDS.TEMP ||
        queueGeneration !== getPlayQueueGeneration()) {
      load.listeners.delete(append)
      return
    }
    const batch = detail.list.slice(added)
    if (!batch.length) return
    appendSourcePlayQueue(LIST_IDS.TEMP, batch, added)
    added = detail.list.length
    void addListMusics(LIST_IDS.TEMP, batch, 'bottom').catch(err => { console.error(err) })
  }
  load.listeners.add(append)
  if (load.current) append(load.current)
  await load.done.catch(() => {})
  load.listeners.delete(append)
}

export const addSongListDetail = async(id: string, name: string, source: LX.OnlineSource) => {
  // console.log(this.listDetail.info)
  // if (!this.listDetail.info.name) return
  if (source == 'mkr') {
    await ensureWyRemoteDraft(id, name)
    return
  }
  const listId = getListId(id)
  const targetList = userLists.find(l => l.sourceListId == listId)
  if (targetList) {
    const confirm = await dialog.confirm({
      message: window.i18n.t('duplicate_list_tip', { name: targetList.name }),
      cancelButtonText: window.i18n.t('lists__import_part_button_cancel'),
      confirmButtonText: window.i18n.t('confirm_button_text'),
    })
    if (!confirm) return
    void syncSourceList(targetList)
    return
  }

  const list = await getListDetailAll(id)
  await createUserList({
    name,
    id: `${source}_${toMD5(listId)}`,
    list,
    source,
    sourceListId: listId,
  })
}

export const playSongListDetail = async(id: string, list?: LX.Music.MusicInfoOnline[], index: number = 0) => {
  if (isFmBoard(id)) return playFm(id, list, index)
  fmPlaybackGeneration++
  let isPlayingList = false
  // console.log(list)
  const listId = getListId(id)
  if (!list?.length) list = (await getListDetail(id, 1)).list
  if (list?.length) {
    await setTempList(listId, [...list])
    playList(LIST_IDS.TEMP, index)
    isPlayingList = true
  }
  const fullList = await getListDetailAll(id)
  if (!fullList.length) return
  if (isPlayingList) {
    if (tempListMeta.id == listId) {
      await setTempList(listId, [...fullList])
    }
  } else {
    await setTempList(listId, [...fullList])
    playList(LIST_IDS.TEMP, index)
  }
}
