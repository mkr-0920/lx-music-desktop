import { parseLrcLine } from '@common/utils/lyricUtils/lrc'

const filterExtendedLyricLabel = (lrcTimeLabels: Set<number>, extendedLyric: string) => {
  const lines: string[] = []
  for (const line of extendedLyric.split(/\r\n|\n|\r/)) {
    const parsed = parseLrcLine(line)
    if (!parsed) continue
    const { timestamps, text } = parsed
    const matched = timestamps.filter(({ time }) => lrcTimeLabels.has(time))
    if (!matched.length) continue
    lines.push(matched.length === timestamps.length ? parsed.line : matched.map(({ tag }) => tag).join('') + text)
  }

  return lines.join('\n')
}

const parseLrcTimeLabel = (lrc: string) => {
  const linesSet = new Set<number>()
  for (const line of lrc.split(/\r\n|\n|\r/)) {
    const parsed = parseLrcLine(line)
    if (!parsed) continue
    for (const { time } of parsed.timestamps) linesSet.add(time)
  }

  return linesSet
}

const buildAwlyric = (lrcData: LX.Music.LyricInfo) => {
  let lrc: string[] = []
  if (lrcData.lyric) {
    lrc.push(`lrc:${Buffer.from(lrcData.lyric.trim(), 'utf-8').toString('base64')}`)
  }
  if (lrcData.tlyric) {
    lrc.push(`tlrc:${Buffer.from(lrcData.tlyric.trim(), 'utf-8').toString('base64')}`)
  }
  if (lrcData.rlyric) {
    lrc.push(`rlrc:${Buffer.from(lrcData.rlyric.trim(), 'utf-8').toString('base64')}`)
  }
  if (lrcData.lxlyric) {
    lrc.push(`awlrc:${Buffer.from(lrcData.lxlyric.trim(), 'utf-8').toString('base64')}`)
  }
  return lrc.length ? `[awlrc:${lrc.join(',')}]` : ''
}

export const buildLyrics = (lrcData: LX.Music.LyricInfo, downloadAwlrc: boolean, downloadTlrc: boolean, downloadRlrc: boolean) => {
  if (!lrcData.tlyric && !lrcData.rlyric && !lrcData.lxlyric) return lrcData.lyric

  const lrcTimeLabels = parseLrcTimeLabel(lrcData.lyric)

  let lrc = lrcData.lyric
  if (downloadTlrc && lrcData.tlyric) {
    lrc = lrc.trim() + `\n\n${filterExtendedLyricLabel(lrcTimeLabels, lrcData.tlyric)}\n`
  }
  if (downloadRlrc && lrcData.rlyric) {
    lrc = lrc.trim() + `\n\n${filterExtendedLyricLabel(lrcTimeLabels, lrcData.rlyric)}\n`
  }
  if (downloadAwlrc) {
    const awlrc = buildAwlyric(lrcData)
    if (awlrc) lrc = lrc.trim() + `\n\n${awlrc}\n`
  }
  return lrc
}
