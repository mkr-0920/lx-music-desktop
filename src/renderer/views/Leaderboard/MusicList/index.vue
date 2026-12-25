<template>
  <div :class="$style.container">
    <material-online-list
      ref="listRef"
      :page="listDetailInfo.page"
      :limit="listDetailInfo.limit"
      :total="listDetailInfo.total"
      :list="listDetailInfo.list"
      :no-item="listDetailInfo.noItemLabel"
      @show-menu="hideListsMenu"
      @play-list="handlePlayList"
      @toggle-page="togglePage"
    />
  </div>
</template>

<script setup lang="ts">
import { watch } from '@common/utils/vueTools'
import useList from './useList'


const props = defineProps<{
  source: LX.OnlineSource
  boardId?: string
  refreshBoardId?: string
}>()

const emit = defineEmits(['show-menu', 'refresh-start'])

const {
  listRef,
  listDetailInfo,
  getList,
  handlePlayList,
  cancel,
} = useList()

watch(() => props.boardId, (boardId) => {
  if (!boardId) {
    cancel()
    return
  }
  const refresh = props.refreshBoardId === boardId
  if (refresh) emit('refresh-start')
  void getList(boardId, 1, refresh)
}, {
  immediate: true,
})


const hideListsMenu = () => {
  emit('show-menu')
}

const togglePage = (page: number) => {
  void getList(listDetailInfo.id, page)
}

const hideMenu = () => {
  listRef.value?.handleMenuClick()
}

const handleRefresh = async(id: string) => getList(id, 1, true)
defineExpose({ hideMenu, handleRefresh })


</script>


<style lang="less" module>
.container {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
}

.list {
  overflow: hidden;
  height: 100%;
  flex: auto;
}

</style>
