import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  logLevel: 'error',
  plugins: [react()],
  // Which commit this build came from (Netlify sets COMMIT_REF), shown in Settings.
  define: { __GUIA_BUILD__: JSON.stringify((process.env.COMMIT_REF || 'local').slice(0, 7)) },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
