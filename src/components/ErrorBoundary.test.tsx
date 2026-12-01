import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
import { ErrorBoundary } from './ErrorBoundary'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function Broken(): never {
  throw new Error('render failed')
}

describe('ErrorBoundary', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    // React logs caught render errors; silence that expected noise for this test.
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.restoreAllMocks()
  })

  it('renders children when nothing fails', () => {
    act(() => root.render(<ErrorBoundary><p>all good</p></ErrorBoundary>))
    expect(container.textContent).toContain('all good')
  })

  it('shows a recovery screen instead of a blank page when a child throws', () => {
    act(() => root.render(<ErrorBoundary><Broken /></ErrorBoundary>))
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Something went wrong')
    expect(container.textContent).toContain('Go to Discover')
  })
})
