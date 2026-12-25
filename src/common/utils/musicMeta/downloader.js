const http = require('node:http')
const https = require('node:https')
const { httpOverHttp, httpsOverHttp } = require('tunnel')

const maxArtworkSize = 10 * 1024 * 1024

const download = (url, proxy, redirects = 3) => new Promise((resolve, reject) => {
  const isHttps = url.protocol === 'https:'
  if (!isHttps && url.protocol !== 'http:') throw new Error('Artwork URL must use HTTP or HTTPS')
  const transport = isHttps ? https : http
  const agent = proxy ? (isHttps ? httpsOverHttp : httpOverHttp)({ proxy }) : undefined
  const request = transport.get(url, {
    agent,
    signal: AbortSignal.timeout(15000),
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/69.0.3497.100 Safari/537.36',
    },
  }, response => {
    response.once('error', reject)
    const status = response.statusCode
    if (status >= 300 && status < 400 && response.headers.location && redirects) {
      response.resume()
      try {
        resolve(download(new URL(response.headers.location, url), proxy, redirects - 1))
      } catch (error) {
        reject(error)
      }
      return
    }
    if (status !== 200) {
      response.resume()
      reject(new Error(`Artwork request failed (HTTP ${status})`))
      return
    }

    const chunks = []
    let size = 0
    response.on('data', chunk => {
      size += chunk.length
      if (size > maxArtworkSize) {
        response.destroy(new Error('Artwork exceeds 10 MiB'))
        return
      }
      chunks.push(chunk)
    })
    response.once('end', () => {
      if (!response.complete) reject(new Error('Incomplete artwork response'))
      else resolve(Buffer.concat(chunks, size))
    })
  })
  request.once('error', reject)
})

module.exports = download
