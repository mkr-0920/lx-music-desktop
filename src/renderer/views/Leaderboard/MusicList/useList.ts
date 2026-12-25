import { nextTick, onBeforeUnmount, ref } from '@common/utils/vueTools'
import { cancelListDetailLoad, clearListDetail, getAndSetListDetail } from '@renderer/store/leaderboard/action'
import { isFmBoard } from '@renderer/store/leaderboard/fm'
import { listDetailInfo } from '@renderer/store/leaderboard/state'
import { toast } from '@renderer/plugins/Tips'
import { playSongListDetail } from '../action'

export default () => {
  const listRef = ref<any>(null)
  let loadId = 0

  const cancel = () => {
    loadId++
    cancelListDetailLoad()
    if (isFmBoard(listDetailInfo.id)) clearListDetail()
  }
  onBeforeUnmount(cancel)

  const handlePlayList = (index: number) => {
    void playSongListDetail(listDetailInfo.id, listDetailInfo.list, index)
  }

  const getList = async(id: string, page: number, refresh = false) => {
    const current = ++loadId
    try {
      await getAndSetListDetail(id, page, refresh)
      await nextTick()
      if (loadId === current) listRef.value?.scrollToTop()
    } catch {
      if (refresh && loadId === current && listDetailInfo.list.length) toast(window.i18n.t('list__load_failed'))
    }
  }
  return {
    listRef,
    listDetailInfo,
    getList,
    handlePlayList,
    cancel,
  }
}
