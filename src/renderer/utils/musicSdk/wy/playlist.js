import musicDetailApi from './musicDetail'
import { eapiRequest } from './utils/index'

export const playlistPageSize = 1000

export const getPlaylistDetail = async(id, cookie) => {
  const { body } = await eapiRequest('/api/v6/playlist/detail', {
    id,
    n: 100000,
    s: 8,
  }, cookie ? { mobile: false, headers: { Cookie: cookie } } : 'pc').promise

  if (body?.code !== 200 || !Array.isArray(body.playlist?.trackIds)) {
    throw new Error(body?.message || `获取网易云歌单详情失败 (${body?.code ?? id})`)
  }
  return body.playlist
}

export const getPlaylistTracks = async(trackIds, cookie) => {
  const tracks = []
  for (let offset = 0; offset < trackIds.length; offset += playlistPageSize) {
    const ids = trackIds.slice(offset, offset + playlistPageSize).map(track => track.id)
    const { list } = await musicDetailApi.getList(ids, cookie)
    // 歌单的曲目顺序以 trackIds 为准。
    const byId = new Map(list.map(music => [String(music.songmid), music]))
    for (const id of ids) {
      const music = byId.get(String(id))
      if (music) tracks.push(music)
    }
  }
  return tracks
}
