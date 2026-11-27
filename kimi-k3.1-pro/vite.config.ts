import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [react(), ...(process.env.COSMOS_SINGLE_FILE === '1' ? [viteSingleFile()] : [])],
  server: { port: 5173 },
  build: { chunkSizeWarningLimit: 1600 },
});
