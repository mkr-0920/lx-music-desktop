export interface MusicMeta {
  title: string
  artist: string | null
  album: string | null
  APIC: string | null
  lyrics: string | null
}
export type MusicMetaResult = 'saved' | 'skipped' | 'cover-failed' | 'legacy-id3'
export function setMeta(filePath: string, meta: MusicMeta, proxy?: { host: string, port: number }): Promise<MusicMetaResult>
