import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchDirectFile } from './DirectMediaDownload'
import type { DirectMediaFile } from '../lib/parseDirectMediaUrl'

const mp4: DirectMediaFile = {
  url: 'https://cdn.example/video.mp4',
  extension: 'mp4',
  kind: 'video',
  fileName: 'video',
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchDirectFile', () => {
  it('fetches without credentials or a referrer and returns the original media type', async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('video data'))
        controller.close()
      },
    })
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => '10' },
      body,
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await fetchDirectFile(mp4, new AbortController().signal)

    expect(result.size).toBe('video data'.length)
    expect(result.type).toBe('video/mp4')
    expect(fetchMock).toHaveBeenCalledWith(mp4.url, expect.objectContaining({
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    }))
  })

  it('rejects a file that exceeds the download size limit before reading it', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => String(251 * 1024 * 1024) },
      body: new ReadableStream<Uint8Array>(),
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchDirectFile(mp4, new AbortController().signal))
      .rejects.toThrow('Files larger than 250 MB cannot be downloaded here.')
  })

  it('rejects HTML pages instead of saving them with a media extension', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'text/html' },
      body: new ReadableStream<Uint8Array>(),
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchDirectFile(mp4, new AbortController().signal))
      .rejects.toThrow('This link did not return a downloadable MP4 or MP3 file.')
  })
})
