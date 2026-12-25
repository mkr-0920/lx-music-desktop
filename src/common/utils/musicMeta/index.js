const { extname } = require('node:path')
const imageSize = require('image-size')
const download = require('./downloader')

const lyricDescriptor = 'LX Music'
const frontCover = 'Cover (front)'

const downloadCover = async(value, proxy) => {
  const url = new URL(value)
  if (url.hostname.endsWith('.music.126.net')) url.searchParams.set('param', '500y500')
  const data = await download(url, proxy)
  const { type, width, height } = imageSize(data)
  if (type !== 'jpg' && type !== 'png' && type !== 'webp') throw new Error('Unsupported artwork format')
  return { data, format: type === 'jpg' ? 'image/jpeg' : `image/${type}`, type: frontCover, width, height }
}

const makeLyricPatch = (format, lyrics, native) => {
  if (format === '.mp3') {
    // Update only our unsynchronized entry; preserve other languages and SYLT frames.
    const previous = (native['ID3v2.4'] ?? [])
      .filter(({ id, value }) => id === 'USLT' && value.descriptor !== lyricDescriptor)
      .map(({ value }) => value)
    return { USLT: [{ language: 'zho', descriptor: lyricDescriptor, text: lyrics }, ...previous] }
  }
  const previous = (native.vorbis ?? [])
    .filter(({ id, value }) => id === 'LYRICS' && typeof value === 'string' && value !== lyrics)
    .map(({ value }) => value)
  return { LYRICS: [lyrics, ...previous] }
}

exports.setMeta = async(filePath, meta, proxy) => {
  const format = extname(filePath).toLowerCase()
  if (format !== '.mp3' && format !== '.flac') return 'skipped'

  const { parseFile, updateFile } = await import('music-metadata/node')
  const { common, native, format: audioFormat } = await parseFile(filePath)
  // 13.0.2 cannot edit these tags in place. Replacing them would discard unknown frames and ID3v1.
  if (format === '.mp3' && audioFormat.tagTypes.some(type => type === 'ID3v2.2' || type === 'ID3v2.3')) return 'legacy-id3'

  const patch = {}
  for (const key of ['title', 'artist', 'album']) {
    if (meta[key]?.trim()) patch[key] = meta[key]
  }
  if (patch.artist) {
    const artists = patch.artist.split(/[、;；]/).map(artist => artist.trim()).filter(Boolean)
    if (artists.length > 1) patch.artists = artists
  }
  if (meta.lyrics?.trim()) patch.native = makeLyricPatch(format, meta.lyrics, native)

  let coverFailed = false
  const pictures = common.picture ?? []
  if (meta.APIC && !pictures.some(picture => picture.type === frontCover)) {
    try {
      patch.picture = [await downloadCover(meta.APIC, proxy), ...pictures]
    } catch (error) {
      console.error('Could not load artwork:', error)
      coverFailed = true
    }
  }
  if (Object.keys(patch).length) await updateFile(filePath, patch, { atomic: true })
  return coverFailed ? 'cover-failed' : 'saved'
}
