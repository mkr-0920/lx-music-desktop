import { stdin, stdout } from 'node:process'
import { createRequire } from 'node:module'

const { eapi, eapiDecrypt } = createRequire(import.meta.url)('./src/renderer/utils/musicSdk/wy/utils/crypto.js')

// 隐藏输入，避免 Cookie 出现在命令行历史、文件或测试结果中。
async function readCookie() {
  if (!stdin.isTTY) throw new Error('请在交互式终端中运行。')
  stdout.write('粘贴网易云 Cookie（输入不可见），回车开始；直接回车测匿名模式：')
  stdin.setRawMode(true)
  stdin.setEncoding('utf8')
  let input = ''
  try {
    for await (const chunk of stdin) {
      for (const char of chunk) {
        if (char === '\x03') throw new Error('已取消。')
        if (char === '\r' || char === '\n') return input.trim()
        if (char === '\b' || char === '\x7f') input = input.slice(0, -1)
        else input += char
      }
    }
    throw new Error('输入已关闭。')
  } finally {
    stdin.setRawMode(false)
    stdout.write('\n')
  }
}

async function request(path, data, cookie) {
  const form = eapi(path, { ...data, header: '{}', e_r: true })
  const response = await fetch('https://interface3.music.163.com' + path.replace('/api/', '/eapi/'), {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: {
      Cookie: cookie,
      'User-Agent': 'NeteaseMusic/9.4.70.260310173524(9004070);Dalvik/2.1.0 (Linux; U; Android 15; Mi 1000 Pro Build/SKQ1.211006.001)',
    },
    body: new URLSearchParams(form),
  }).catch(err => {
    throw new Error(err.name === 'TimeoutError' ? '请求超时' : '网络请求失败')
  })
  if (!response.ok) throw new Error('HTTP ' + response.status)
  const raw = Buffer.from(await response.arrayBuffer())
  const text = raw.toString('utf8').trim()
  let body
  try {
    body = JSON.parse(text.startsWith('{') ? text : eapiDecrypt(raw.toString('hex')))
  } catch {
    throw new Error('无法解析网易云响应')
  }
  if (body.code !== 200) throw new Error('接口状态码 ' + Number(body.code))
  return body
}

async function main() {
  const input = await readCookie()
  const parts = input.replace(/^Cookie:\s*/i, '').split(';').map(s => s.trim())
    .filter(s => s && !/^(os|appver)=/.test(s))
  const cookie = [...parts, 'os=android', 'appver=9.9.9'].join('; ')
  if (input) {
    if (!parts.some(s => /^MUSIC_U=.+/.test(s))) throw new Error('请粘贴包含 MUSIC_U= 的完整 Cookie。')
    const { account } = await request('/api/nuser/account/get', {}, cookie)
    if (!account?.id) throw new Error('未确认登录，请检查 Cookie 是否有效。已停止测试。')
  }

  console.log(input ? '已确认登录' : '匿名模式', '| 私人 FM · SCENE_RCMD / RAP')
  console.log('轮次\tlimit\t返回\t去重\t耗时(ms)')
  for (let round = 1; round <= 3; round++) {
    for (const limit of [3, 10, 30]) {
      const start = performance.now()
      const { data } = await request('/api/v1/radio/get', {
        mode: 'SCENE_RCMD',
        entranceType: 'main_bottom_tab',
        limit: String(limit),
        openAidj: 'false',
        subMode: 'RAP',
      }, cookie)
      const ms = Math.round(performance.now() - start)
      if (!Array.isArray(data)) throw new Error('接口未返回歌曲列表。')
      const unique = new Set(data.map(song => song.id)).size
      console.log([round, limit, data.length, unique, ms].join('\t'))
    }
  }
}

main().catch(err => {
  console.error(err.message)
  process.exitCode = 1
})
