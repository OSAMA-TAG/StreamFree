import { create } from 'zustand'

/**
 * In-memory notifications. Nothing here is persisted, so toasts never reveal anything after a reload.
 */

export type ToastTone = 'success' | 'error' | 'info'

export interface Toast {
  id: number
  message: string
  tone: ToastTone
}

export const MAX_VISIBLE_TOASTS = 3
/** Errors stay a little longer so they can be read. */
export const TOAST_DURATION_MS: Record<ToastTone, number> = { success: 3500, info: 3500, error: 6000 }

let nextId = 1

interface ToastState {
  toasts: Toast[]
  notify: (message: string, tone?: ToastTone) => number
  dismiss: (id: number) => void
}

export const useToastStore = create<ToastState>()((set, get) => ({
  toasts: [],
  notify: (message, tone = 'info') => {
    const id = nextId++
    set({ toasts: [...get().toasts, { id, message, tone }].slice(-MAX_VISIBLE_TOASTS) })
    window.setTimeout(() => get().dismiss(id), TOAST_DURATION_MS[tone])
    return id
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((toast) => toast.id !== id) }),
}))

/** Convenience for code outside React components. */
export function notify(message: string, tone: ToastTone = 'info'): number {
  return useToastStore.getState().notify(message, tone)
}
