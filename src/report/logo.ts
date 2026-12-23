// The project logo as an <img> for a report page. It is used as it is, transparency included;
// on a dark page a black see-through logo sits on a white rounded plate, and a logo on solid white gets rounded corners (Edgar's choice).
import { esc } from './report';
import { onDarkPage } from './plate';
import type { Project } from '../model/types';

export async function logoHtml(p: Project, show: boolean, darkPage: boolean): Promise<string> {
  const a = show && p.logoAssetId ? p.assets[p.logoAssetId] : undefined;
  if (!a) return '';
  const src = `data:${a.format};base64,${a.data}`, img = new Image();
  img.src = src;
  try { await img.decode(); } catch { return ''; } // not a picture this browser can read
  const nw = img.naturalWidth || 256, nh = img.naturalHeight || 256, k = 256 / Math.max(nw, nh);
  const w = Math.max(1, Math.round(nw * k)), h = Math.max(1, Math.round(nh * k));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  const look = darkPage ? onDarkPage(ctx.getImageData(0, 0, w, h).data, w, h) : '';
  return `<img class="logo ${look}" src="${esc(src)}" alt="Logo">`;
}
