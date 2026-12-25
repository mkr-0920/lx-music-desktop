<template>
  <aside :class="$style.editor" :style="{ width: folded ? '32px' : width }">
    <button v-if="folded" :class="$style.expand" @click="folded = false">‹ 展开歌单</button>
    <div v-show="!folded" :class="$style.body" @click="menu = -1">
      <div :class="$style.grip" @pointerdown="resize" />
      <header>
        <select :value="board" :disabled="busy" @change="choose">
          <option disabled value="">选择自建歌单</option>
          <option v-for="item in targets" :key="item.id" :value="item.id">{{ item.name }}</option>
        </select>
        <button
          :class="$style.heart" :aria-pressed="showRedCount" :title="showRedCount ? '隐藏网易云红心数' : '显示网易云红心数'"
          @click="updateSetting({ 'list.isShowWyRedCount': !showRedCount })"
        >{{ showRedCount ? '♥' : '♡' }}</button>
        <button title="折叠" @click="folded = true">›</button>
        <button title="退出双栏编辑" :disabled="busy" @click="closeEditor">×</button>
      </header>
      <template v-if="draftId">
        <div :class="$style.tools">
          <input v-model="query" placeholder="歌曲、歌手或专辑" @keydown.enter="findNext">
          <button v-if="query" @click="findNext">{{ matches.length }} 处 ↓</button>
          <select v-model="insertion" title="添加位置">
            <option value="end">加到末尾</option>
            <option value="start">加到顶部</option>
            <option value="after">选中曲后</option>
          </select>
        </div>
        <div ref="list" class="scroll" :class="$style.rows" @dragover="hover" @drop="drop" @dragleave.self="line = -1" @scroll="menu = -1">
          <div
            v-for="(song, index) in tracks" :id="'draft-' + song.id" :key="song.id" :data-index="index"
            :class="[$style.row, { [$style.active]: focusId == song.id, [$style.before]: line == index, [$style.match]: matches.includes(index) }]"
            draggable="true" @dragstart="dragFrom($event, index)" @dragend="clearDrag"
            @click="focusId = song.id" @dblclick="playList(draftId, index)" @contextmenu.prevent="showMenu($event, index)"
          >
            <span>⠿ {{ index + 1 }}</span>
            <div :class="$style.info">
              <div :title="song.name">{{ song.name }}</div>
              <small :title="credits(song)">{{ credits(song) }}</small>
            </div>
            <div :class="$style.numbers">
              <span>{{ song.interval }}</span>
              <div v-if="showRedCount && song.source == 'wy'" :class="$style.likes" :title="$t('music_wy_red_count')">
                <span aria-hidden="true">♥</span>
                <material-song-red-count :music-info="song" />
              </div>
            </div>
            <button title="移除" @click.stop="moveSong(index, null)" @dblclick.stop>×</button>
          </div>
          <div :class="{ [$style.before]: line == tracks.length }" />
          <p v-if="!tracks.length">从左侧拖入歌曲，或点击歌曲旁的 ＋</p>
        </div>
        <footer>
          <div>{{ tracks.length }} 首 · <span :class="{ [$style.dirty]: dirty }">{{ dirty ? '未同步' : '无待同步修改' }}</span> {{ changes }}</div>
          <div :class="$style.tools">
            <button :disabled="busy || !undoStack.length" title="Ctrl+Z" @click="historyStep(false)">撤销</button>
            <button :disabled="busy || !redoStack.length" title="Ctrl+Y" @click="historyStep(true)">重做</button>
            <base-btn :class="$style.sync" :disabled="busy || !dirty" @click="syncEditor">同步网易云</base-btn>
          </div>
        </footer>
        <div v-if="menu >= 0" :class="$style.menu" :style="{ top: menuY + 'px' }">
          <button @click="moveSong(menu, 0)">移至顶部</button>
          <button @click="moveSong(menu, tracks.length - 1)">移至底部</button>
          <form @submit.prevent.stop="jump">
            <input v-model="position" type="number" required min="1" :max="tracks.length" @click.stop>
            <button type="submit" @click.stop>移到此位置</button>
          </form>
          <button @click="moveSong(menu, null)">移除</button>
        </div>
      </template>
      <p v-else-if="busy">正在加载歌单…</p>
      <p v-else-if="!getWyUserId()">请先在基本设置中填写网易云用户 ID。</p>
      <p v-else-if="!targets.length">没有可用的自建歌单。<button @click="retry">重新加载</button></p>
      <p v-else>请从上方选择要编辑的网易云歌单。</p>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref, watch, onMounted, onBeforeUnmount } from '@common/utils/vueTools'
import { playList } from '@renderer/core/player'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { getWyUserId, loadWyLists, wyDirtyStatus } from '@renderer/store/list/wyUserList'
import {
  board, busy, closeEditor, draftId, dragged, endDrag, externalChange, focusId, folded, historyStep,
  included, insertSongs, insertion, locate, moveSong, openEditor, original, redoStack, startDrag,
  syncEditor, targets, tracks, undoStack,
} from '@renderer/store/list/editor'

const width = ref(localStorage.getItem('wy-editor-width') ?? '35%')
const query = ref('')
const showRedCount = computed(() => appSetting['list.isShowWyRedCount'])
const credits = (song: LX.Music.MusicInfo) => [song.singer, song.meta.albumName].filter(Boolean).join(' · ')
const list = ref<HTMLElement>()
const menu = ref(-1)
const menuY = ref(0)
const position = ref(1)
const line = ref(-1)
let from = -1
const dirty = computed(() => wyDirtyStatus[board.value])
const changes = computed(() => {
  if (!dirty.value) return ''
  const kept = original.value.filter(s => included.value.has(s.id))
  const old = new Set(kept.map(s => s.id))
  const orderChanged = tracks.value.filter(s => old.has(s.id)).some((s, i) => s.id != kept[i].id)
  const added = tracks.value.length - kept.length
  const removed = original.value.length - kept.length
  return [added && '+' + added, removed && '−' + removed, orderChanged && '已调序'].filter(Boolean).join(' ')
})
const matches = computed(() => query.value.trim()
  ? tracks.value.flatMap((s, i) => (s.name + ' ' + credits(s)).toLowerCase().includes(query.value.trim().toLowerCase()) ? [i] : [])
  : [])
const findNext = () => {
  const index = tracks.value.findIndex(s => s.id == focusId.value)
  const match = matches.value.find(i => i > index) ?? matches.value[0]
  if (match != null) locate(tracks.value[match].id)
}
const choose = (event: Event) => {
  query.value = ''
  void openEditor((event.target as HTMLSelectElement).value)
}
const retry = async() => {
  try {
    await loadWyLists(true)
    await openEditor()
  } catch {
    // 加载失败时保留重试入口。
  }
}
const resize = (event: PointerEvent) => {
  const grip = event.currentTarget as HTMLElement
  const rect = grip.closest('#workspace')!.getBoundingClientRect()
  grip.setPointerCapture(event.pointerId)
  grip.onpointermove = e => {
    width.value = Math.min(50, Math.max(25, (rect.right - e.clientX) * 100 / rect.width)) + '%'
  }
  grip.onlostpointercapture = () => {
    grip.onpointermove = null
    localStorage.setItem('wy-editor-width', width.value)
  }
}
const showMenu = (event: MouseEvent, index: number) => {
  menu.value = index
  position.value = index + 1
  focusId.value = tracks.value[index].id
  const rect = list.value!.parentElement!.getBoundingClientRect()
  menuY.value = Math.max(0, Math.min(event.clientY - rect.top, rect.height - 154))
}
const jump = () => {
  void moveSong(menu.value, position.value - 1)
  menu.value = -1
}
const dragFrom = (event: DragEvent, index: number) => {
  from = index
  startDrag(event, [tracks.value[index]])
}
const clearDrag = () => {
  from = line.value = -1
  endDrag()
}
const hover = (event: DragEvent) => {
  event.preventDefault()
  if (!dragged.length) return
  const row = (event.target as HTMLElement).closest<HTMLElement>('[data-index]')
  if (!row) line.value = tracks.value.length
  else {
    const rect = row.getBoundingClientRect()
    line.value = Number(row.dataset.index) + Number(event.clientY > rect.top + rect.height / 2)
  }
}
const drop = (event: DragEvent) => {
  event.preventDefault()
  if (!dragged.length) return
  hover(event)
  if (from == -1) void insertSongs(dragged, line.value)
  else void moveSong(from, line.value - Number(from < line.value))
  clearDrag()
}
const key = (event: KeyboardEvent) => {
  if (event.key == 'Escape') menu.value = -1
  if (!(event.ctrlKey || event.metaKey) || !draftId.value || folded.value || (event.target as HTMLElement).closest('input,textarea,[contenteditable]')) return
  const letter = event.key.toLowerCase()
  if (letter != 'z' && letter != 'y') return
  event.preventDefault()
  historyStep(letter == 'y' || event.shiftKey)
}
watch(getWyUserId, () => {
  if (!busy.value) closeEditor()
  else {
    const stop = watch(busy, value => {
      if (value) return
      stop()
      closeEditor()
    })
  }
})
onMounted(() => {
  window.app_event.on('myListUpdate', externalChange)
  window.addEventListener('keydown', key)
  window.addEventListener('dragend', clearDrag)
})
onBeforeUnmount(() => {
  window.app_event.off('myListUpdate', externalChange)
  window.removeEventListener('keydown', key)
  window.removeEventListener('dragend', clearDrag)
})
</script>

<style module lang="less">
.editor {
  position: relative;
  flex: none;
  min-width: min(275px, 43%);
  border-left: var(--color-list-header-border-bottom);
  font-size: 13px;
  &:has(.expand) { min-width: 0; }
  button:not(.sync), select, input { color: inherit; background: transparent; font: inherit; border: none; }
  button, select { cursor: pointer; }
  button:not(.sync) { padding: 5px; border-radius: 4px; }
  button:not(.sync):hover, select:hover { color: var(--color-primary); }
  button:disabled { opacity: .4; cursor: default; }
  option { background: var(--color-content-background); }
  input, select { min-width: 0; padding: 5px; }
  input { background: var(--color-primary-background-hover); border-radius: 4px; flex: 1; }
  p { padding: 20px; line-height: 1.6; color: var(--color-font-label); }
}
.body { position: absolute; inset: 0; display: flex; flex-direction: column; }
.grip { position: absolute; left: -3px; width: 7px; height: 100%; z-index: 2; cursor: col-resize; &:hover { background: var(--color-primary-alpha-200); } }
.expand { writing-mode: vertical-rl; height: 100%; width: 100%; letter-spacing: 3px; }
.body header, .tools { display: flex; align-items: center; gap: 5px; padding: 6px 12px; }
.body header {
  select { flex: 1; font-size: 15px; font-weight: bold; text-overflow: ellipsis; }
  button { font-size: 20px; line-height: 1; width: 26px; }
}
.rows { flex: 1; overflow-y: auto; margin-top: 6px; }
.row {
  -webkit-user-drag: element;
  display: flex; align-items: center; height: 50px; padding: 0 10px; gap: 8px; cursor: grab;
  content-visibility: auto;
  span, small { color: var(--color-font-label); font-size: 12px; }
  button { opacity: 0; }
  &:hover, &.active { background: var(--color-primary-background-hover); button { opacity: 1; } }
  &.active, &.match { color: var(--color-primary); }
}
.info, .numbers {
  display: flex;
  flex-direction: column;
  line-height: 17px;
  gap: 3px;
}
.info {
  flex: 1;
  min-width: 0;
  > * { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
}
.numbers { align-items: flex-end; font-variant-numeric: tabular-nums; }
.likes { display: flex; gap: 4px; white-space: nowrap; }
.row .likes > span, .editor button.heart[aria-pressed="true"] { color: #df5268; }
.before { border-top: 2px solid var(--color-primary); box-sizing: border-box; }
.body footer {
  border-top: var(--color-list-header-border-bottom); padding: 10px 12px 4px; font-size: 12px;
  .tools { padding: 5px 0; }
  .sync { margin-left: auto; font-size: 13px; }
}
.dirty { color: var(--color-primary); }
.menu {
  position: absolute; right: 12px; display: flex; flex-direction: column; padding: 6px;
  background: var(--color-content-background); box-shadow: 0 3px 15px #0003; border-radius: 6px;
  input { width: 56px; }
}
</style>
