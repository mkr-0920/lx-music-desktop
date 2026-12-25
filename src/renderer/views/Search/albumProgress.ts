import { computed, ref, watch } from '@common/utils/vueTools'
import { toast } from '@renderer/plugins/Tips'
import music from '@renderer/utils/musicSdk'
import { useRoute } from '@common/utils/vueRouter'

export const sortAlbums = (albums: any[], sort: string) => [...albums].sort((a, b) => sort == 'oldest'
  ? a.publishTimestamp - b.publishTimestamp
  : b.publishTimestamp - a.publishTimestamp)

export const loadAlbumPage = async(id: string, page: number) => {
  return (music as any).wy.artist.getAlbums(id, page)
}

// 歌手页还在分页时就打开专辑，继续补齐曲序所需的专辑列表。
export const useAlbumSequence = () => {
  const route = useRoute()
  const sequence = ref<any[]>([])
  watch(() => route.query.artistId, async(id, _, onCleanup) => {
    let cancelled = false
    onCleanup(() => { cancelled = true })
    const cache = window.lx.artistDetailInfo.caches.find(item => item.id == id)
    sequence.value = cache ? sortAlbums(cache.albums, cache.sort) : []
    if (!cache) return
    try {
      while (cache.more) {
        const page = await loadAlbumPage(cache.id, cache.nextPage)
        if (cancelled) return
        cache.albums.push(...page.list)
        cache.nextPage++
        cache.more = page.more
        sequence.value = sortAlbums(cache.albums, cache.sort)
      }
    } catch {
      if (!cancelled) toast('专辑列表未加载完整，返回歌手页可重试', 'error')
    }
  }, { immediate: true })
  return sequence
}

export const useAlbumProgress = () => {
  const route = useRoute()
  const key = computed(() => 'wy-albums:' + String(route.query.artistId ?? route.query.id))
  const history = ref<string[]>([])
  watch(key, value => {
    history.value = localStorage.getItem(value)?.split(',') ?? []
  }, { immediate: true })
  const remember = (id: string) => {
    const ids = localStorage.getItem(key.value)?.split(',') ?? []
    history.value = [id, ...ids.filter(item => item != id)]
    localStorage.setItem(key.value, history.value.join(','))
  }
  return { history, remember }
}
