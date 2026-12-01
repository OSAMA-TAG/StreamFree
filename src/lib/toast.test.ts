import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { useToastStore, MAX_VISIBLE_TOASTS, TOAST_DURATION_MS } from './toast'

describe('toast store', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useToastStore.setState({ toasts: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('adds a message with its tone', () => {
    useToastStore.getState().notify('Saved', 'success')
    expect(useToastStore.getState().toasts).toEqual([expect.objectContaining({ message: 'Saved', tone: 'success' })])
  })

  it('defaults to an informational tone', () => {
    useToastStore.getState().notify('Hello')
    expect(useToastStore.getState().toasts[0].tone).toBe('info')
  })

  it('keeps only the most recent messages on screen', () => {
    for (let i = 0; i < MAX_VISIBLE_TOASTS + 2; i++) useToastStore.getState().notify(`m${i}`)
    const messages = useToastStore.getState().toasts.map((t) => t.message)
    expect(messages).toHaveLength(MAX_VISIBLE_TOASTS)
    expect(messages[messages.length - 1]).toBe(`m${MAX_VISIBLE_TOASTS + 1}`)
  })

  it('dismisses automatically after its tone duration', () => {
    useToastStore.getState().notify('Quick', 'success')
    vi.advanceTimersByTime(TOAST_DURATION_MS.success - 1)
    expect(useToastStore.getState().toasts).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(useToastStore.getState().toasts).toHaveLength(0)
  })

  it('gives errors a longer display time than successes', () => {
    expect(TOAST_DURATION_MS.error).toBeGreaterThan(TOAST_DURATION_MS.success)
  })

  it('can be dismissed by id before the timer runs', () => {
    const id = useToastStore.getState().notify('Bye')
    useToastStore.getState().dismiss(id)
    expect(useToastStore.getState().toasts).toHaveLength(0)
  })
})
