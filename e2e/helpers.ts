import { expect, type Page } from '@playwright/test';

export async function freshPreset(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'New from a preset…' }).click();
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.locator('.outliner')).toContainText('Screen wall');
}
// Items of one kind on the current design option (what the scene list shows).
export const count = (page: Page, group: 'Surfaces' | 'Projectors' | 'Seats' | 'Measurements') => page.evaluate((g) => {
  const p = (window as any).__pjx.app.store.project.value;
  const on = (x: any) => !x.layerId || x.layerId === p.activeLayerId;
  return ({ Surfaces: p.surfaces, Projectors: p.projectors, Seats: p.seats, Measurements: p.measurements } as any)[g].filter(on).length as number;
}, group);
export async function viewportCentre(page: Page) {
  const b = (await page.locator('.viewport canvas').boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
// A button of the tool strip under the title bar.
export const toolBtn = (page: Page, name: string) => page.getByRole('navigation', { name: 'Tools' }).getByRole('button', { name, exact: true });
