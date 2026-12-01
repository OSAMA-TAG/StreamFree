import { describe, expect, it } from 'vitest'
import { parseMediaUrl } from './parseMediaUrl'
import { parseDirectMediaUrl } from './parseDirectMediaUrl'

describe('parseMediaUrl', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube', 'video', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ?t=12', 'youtube', 'video', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ', 'youtube', 'short', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/live/dQw4w9WgXcQ', 'youtube', 'live', 'dQw4w9WgXcQ'],
    ['https://www.twitch.tv/shroud', 'twitch', 'live', 'shroud'],
    ['https://www.twitch.tv/videos/123456789', 'twitch', 'video', '123456789'],
    ['https://clips.twitch.tv/AmazingClipSlug', 'twitch', 'clip', 'AmazingClipSlug'],
    ['https://www.twitch.tv/shroud/clip/AmazingClipSlug', 'twitch', 'clip', 'AmazingClipSlug'],
    ['https://vimeo.com/123456789', 'vimeo', 'video', '123456789'],
    ['https://player.vimeo.com/video/123456789', 'vimeo', 'video', '123456789'],
    ['https://www.dailymotion.com/video/x8abcde', 'dailymotion', 'video', 'x8abcde'],
    ['https://dai.ly/x8abcde', 'dailymotion', 'video', 'x8abcde'],
  ])('recognizes %s', (input, provider, kind, mediaId) => {
    const result = parseMediaUrl(input)
    expect(result).not.toBeNull()
    expect(result).toMatchObject({ provider, kind, mediaId })
  })

  describe('parseDirectMediaUrl', () => {
    it('recognizes direct HTTPS MP4 and MP3 files and preserves query parameters', () => {
      expect(parseDirectMediaUrl('https://cdn.example/video-file.mp4?token=abc')).toMatchObject({
        extension: 'mp4',
        kind: 'video',
        fileName: 'video-file',
        url: 'https://cdn.example/video-file.mp4?token=abc',
      })
      expect(parseDirectMediaUrl('https://cdn.example/audio.mp3')).toMatchObject({
        extension: 'mp3',
        kind: 'audio',
      })
    })

    it.each([
      'http://cdn.example/video.mp4',
      'https://cdn.example/stream.m3u8',
      'https://cdn.example/watch?v=video.mp4',
      'https://www.youtube.com/archive.mp4',
      'https://cdn.googlevideo.com/video.mp4',
      'https://user:pass@cdn.example/video.mp4',
      'https://cdn.example:8443/video.mp4',
    ])('rejects links that are not direct HTTPS MP4/MP3 files: %s', (input) => {
      expect(parseDirectMediaUrl(input)).toBeNull()
    })
  })

  it.each([
    '',
    'not a url',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'https://example.com/watch?v=dQw4w9WgXcQ',
    'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ',
    'https://youtube.com/watch?v=too-short',
    'https://user:pass@youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtube.com:8080/watch?v=dQw4w9WgXcQ',
    'https://vimeo.com/not-a-number',
  ])('rejects unsupported or malformed URL: %s', (input) => {
    expect(parseMediaUrl(input)).toBeNull()
  })
})
