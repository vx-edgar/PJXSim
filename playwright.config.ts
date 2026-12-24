import { defineConfig, devices } from '@playwright/test';

// Headless browsers here have no GPU: WebGL runs on SwiftShader (CPU), so timings are not real-machine numbers.
const gl = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-features=LocalNetworkAccessChecks']; // the last: e2e/drive.spec.ts plays Firebase on localhost for a page of the public site
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  use: { baseURL: 'http://localhost:4173/', viewport: { width: 1440, height: 900 } },
  webServer: { command: 'npm run build && npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173/', reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions: { args: gl } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
    // the WebGPU renderer (Settings → Graphics) on its WebGL 2 backend: headless WebGPU here can't draw to the screen
    // (e2e/webgpu.spec.ts checks the real WebGPU backend off screen)
    { name: 'webgpu', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions: { args: [...gl, '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] },
      storageState: { cookies: [], origins: [{ origin: 'http://localhost:4173', localStorage: [{ name: 'pjx:defaults', value: JSON.stringify({ renderer: 'webgpu' }) }, { name: 'pjx:forceWebGL', value: '1' }] }] } } },
  ],
});
