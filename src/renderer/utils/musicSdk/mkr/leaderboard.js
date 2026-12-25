import { formatPlayCount } from '../../index'
import { getPlaylistDetail, getPlaylistTracks } from '../wy/playlist'
import { weapiRequest } from '../wy/utils/index'
import { appSetting } from '@renderer/store/setting'

export default {
  async getBoards() {
    const uid = appSetting['common.wyUserId'].trim()
    if (!uid) return { list: [], source: 'mkr' }

    const cookie = appSetting['common.wyCookie'].trim()
    const limit = 30
    const list = []

    for (let offset = 0; ; offset += limit) {
      const { body, statusCode } = await weapiRequest('/user/playlist', {
        uid,
        limit,
        offset,
        includeVideo: true,
      }, cookie).promise

      if (statusCode !== 200 || body?.code !== 200 || !Array.isArray(body.playlist)) {
        throw new Error(body?.message || `获取网易云用户歌单失败 (${body?.code ?? statusCode})`)
      }
      for (const item of body.playlist) {
        list.push({
          id: `mkr__${item.id}`,
          name: item.name,
          bangid: String(item.id),
          owned: String(item.userId ?? item.creator?.userId) == uid,
        })
      }
      if (!body.more || !body.playlist.length) break
    }

    return { list, source: 'mkr' }
  },

  async getList(bangid) {
    const cookie = appSetting['common.wyCookie'].trim()
    const playlist = await getPlaylistDetail(bangid, cookie)
    const list = await getPlaylistTracks(playlist.trackIds, cookie)

    return {
      list,
      total: list.length,
      limit: list.length + 1,
      page: 1,
      source: 'wy',
      info: {
        play_count: formatPlayCount(playlist.playCount),
        name: playlist.name,
        img: playlist.coverImgUrl,
        desc: playlist.description,
        author: playlist.creator?.nickname,
      },
    }
  },
}
