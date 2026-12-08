import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Build menjadi 1 file index.html mandiri -> bisa dibuka offline langsung dari file manager / flashdisk.
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
});
