import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// base './' so dist/ opens from any folder on a simple static server.
export default defineConfig({
  base: './',
  plugins: [preact()],
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
} as any);
