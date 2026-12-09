import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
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
