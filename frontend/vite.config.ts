import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'fs';
import { resolve } from 'path';

function readVersion(): string {
  try {
    return readFileSync(resolve(__dirname, '..', 'VERSION'), 'utf-8').trim();
  } catch {
    return 'unknown';
  }
}

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(readVersion()),
  },
  server: {
    port: 5173,
    host: '0.0.0.0'
  }
});
