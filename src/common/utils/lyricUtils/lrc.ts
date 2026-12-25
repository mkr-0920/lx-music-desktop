const timeFieldExp = /^(?:\[[\d:.]+\])+/
const timeExp = /\[(\d{1,3}(?::\d{1,3}){0,2}(?:\.\d{1,4})?)]/g
export const leadingLrcTime = new RegExp(`^${timeExp.source}`)

export const getLrcTimeMs = (label: string) => {
  const [whole, fraction = ''] = label.split('.')
  let seconds = 0
  for (const part of whole.split(':')) seconds = seconds * 60 + Number(part)
  return seconds * 1000 + Number(fraction.padEnd(3, '0').slice(0, 3))
}

export const parseLrcLine = (rawLine: string) => {
  const line = rawLine.trim()
  const timeField = timeFieldExp.exec(line)?.[0]
  if (!timeField) return null
  const text = line.slice(timeField.length).trim()
  if (!text) return null

  const timestamps = Array.from(timeField.matchAll(timeExp), ([tag, label]) => ({ tag, time: getLrcTimeMs(label) }))
  return timestamps.length ? { line, text, timestamps } : null
}
