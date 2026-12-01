import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // jsdom provides localStorage, document and window for storage, store and player tests.
    environment: 'jsdom',
    // Tests must never inherit build-time configuration from the shell. Tests that need a value stub it themselves.
    env: { VITE_SEARCH_PROXY_URL: '', VITE_ERROR_REPORT_URL: '' },
  },
})
