import { describe, it, expect } from 'vitest'
import { formatTime, progressPercent } from './formatTime'

describe('formatTime', () => {
  it.each([
    [0, '0:00'],
    [5, '0:05'],
    [65, '1:05'],
    [3599, '59:59'],
    [3600, '1:00:00'],
    [3725, '1:02:05'],
    [-4, '0:00'],
    [Number.NaN, '0:00'],
    [Number.POSITIVE_INFINITY, '0:00'],
  ])('formats %s as %s', (input, expected) => {
    expect(formatTime(input)).toBe(expected)
  })
})

describe('progressPercent', () => {
  it('returns the watched share, rounded', () => {
    expect(progressPercent(50, 200)).toBe(25)
    expect(progressPercent(1, 3)).toBe(33)
  })

  it('clamps to 0–100 and handles unknown durations', () => {
    expect(progressPercent(500, 200)).toBe(100)
    expect(progressPercent(-5, 200)).toBe(0)
    expect(progressPercent(30, 0)).toBe(0)
  })
})
