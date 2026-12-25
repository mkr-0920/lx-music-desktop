import { eapiRequest } from '../utils/index'
import { handleResult } from '../utils/parser'
import { getFmLimit, getRequestOptions } from './utils'

export default {
  getBoards: async() => {
    const extJson = JSON.stringify({
      clientLibraAbTest: { 'fm-style-reopen': 't3', fmNameTest0422: 'c' },
      isHomePageNewFramework: true,
      userSetFMMode: true,
      enableAutoPlay: true,
    })

    const request = eapiRequest(
      '/api/link/position/show/resource',
      {
        positionCode: 'FMTopModeDialog',
        extJson,
        header: '{}',
        e_r: true,
      },
      getRequestOptions('android'),
    )

    const { body } = await request.promise
    const dslData = body?.data?.crossPlatformResource?.dslData || {}
    const list = []

    if (dslData.recommendModeList) {
      dslData.recommendModeList.forEach(mode => {
        list.push({
          id: `wy_fm__${mode.code}`,
          name: mode.title,
          bangid: mode.code,
        })
      })
    }

    if (dslData.currentSceneList) {
      dslData.currentSceneList.forEach(scene => {
        list.push({
          id: `wy_fm__scene_${scene.code}`,
          name: scene.title,
          bangid: `SCENE_RCMD@${scene.code}`,
        })
      })
    }

    return {
      list,
      source: 'wy_fm',
    }
  },

  /**
   * @param {string} bangid
   * @param {number} page
   * @param {{ signal?: AbortSignal, initialList?: any[], onBatch?: (list: any[]) => void }} options
   */
  getList: async(bangid, page, { signal, initialList = [], onBatch } = {}) => {
    const options = getRequestOptions('android')
    if (!options.headers?.Cookie) {
      throw new Error('请先在设置中填写网易云 Cookie')
    }

    // 排行榜按 id 加载，传入的是 scene_<code>，不是榜单元数据里的 bangid。
    const id = bangid.replace(/^wy_fm__/, '')
    const [mode, subMode] = id.replace(/^scene_/, 'SCENE_RCMD@').split('@')
    if (mode === 'SCENE_RCMD' && !subMode) throw new Error('缺少私人 FM 场景')

    const targetTotal = getFmLimit()
    const batchSize = 3
    const collectedList = initialList.slice(0, targetTotal)
    const seen = new Set(collectedList.map(song => song.songmid))
    // 允许少量额外请求补足重复歌曲，避免推荐重复时无限加载。
    const maxBatches = Math.ceil((targetTotal - collectedList.length) / batchSize) + 3

    const requestData = {
      mode,
      entranceType: 'main_bottom_tab',
      limit: String(batchSize),
      openAidj: 'false',
      header: '{}',
      e_r: true,
    }
    if (subMode) requestData.subMode = subMode

    for (let i = 0; i < maxBatches && collectedList.length < targetTotal; i++) {
      if (i) await new Promise(resolve => setTimeout(resolve, 200))
      signal?.throwIfAborted()
      const request = eapiRequest('/api/v1/radio/get', requestData, options)
      const cancel = () => request.cancelHttp?.()
      signal?.addEventListener('abort', cancel, { once: true })
      try {
        const response = await request.promise
        signal?.throwIfAborted()
        const { code, message, data: rawData } = response.body
        if (code !== 200 || !Array.isArray(rawData)) {
          throw new Error(`获取私人 FM 失败: ${message ?? code}`)
        }
        if (!rawData.length) break

        const previousLength = collectedList.length
        for (const song of handleResult(rawData)) {
          if (seen.has(song.songmid)) continue
          seen.add(song.songmid)
          collectedList.push(song)
          if (collectedList.length >= targetTotal) break
        }
        if (collectedList.length > previousLength) onBatch?.([...collectedList])
      } finally {
        signal?.removeEventListener('abort', cancel)
      }
    }

    return {
      list: collectedList,
      allPage: 1,
      limit: collectedList.length,
      total: collectedList.length,
      source: 'wy',
    }
  },
}
