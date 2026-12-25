import { WIN_MAIN_RENDERER_EVENT_NAME } from '@common/ipcNames'
import { rendererInvoke } from '@common/rendererIpc'

export const clipboardWriteText = (text: string) => {
  void rendererInvoke(WIN_MAIN_RENDERER_EVENT_NAME.clipboard_write_text, text).catch(error => {
    console.error('Failed to write clipboard text', error)
  })
}

export const pasteClipboardText = async(input: HTMLInputElement, text = input.value): Promise<string | null> => {
  const { value, selectionStart, selectionEnd } = input
  if (selectionStart == null || selectionEnd == null) return null

  const clipboardText = await rendererInvoke<string>(WIN_MAIN_RENDERER_EVENT_NAME.clipboard_read_text)
  // Do not overwrite edits made while the clipboard read was pending.
  if (!input.isConnected || input.value !== value || input.selectionStart !== selectionStart || input.selectionEnd !== selectionEnd) return null

  const pasted = clipboardText.trim().replace(/\s+/g, ' ')
  return text.substring(0, selectionStart) + pasted + text.substring(selectionEnd)
}
