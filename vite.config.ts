import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), tailwindcss()],
  // Local testing only: with VITE_API_URL=/ in .env.local, /api goes to a siri-api on this PC,
  // so a phone on the same Wi-Fi can try the site too. The built site talks to api.ifleon.com.
  server: {
    proxy: { '/api': process.env.SIRI_API_LOCAL || 'http://127.0.0.1:7158' },
  },
})
