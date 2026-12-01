import { describe, expect, it } from 'vitest'
import { parseMediaUrl } from './parseMediaUrl'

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
