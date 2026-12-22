import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      // `@/foo` means `src/foo`. Keep in sync with `paths` in tsconfig.json and tsconfig.app.json.
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // Vitest empties CSS files. design-tokens.test.ts reads index.css as text to check its colors.
    css: { include: [/index\.css/] },
  },
  server: {
    // Must match APP_ORIGIN in apps/api/.env: the API only accepts state-changing requests
    // from this origin. strictPort fails loudly instead of silently moving to another port.
    port: 5173,
    strictPort: true,
    proxy: {
      // The browser talks only to this origin, so the session cookie is first-party and no CORS
      // is needed. The Origin header is forwarded unchanged. Port 3000 is the API's default PORT.
      '/api': 'http://localhost:3000',
    },
  },
})
