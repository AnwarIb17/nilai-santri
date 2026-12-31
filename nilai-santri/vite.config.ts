import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Host preview tambahan diambil dari environment proses, bukan ditulis permanen di repo.
const allowedHosts = (process.env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS ?? '')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);

// Base path untuk GitHub Pages (mis. "/nilai-santri/"). Kosong berarti "/" (Freebuff Sites).
const base = (process.env.VITE_BASE_PATH ?? '/').trim() || '/';

export default defineConfig({
  base,
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3004,
    allowedHosts,
  },
  preview: {
    host: '0.0.0.0',
    port: 3004,
    allowedHosts,
  },
});
