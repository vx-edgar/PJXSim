import { defineConfig, devices } from '@playwright/test';

// Headless browsers here have no GPU: WebGL runs on SwiftShader (CPU), so timings are not real-machine numbers.
const gl = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-features=LocalNetworkAccessChecks']; // the last: e2e/drive.spec.ts plays Firebase on localhost for a page of the public site
// Every inspector section starts open, so a test can reach any field; e2e/sections.spec.ts checks the accordion a person gets.
// Lengths are typed in metres in the tests; the app itself starts in mm (e2e/number-fields.spec.ts).
// On a touch screen the tests use Classic; the app itself starts in Modern there (e2e/pad-modern.spec.ts).
const kinds = ['projector', 'surface', 'group', 'component', 'effector', 'seat', 'camera', 'measurement', 'multi'];
const stored = (defaults = {}, more: { name: string; value: string }[] = []) => ({ cookies: [], origins: [{ origin: 'http://localhost:4173', localStorage: [{ name: 'pjx:defaults', value: JSON.stringify({ units: 'm', unitsRev: 1, padStyle: 'classic', ...defaults, sections: Object.fromEntries(kinds.map((k) => [k, { shut: [] }])) }) }, ...more] }] });
const slow = process.env.CI ? 3 : 1; // GitHub's machines draw three to four times slower
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000 * slow, expect: { timeout: 5_000 * slow },
  use: { baseURL: 'http://localhost:4173/', viewport: { width: 1440, height: 900 }, storageState: stored() },
  webServer: { command: 'npm run build && npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173/', reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions: { args: gl } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
    // the WebGPU renderer (Settings → Graphics) on its WebGL 2 backend: headless WebGPU here can't draw to the screen
    // (e2e/webgpu.spec.ts checks the real WebGPU backend off screen)
    { name: 'webgpu', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions: { args: [...gl, '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] },
      storageState: stored({ renderer: 'webgpu' }, [{ name: 'pjx:forceWebGL', value: '1' }]) } },
  ],
});
