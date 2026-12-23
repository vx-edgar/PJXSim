// The project logo as an <img> for a report page. One logo serves white and dark pages:
// a see-through logo that would vanish on the page colour gets a plate of the opposite colour behind it.
import { esc } from './report';
import { needsPlate } from './plate';
import type { Project } from '../model/types';

export async function logoHtml(p: Project, show: boolean, darkPage: boolean): Promise<string> {
  const a = show && p.logoAssetId ? p.assets[p.logoAssetId] : undefined;
  if (!a) return '';
  const src = `data:${a.format};base64,${a.data}`, img = new Image();
  img.src = src;
  try { await img.decode(); } catch { return ''; } // not a picture this browser can read
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, 96, 96);
  return `<img class="logo${needsPlate(ctx.getImageData(0, 0, 96, 96).data, darkPage) ? ' plate' : ''}" src="${esc(src)}" alt="Logo">`;
}
