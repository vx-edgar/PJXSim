// Brands that are not on this device yet: their line with a Download button in the lists, and the message in a project that uses one.
import { computed, effect, untracked } from '@preact/signals';
import { app, overlay } from './app-parts';
import { IconDownload } from './icons';
import { toast } from '../actions';
import { brandOf, onDevice } from '../library/meshes';
import { downloadBrand, downloading, megabytes, missingFor } from '../library/brands';
import { allModels } from '../library/library';
import { everyStage } from '../model/options';
import type { ProjectorModel } from '../library/types';

export interface MissingBrand { file: string; name: string; count: number }
// The brands of these models that still have to be downloaded, with how many of the models each has.
export function missingBrands(models: ProjectorModel[]): MissingBrand[] {
  const out = new Map<string, MissingBrand>();
  for (const m of models) { const file = missingFor(m); if (!file) continue; const b = out.get(file) ?? { file, name: m.brand, count: 0 }; b.count++; out.set(file, b); }
  return [...out.values()];
}
const nameOf = (file: string) => allModels().find((m) => missingFor(m) === file)?.brand ?? file;

export const BrandLine = ({ b, found }: { b: MissingBrand; found?: boolean }) => { const busy = downloading.value.has(b.file); return (
  <button class="brand-get" data-help="library.brand" aria-label={`Download ${b.name}`} disabled={busy} onClick={() => void downloadBrand(b.file, b.name)}>
    <b>{b.name}</b> <span class="muted small">{b.count} {found ? (b.count === 1 ? 'match' : 'matches') : (b.count === 1 ? 'model' : 'models')}</span>
    <span class="get small"><IconDownload size={14} />{busy ? 'Downloading…' : megabytes(b.file)}</span></button>); };

// In the inspector of a projector that is a box for now.
export function BoxNote({ mesh }: { mesh?: string }) {
  const f = brandOf(mesh);
  if (!f || onDevice.value.has(f)) return null;
  const name = nameOf(f), busy = downloading.value.has(f);
  return <div class="box-note"><p class="muted small">Shown as a box of its true size: {name} is not downloaded.</p>
    <button class="btn small" data-help="library.brand" disabled={busy} onClick={() => void downloadBrand(f, name)}><IconDownload size={12} />{busy ? 'Downloading…' : `Download ${name}, ${megabytes(f)}`}</button></div>;
}

// Says once per project, when it is on screen, which of its brands are boxes for now.
export function watchBrands() {
  const missing = computed(() => {
    const files = new Set(everyStage(app.store.project.value).flatMap((s) => (s.projectors ?? []).map((p) => brandOf(p.hardware?.body.mesh))));
    return [...files].filter((f) => f !== undefined && !onDevice.value.has(f)).sort().join();
  });
  const project = computed(() => app.store.project.value.id), told = new Set<string>();
  let close = () => {};
  effect(() => {
    untracked(close); // downloaded, or another project
    if (!missing.value || overlay.value === 'start') return;
    const files = missing.value.split(','), key = `${project.value} ${missing.value}`;
    if (told.has(key)) return;
    told.add(key);
    const names = files.map(nameOf), list = names.join(' and ');
    close = untracked(() => toast(`${list} ${names.length > 1 ? 'are' : 'is'} not downloaded: ${names.length > 1 ? 'their' : 'its'} projectors are boxes of their true size`, 12_000, { label: 'Download', run: () => files.forEach((f, i) => void downloadBrand(f, names[i])) }));
  });
}
