<template>
  <div :class="$style.container">
    <div :class="$style.songListHeader">
      <div :class="$style.songListHeaderLeft" :style="{ backgroundImage: 'url('+(picUrl || listDetailInfo.info.img)+')' }">
        </div>
      <div :class="$style.songListHeaderMiddle">
        <h3 :title="listDetailInfo.info.name">{{ listDetailInfo.info.name }}</h3>
        <div v-if="listDetailInfo.source == 'wy' && listDetailInfo.detailType == 'songList' && listDetailInfo.info.name" :class="$style.stats">
          <span><svg-icon name="music" />{{ listDetailInfo.total }}</span>
          <span v-if="listDetailInfo.info.play_count"><svg-icon name="headphones" />{{ listDetailInfo.info.play_count }}</span>
          <CollectCount v-if="listDetailInfo.info.collect_count != null" :count="listDetailInfo.info.collect_count" />
        </div>
        <p :title="listDetailInfo.info.desc">{{ listDetailInfo.info.desc }}</p>
      </div>
      <div :class="$style.songListHeaderRight">
        <base-btn
          :class="$style.headerRightBtn"
          :disabled="!!listDetailInfo.noItemLabel"
          @click="handlePlayAll"
        >
          {{ $t('list__play') }}
        </base-btn>
        <base-btn
          :class="$style.headerRightBtn"
          :disabled="!!listDetailInfo.noItemLabel"
          @click="handleCollect"
        >
          {{ $t('list__collect') }}
        </base-btn>
        <base-btn :class="$style.headerRightBtn" @click="handleBack">{{ $t('back') }}</base-btn>
      </div>
    </div>
    <div v-if="isWyAlbum" :class="$style.albumTools">
      <template v-if="albumIndex >= 0">
        <base-btn :disabled="albumIndex == 0" @click="step(-1)">上一张</base-btn>
        <span>{{ albumIndex + 1 }} / {{ sequence.length }}</span>
        <base-btn :disabled="albumIndex == sequence.length - 1" @click="step(1)">下一张</base-btn>
      </template>
      <template v-if="ready">
        <span>已收录 {{ collected }} / {{ listDetailInfo.list.length }}</span>
        <base-btn :disabled="collected == listDetailInfo.list.length" @click="insertSongs(listDetailInfo.list)">添加全部</base-btn>
      </template>
      <base-btn v-else-if="!editorOpen" @click="openEditor()">双栏编辑</base-btn>
    </div>
    <div :class="$style.list">
      <material-online-list
        ref="listRef"
        :page="listDetailInfo.page"
        :limit="listDetailInfo.limit"
        :total="listDetailInfo.total"
        :list="listDetailInfo.list"
        :no-item="listDetailInfo.noItemLabel"
        @play-list="handlePlayList"
        @toggle-page="togglePage"
      />
    </div>
  </div>
</template>

<script lang="ts">
import CollectCount from '../CollectCount.vue'
import { openEditor, editorOpen, ready, included, insertSongs } from '@renderer/store/list/editor'
import { useAlbumSequence, useAlbumProgress } from '../../Search/albumProgress'
import { computed, ref, watch } from '@common/utils/vueTools'
import { listDetailInfo } from '@renderer/store/songList/state'
import { setVisibleListDetail } from '@renderer/store/songList/action'
// 【引入 useRoute】用来判断当前是不是专辑页
import { onBeforeRouteLeave, useRouter, useRoute } from '@common/utils/vueRouter'
import { addSongListDetail, playSongListDetail } from './action'
import useList from './useList'
import useKeyBack from './useKeyBack'


const source = ref<LX.OnlineSource>('kw')
const id = ref<string>('')
const page = ref<number>(1)
const picUrl = ref<string>('')
const refresh = ref<boolean>(false)


interface Query {
  source?: string
  id?: string
  page?: string
  picUrl?: string
  type?: 'album'
  refresh?: 'true'
  fromName?: string
}

const verifyQueryParams = async function(this: any, to: { query: Query, path: string }, from: any, next: (route?: { path: string, query: Query }) => void) {
  let _source = to.query.source
  let _id = to.query.id
  let _page: string | undefined = to.query.page
  let _picUrl: string | undefined = to.query.picUrl
  let _type: 'album' | undefined = to.query.type
  let _refresh: 'true' | undefined = to.query.refresh

  if (_source == null || _id == null) {
    if (listDetailInfo.key) {
      _source = listDetailInfo.source
      _id = listDetailInfo.id
      _page = listDetailInfo.page.toString()
      _picUrl = listDetailInfo.info.img
      _type = listDetailInfo.detailType == 'album' ? 'album' : undefined
    } else {
      setVisibleListDetail(false)
      next({ path: '/songList/list', query: {} })
      return
    }

    next({
      path: to.path,
      query: { ...to.query, source: _source, id: _id, page: _page, picUrl: _picUrl, type: _type, refresh: _refresh },
    })
    return
  }
  next()
  setVisibleListDetail(true)
  source.value = _source as LX.OnlineSource
  id.value = _id
  page.value = _page ? parseInt(_page) : 1
  picUrl.value = _picUrl ?? ''
  refresh.value = _refresh ? _refresh == 'true' : false
  if (to.query.fromName) window.lx.songListInfo.fromName = to.query.fromName
}


export default {
  components: { CollectCount },
  beforeRouteEnter: verifyQueryParams,
  beforeRouteUpdate: verifyQueryParams,
  setup() {
    const router = useRouter()
    const route = useRoute() // 获取当前路由信息

    const {
      listRef,
      listDetailInfo,
      getListData,
      handlePlayList,
    } = useList()

    const isWyAlbum = computed(() => route.query.type == 'album' && route.query.source == 'wy')
    const sequence = useAlbumSequence()
    const albumIndex = computed(() => sequence.value.findIndex(item => item.id == route.query.id))
    const collected = computed(() => listDetailInfo.list.filter(item => included.value.has(item.id)).length)
    const step = (offset: number) => {
      const album = sequence.value[albumIndex.value + offset]
      if (album) void router.replace({ path: route.path, query: { ...route.query, id: album.id } })
    }
    const { remember } = useAlbumProgress()
    watch(() => listDetailInfo.list, () => {
      if (isWyAlbum.value && route.query.artistId && listDetailInfo.id == route.query.id && listDetailInfo.list.length) remember(listDetailInfo.id)
    }, { immediate: true })

    const saveScrollPosition = () => {
      const scrollTop = listRef.value?.getScrollTop?.()
      if (scrollTop == null) return
      listDetailInfo.scrollPosition = scrollTop
    }


    const togglePage = (page: number) => {
      void getListData(source.value, id.value, page, refresh.value)
    }

    const handleBack = () => {
      saveScrollPosition()
      setVisibleListDetail(false)
      if (!route.query.artistId && window.lx.songListInfo.fromName) void router.replace({ name: window.lx.songListInfo.fromName })
      else router.back()
    }

    useKeyBack(handleBack)
    onBeforeRouteLeave(saveScrollPosition)

    // 【新增】：代理播放全部按钮的点击，把 isAlbum 标识传给 action
    const handlePlayAll = () => {
      void playSongListDetail(listDetailInfo.id, listDetailInfo.source, listDetailInfo.list, 0, route.query.type === 'album')
    }

    // 【新增】：代理收藏按钮的点击，把 isAlbum 标识传给 action
    const handleCollect = () => {
      void addSongListDetail(listDetailInfo.id, listDetailInfo.source, listDetailInfo.info.name, route.query.type === 'album')
    }

    watch([source, id, page, refresh], async([_source, _id, _page, _refresh]) => {
      if (!_source || !_id) return router.replace({ path: '/songList/list' })
      void getListData(_source, _id, _page, _refresh)
    }, {
      immediate: true,
    })

    return {
      isWyAlbum,
      sequence,
      albumIndex,
      step,
      collected,
      ready,
      editorOpen,
      openEditor,
      insertSongs,
      source,
      id,
      page,
      picUrl,
      listDetailInfo,
      listRef,
      togglePage,
      handlePlayAll,
      handleCollect,
      handlePlayList,
      handleBack,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.container {
  display: flex;
  flex-flow: column nowrap;
}

.albumTools {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 15px;
  font-size: 12px;
  color: var(--color-font-label);
}
.songListHeader {
  flex: none;
  display: flex;
  flex-flow: row nowrap;
  height: 80px;
}
.songListHeaderLeft {
  flex: none;
  margin-left: 15px;
  height: 100%;
  aspect-ratio: 1 / 1;
  position: relative;
  overflow: hidden;
  border-radius: 4px;
  background-position: center;
  background-size: cover;
  opacity: .9;
  box-shadow: 0 0 2px 0 rgba(0,0,0,.2);
}
.stats {
  display: flex;
  gap: 15px;
  margin-bottom: 5px;
  color: var(--color-font-label);
  font-size: 12px;
  line-height: 1.2;
  svg {
    margin-right: 2px;
  }
}

.songListHeaderMiddle {
  flex: auto;
  padding: 2px 7px;
  min-width: 0;
  h3 {
    .mixin-ellipsis-1();
    line-height: 1.2;
    padding-bottom: 5px;
    color: var(--color-font);
  }
  p {
    .mixin-ellipsis(3);
    font-size: 12px;
    line-height: 1.2;
    color: var(--color-font-label);
  }
  .stats + p {
    .mixin-ellipsis(2);
  }
}
.songListHeaderRight {
  flex: none;
  display: flex;
  align-items: center;
  padding-right: 15px;

  .headerRightBtn {
    border-radius: 0;
    &:first-child {
      border-top-left-radius: 4px;
      border-bottom-left-radius: 4px;
    }
    &:last-child {
      border-top-right-radius: 4px;
      border-bottom-right-radius: 4px;
    }
  }
}

.list {
  position: relative;
  width: 100%;
  min-height: 0;
  flex: auto;
  height: 100%;
}
</style>
