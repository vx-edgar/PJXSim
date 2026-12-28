import { expect, type Page } from '@playwright/test';

export async function freshPreset(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'From a preset' }).click();
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.locator('.outliner')).toContainText('Screen wall');
}
// Items of one kind on the current design option (what the scene list shows).
export const count = (page: Page, group: 'Surfaces' | 'Projectors' | 'Seats' | 'Measurements') => page.evaluate((g) => {
  const p = (window as any).__pjx.app.store.project.value;
  return ({ Surfaces: p.surfaces, Projectors: p.projectors, Seats: p.seats, Measurements: p.measurements } as any)[g].length as number;
}, group);
export async function viewportCentre(page: Page) {
  const b = (await page.locator('.viewport canvas').boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
// A button of the tool strip under the title bar.
export const toolBtn = (page: Page, name: string) => page.getByRole('navigation', { name: 'Tools' }).getByRole('button', { name, exact: true });
// Save as and Save a copy are in the list that opens when the mouse rests on Save.
export async function saveMenu(page: Page, name: string) {
  await page.mouse.move(700, 500); await toolBtn(page, 'Save').hover(); // after a click on Save it opens only once the mouse has left
  await page.getByRole('menuitem', { name }).click();
}
// Open Settings on one of its tabs.
export async function openSettings(page: Page, tab: string) {
  await toolBtn(page, 'Settings').click();
  await page.getByRole('tab', { name: tab, exact: true }).click();
}
// Choose a test pattern from the floating panel (opens it from the inspector when it is shut).
export async function pickPattern(page: Page, name: string) {
  const panel = page.getByRole('dialog', { name: 'Image', exact: true });
  if (!await panel.count()) await page.locator('.inspector').getByRole('button', { name: 'Image', exact: true }).click();
  await panel.getByRole('radio', { name, exact: true }).click();
}
