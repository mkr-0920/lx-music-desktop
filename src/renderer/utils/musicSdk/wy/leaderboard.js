import { weapi } from './utils/crypto'
import { httpFetch } from '../../request'
import musicDetailApi from './musicDetail'
import { handleResult } from './utils/parser'
import { getRequestOptions } from './recommend/utils'
import { appSetting } from '@renderer/store/setting'
import { toast } from '@renderer/plugins/Tips'

// 个人听歌排行 (/api/v1/play/record, weapi + 用户 Cookie)
// type=1 本周 (weekData), type=0 所有时间 (allData)
const USER_RECORD_BOARDS = [
  { id: 'wy__user_record_week', name: '我的本周听歌排行', bangid: 'user_record_week', type: 1 },
  { id: 'wy__user_record_all', name: '我的总听歌排行', bangid: 'user_record_all', type: 0 },
]

const topList = [...USER_RECORD_BOARDS.map(({ id, name, bangid }) => ({ id, name, bangid })),
  { id: 'wy__19723756', name: '飙升榜', bangid: '19723756' },
  { id: 'wy__3779629', name: '新歌榜', bangid: '3779629' },
  { id: 'wy__2884035', name: '原创榜', bangid: '2884035' },
  { id: 'wy__3778678', name: '热歌榜', bangid: '3778678' },
  { id: 'wy__991319590', name: '说唱榜', bangid: '991319590' },
  { id: 'wy__71384707', name: '古典榜', bangid: '71384707' },
  { id: 'wy__1978921795', name: '电音榜', bangid: '1978921795' },
  { id: 'wy__5453912201', name: '黑胶VIP爱听榜', bangid: '5453912201' },
  { id: 'wy__71385702', name: 'ACG榜', bangid: '71385702' },
  { id: 'wy__745956260', name: '韩语榜', bangid: '745956260' },
  { id: 'wy__10520166', name: '国电榜', bangid: '10520166' },
  { id: 'wy__180106', name: 'UK排行榜周榜', bangid: '180106' },
  { id: 'wy__60198', name: '美国Billboard榜', bangid: '60198' },
  { id: 'wy__3812895', name: 'Beatport全球电子舞曲榜', bangid: '3812895' },
  { id: 'wy__21845217', name: 'KTV唛榜', bangid: '21845217' },
  { id: 'wy__60131', name: '日本Oricon榜', bangid: '60131' },
  { id: 'wy__2809513713', name: '欧美热歌榜', bangid: '2809513713' },
  { id: 'wy__2809577409', name: '欧美新歌榜', bangid: '2809577409' },
  { id: 'wy__27135204', name: '法国 NRJ Vos Hits 周榜', bangid: '27135204' },
  { id: 'wy__3001835560', name: 'ACG动画榜', bangid: '3001835560' },
  { id: 'wy__3001795926', name: 'ACG游戏榜', bangid: '3001795926' },
  { id: 'wy__3001890046', name: 'ACG VOCALOID榜', bangid: '3001890046' },
  { id: 'wy__3112516681', name: '中国新乡村音乐排行榜', bangid: '3112516681' },
  { id: 'wy__5059644681', name: '日语榜', bangid: '5059644681' },
  { id: 'wy__5059633707', name: '摇滚榜', bangid: '5059633707' },
  { id: 'wy__5059642708', name: '国风榜', bangid: '5059642708' },
  { id: 'wy__5338990334', name: '潜力爆款榜', bangid: '5338990334' },
  { id: 'wy__5059661515', name: '民谣榜', bangid: '5059661515' },
  { id: 'wy__6688069460', name: '听歌识曲榜', bangid: '6688069460' },
  { id: 'wy__6723173524', name: '网络热歌榜', bangid: '6723173524' },
  { id: 'wy__6732051320', name: '俄语榜', bangid: '6732051320' },
  { id: 'wy__6732014811', name: '越南语榜', bangid: '6732014811' },
  { id: 'wy__6886768100', name: '中文DJ榜', bangid: '6886768100' },
  { id: 'wy__6939992364', name: '俄罗斯top hit流行音乐榜', bangid: '6939992364' },
  { id: 'wy__7095271308', name: '泰语榜', bangid: '7095271308' },
  { id: 'wy__7356827205', name: 'BEAT排行榜', bangid: '7356827205' },
  { id: 'wy__7325478166', name: '编辑推荐榜VOL.44 天才女子摇滚乐队boygenius剖白卑微心迹', bangid: '7325478166' },
  { id: 'wy__7603212484', name: 'LOOK直播歌曲榜', bangid: '7603212484' },
  { id: 'wy__7775163417', name: '赏音榜', bangid: '7775163417' },
  { id: 'wy__7785123708', name: '黑胶VIP新歌榜', bangid: '7785123708' },
  { id: 'wy__7785066739', name: '黑胶VIP热歌榜', bangid: '7785066739' },
  { id: 'wy__7785091694', name: '黑胶VIP爱搜榜', bangid: '7785091694' },
]

export default {
  limit: 100000,
  list: [
    {
      id: 'wybsb',
      name: '飙升榜',
      bangid: '19723756',
    },
    {
      id: 'wyrgb',
      name: '热歌榜',
      bangid: '3778678',
    },
    {
      id: 'wyxgb',
      name: '新歌榜',
      bangid: '3779629',
    },
    {
      id: 'wyycb',
      name: '原创榜',
      bangid: '2884035',
    },
    {
      id: 'wygdb',
      name: '古典榜',
      bangid: '71384707',
    },
    {
      id: 'wydouyb',
      name: '抖音榜',
      bangid: '2250011882',
    },
    {
      id: 'wyhyb',
      name: '韩语榜',
      bangid: '745956260',
    },
    {
      id: 'wydianyb',
      name: '电音榜',
      bangid: '1978921795',
    },
    {
      id: 'wydjb',
      name: '电竞榜',
      bangid: '2006508653',
    },
    {
      id: 'wyktvbb',
      name: 'KTV唛榜',
      bangid: '21845217',
    },
  ],
  getUrl(id) {
    return `https://music.163.com/discover/toplist?id=${id}`
  },
  regExps: {
    list: /<textarea id="song-list-pre-data" style="display:none;">(.+?)<\/textarea>/,
  },
  _requestBoardsObj: null,
  getBoardsData() {
    if (this._requestBoardsObj) this._requestBoardsObj.cancelHttp()
    this._requestBoardsObj = httpFetch('https://music.163.com/weapi/toplist', {
      method: 'post',
      form: weapi({}),
    })
    return this._requestBoardsObj.promise
  },
  getData(id) {
    const requestBoardsDetailObj = httpFetch('https://music.163.com/weapi/v3/playlist/detail', {
      method: 'post',
      form: weapi({
        id,
        n: 100000,
        p: 1,
      }),
    })
    return requestBoardsDetailObj.promise
  },

  /**
   * 获取个人听歌排行 (/api/v1/play/record)
   * @param {number} type 1: 最近一周, 0: 所有时间
   */
  getUserRecordData(type) {
    // 不传 forceOs: 网易云会校验 Cookie 里 os/appver 与登录态匹配, 改写会导致 400 无权限
    const options = getRequestOptions()
    // getRequestOptions 未配置 Cookie 时返回 'mobile' 字符串 (且已 toast 提示)
    const cookie = typeof options == 'object' ? options.headers?.Cookie : null
    if (!cookie) return Promise.resolve(null)

    // uid 必须传当前登录用户真实 ID (uid=0 会返回 400 无权限)
    const uid = appSetting['common.wyUserId']
    if (!uid) {
      toast('请先在设置中填写网易云 UID')
      return Promise.resolve(null)
    }

    const requestObj = httpFetch('https://music.163.com/weapi/v1/play/record', {
      method: 'post',
      headers: {
        Cookie: cookie,
      },
      form: weapi({
        uid,
        type,
      }),
    })
    return requestObj.promise
  },

  /**
   * 个人听歌排行榜单条目 -> 标准列表结构
   * song 为老版歌曲对象 (ar/al/dt/hr/sq/h/l), 直接走 parser.handleResult
   */
  async getUserRecordList(bangid, page) {
    const board = USER_RECORD_BOARDS.find(b => b.bangid == bangid)
    const resp = await this.getUserRecordData(board.type)
    // 未配置 Cookie -> 返回空列表 (页面显示"无内容")
    if (!resp || resp.statusCode !== 200 || resp.body?.code !== 200) {
      if (resp && resp.statusCode === 200 && resp.body?.code != null && resp.body.code !== 200) {
        throw new Error(`获取听歌排行失败: ${resp.body.message ?? resp.body.code}`)
      }
      return {
        total: 0,
        list: [],
        limit: this.limit,
        page,
        source: 'wy',
      }
    }
    const rawData = board.type == 1 ? resp.body.weekData : resp.body.allData
    const list = handleResult(rawData?.map(item => item.song) ?? [])
    return {
      total: list.length,
      list,
      limit: this.limit,
      page,
      source: 'wy',
    }
  },

  filterBoardsData(rawList) {
    // console.log(rawList)
    let list = []
    for (const board of rawList) {
      // 排除 MV榜
      // if (board.id == 201) continue
      list.push({
        id: 'wy__' + board.id,
        name: board.name,
        bangid: String(board.id),
      })
    }
    return list
  },
  async getBoards(retryNum = 0) {
    // if (++retryNum > 3) return Promise.reject(new Error('try max num'))
    // let response
    // try {
    //   response = await this.getBoardsData()
    // } catch (error) {
    //   return this.getBoards(retryNum)
    // }
    // console.log(response.body)
    // if (response.statusCode !== 200 || response.body.code !== 200) return this.getBoards(retryNum)
    // const list = this.filterBoardsData(response.body.list)
    // console.log(list)
    // console.log(JSON.stringify(list))
    // this.list = list
    // return {
    //   list,
    //   source: 'wy',
    // }
    this.list = topList
    return {
      list: topList,
      source: 'wy',
    }
  },
  async getList(bangid, page, retryNum = 0) {
    // 个人听歌排行 (专用接口, 不走歌单详情管道)
    if (bangid == 'user_record_week' || bangid == 'user_record_all') {
      return this.getUserRecordList(bangid, page)
    }
    if (++retryNum > 6) return Promise.reject(new Error('try max num'))
    // console.log(bangid)
    let resp
    try {
      resp = await this.getData(bangid)
    } catch (err) {
      if (err.message == 'try max num') {
        throw err
      } else {
        return this.getList(bangid, page, retryNum)
      }
    }
    if (resp.statusCode !== 200 || resp.body.code !== 200) return this.getList(bangid, page, retryNum)
    // console.log(resp.body)
    let musicDetail
    try {
      musicDetail = await musicDetailApi.getList(resp.body.playlist.trackIds.map(trackId => trackId.id))
    } catch (err) {
      console.log(err)
      if (err.message == 'try max num') {
        throw err
      } else {
        return this.getList(bangid, page, retryNum)
      }
    }
    // console.log(musicDetail)
    return {
      total: musicDetail.list.length,
      list: musicDetail.list,
      limit: this.limit,
      page,
      source: 'wy',
    }
  },

  getDetailPageUrl(id) {
    if (typeof id == 'string') id = id.replace('wy__', '')
    return `https://music.163.com/#/discover/toplist?id=${id}`
  },
}
