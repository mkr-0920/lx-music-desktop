<template>
  <div class="list-item-cell song-red-count-column">
    <span v-if="songId" ref="element" class="no-select" :title="fullCount">{{ displayCount }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { appSetting } from '@renderer/store/setting'
import { getCachedSongRedCount, subscribeSongRedCount } from '@renderer/utils/musicSdk/wy/songRedCount'

const props = defineProps<{ musicInfo: LX.Music.MusicInfo }>()
const songId = computed(() => {
  if (props.musicInfo.source !== 'wy') return null
  const id = String(props.musicInfo.meta.songId)
  return /^[1-9]\d*$/.test(id) ? id : null
})
const element = ref<HTMLElement | null>(null)
const count = ref<number | null>()
const locale = computed(() => appSetting['common.langId'] ?? 'zh-cn')
const countFormatter = computed(() => new Intl.NumberFormat(locale.value, { notation: 'compact', maximumFractionDigits: 1 }))
const displayCount = computed(() => count.value == null ? '—' : countFormatter.value.format(count.value))
const fullCount = computed(() => count.value?.toLocaleString(locale.value))

watch([element, songId], ([target, id], _, onCleanup) => {
  count.value = id ? getCachedSongRedCount(id) : undefined
  if (!target || !id) return

  let timer: number | undefined
  let unsubscribe: (() => void) | undefined
  const stop = () => {
    window.clearTimeout(timer)
    unsubscribe?.()
    unsubscribe = undefined
  }
  const observer = new IntersectionObserver(entries => {
    stop()
    const entry = entries.at(-1)
    if (!entry?.isIntersecting || entry.intersectionRatio < 0.01) return
    // 快速滚过的行不发请求。
    timer = window.setTimeout(() => {
      unsubscribe = subscribeSongRedCount(id, value => { count.value = value })
    }, 180)
  }, { threshold: 0.01 })
  observer.observe(target)
  onCleanup(() => {
    observer.disconnect()
    observer.takeRecords()
    stop()
  })
}, { flush: 'post' })
</script>
