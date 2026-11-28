import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 5173 belongs to SerialSense's dev server, so Initially pins 5174.
export default defineConfig({
  plugins: [react()],
  server: { port: 5174, strictPort: true },
});
