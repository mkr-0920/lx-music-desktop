import { ref, shallowRef, computed, toRaw } from '@common/utils/vueTools'
import { toast } from '@renderer/plugins/Tips'
import { getListMusics, overwriteListMusics } from './action'
import { ensureWyRemoteDraft, syncWyRemoteDraft } from './wyRemoteDraft'
import { getWyUserId, loadWyLists, updateWyDirtyStatus, wyLists } from './wyUserList'

type Song = LX.Music.MusicInfo
export const editorOpen = ref(false)
export const folded = ref(false)
export const busy = ref(false)
export const board = ref('')
export const draftId = ref('')
export const targets = computed(() => wyLists.value.filter(item => item.owned))
export const tracks = shallowRef<Song[]>([])
export const included = computed(() => new Set(tracks.value.map(song => song.id)))
export const focusId = ref('')
export const insertion = ref('end')
export const undoStack = shallowRef<Song[][]>([])
export const redoStack = shallowRef<Song[][]>([])
export const original = shallowRef<Song[]>([])
export const ready = computed(() => editorOpen.value && !!draftId.value)
const lastTarget = () => 'wy-editor-target:' + getWyUserId()

export const locate = (id: string) => {
  folded.value = false
  focusId.value = id
  requestAnimationFrame(() => document.getElementById('draft-' + id)?.scrollIntoView({ block: 'nearest' }))
}

const resetHistory = (list: Song[]) => {
  tracks.value = list.slice()
  original.value = tracks.value
  undoStack.value = []
  redoStack.value = []
  focusId.value = ''
}

export const openEditor = async(id = '') => {
  if (busy.value) return
  folded.value = false
  editorOpen.value = true
  if (!id && draftId.value) return
  busy.value = true
  board.value = draftId.value = ''
  resetHistory([])
  try {
    const uid = getWyUserId()
    const saved = id || localStorage.getItem(lastTarget())
    await loadWyLists()
    if (uid != getWyUserId()) return
    const target = targets.value.find(item => item.id == saved)
    if (!target) return
    const draft = await ensureWyRemoteDraft(target.id, target.name)
    resetHistory(await getListMusics(draft.id))
    draftId.value = draft.id
    board.value = target.id
    if (uid == getWyUserId()) localStorage.setItem(lastTarget(), target.id)
    await updateWyDirtyStatus(target.id)
  } catch {
    toast('加载歌单失败，请检查网易云账号和网络后重试', 'error')
  } finally {
    busy.value = false
  }
}

export const closeEditor = () => {
  if (busy.value) return
  editorOpen.value = false
  board.value = draftId.value = ''
  resetHistory([])
}

const sameOrder = (a: Song[], b: Song[]) => a.length == b.length && a.every((s, i) => b[i].id == s.id)

export const externalChange = async(ids: string[]) => {
  const id = draftId.value
  if (!id || !ids.includes(id) || busy.value) return
  const list = await getListMusics(id)
  if (id != draftId.value) return
  if (!sameOrder(list, tracks.value)) resetHistory(list)
  await updateWyDirtyStatus(board.value)
}

const commit = async(next: Song[], mode: 'edit' | 'undo' | 'redo' = 'edit') => {
  if (!ready.value || busy.value) return false
  const previous = tracks.value
  if (sameOrder(next, previous)) return false
  busy.value = true
  try {
    await overwriteListMusics({ listId: draftId.value, musicInfos: next })
    tracks.value = next
    undoStack.value = mode == 'undo' ? undoStack.value.slice(0, -1) : [...undoStack.value.slice(-49), previous]
    redoStack.value = mode == 'undo' ? [...redoStack.value, previous] : mode == 'redo' ? redoStack.value.slice(0, -1) : []
    if (!included.value.has(focusId.value)) focusId.value = ''
    await updateWyDirtyStatus(board.value)
    return true
  } catch {
    toast('未能保存歌单草稿', 'error')
    return false
  } finally {
    busy.value = false
  }
}

export const historyStep = (redo: boolean) => {
  const stack = redo ? redoStack.value : undoStack.value
  if (stack.length) void commit(stack[stack.length - 1], redo ? 'redo' : 'undo')
}

export const insertSongs = async(songs: Song[], at?: number) => {
  const seen = new Set(included.value)
  const added = songs.filter(song => {
    if (song.source != 'wy' || seen.has(song.id)) return false
    seen.add(song.id)
    return true
  }).map(song => toRaw(song))
  if (!added.length) return
  const next = tracks.value.slice()
  const anchor = next.findIndex(song => song.id == focusId.value)
  const index = insertion.value == 'start' ? 0 : insertion.value == 'after' && anchor >= 0 ? anchor + 1 : next.length
  next.splice(at ?? index, 0, ...added)
  if (await commit(next)) locate(added[added.length - 1].id)
}

export const moveSong = async(from: number, to: number | null) => {
  const next = tracks.value.slice()
  const [song] = next.splice(from, 1)
  if (!song) return
  if (to != null) next.splice(to, 0, song)
  if (await commit(next) && to != null) locate(song.id)
}

export const syncEditor = async() => {
  if (busy.value || !draftId.value) return
  busy.value = true
  try {
    if (await syncWyRemoteDraft(board.value)) original.value = tracks.value
    await updateWyDirtyStatus(board.value)
  } catch {
    toast('同步失败，本地草稿已保留', 'error')
  } finally {
    busy.value = false
  }
}

export let dragged: Song[] = []
export const startDrag = (event: DragEvent, songs: Song[]) => {
  dragged = songs
  event.dataTransfer?.setData('application/x-lx-draft', songs[0].id)
}
export const endDrag = () => { dragged = [] }
