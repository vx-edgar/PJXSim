// The project logo as an <img> for a report page, used exactly as it is, transparency included.
import { esc } from './report';
import type { Project } from '../model/types';

export function logoHtml(p: Project, show: boolean) {
  const a = show && p.logoAssetId ? p.assets[p.logoAssetId] : undefined;
  return a ? `<img class="logo" src="${esc(`data:${a.format};base64,${a.data}`)}" alt="Logo">` : '';
}
