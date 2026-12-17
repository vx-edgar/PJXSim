// Play / Pause for each video in the scene, floating at the top centre of the view.
import { app } from './app-parts';
import { IconPause, IconPlay } from './icons';
import { isPlaying, togglePlay, videoMissing } from '../core/video';
import type { VideoRef } from '../model/types';

export function MediaBar() {
  const p = app.store.project.value, seen = new Map<string, VideoRef>();
  for (const v of [...p.surfaces.map((s) => s.video), ...p.projectors.map((x) => x.pattern === 'video' ? x.patternOptions?.video : null)])
    if (v && !videoMissing(v)) seen.set(v.path ?? v.name, v);
  if (!seen.size) return null;
  return <div class="mediabar">{[...seen.values()].map((v) => {
    const on = isPlaying(v);
    return <button key={v.path ?? v.name} class="btn ghost" aria-label={on ? 'Pause' : 'Play'} onClick={() => togglePlay(v)}>
      {on ? <IconPause /> : <IconPlay />}<span>{v.name}</span></button>;
  })}</div>;
}
