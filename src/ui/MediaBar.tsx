// Play / Pause for each video in the scene, top centre of the view; with more than one video, Play all / Pause all under them.
import { app } from './app-parts';
import { IconPause, IconPlay } from './icons';
import { isPlaying, togglePlay, videoKey, videoMissing } from '../core/video';
import type { VideoRef } from '../model/types';

export function MediaBar() {
  const p = app.store.project.value, seen = new Map<string, VideoRef>();
  for (const v of [...p.surfaces.map((s) => s.video), ...p.projectors.map((x) => x.pattern === 'video' ? x.patternOptions?.video : null)])
    if (v && !videoMissing(v)) seen.set(videoKey(v), v);
  if (!seen.size) return null;
  const all = [...seen.values()], anyOn = all.some(isPlaying);
  const setAll = () => all.forEach((v) => { if (isPlaying(v) === anyOn) togglePlay(v); });
  return <div class="media"><div class="mediabar">{all.map((v) => {
    const on = isPlaying(v);
    return <button key={videoKey(v)} class="btn ghost" aria-label={on ? 'Pause' : 'Play'} onClick={() => togglePlay(v)}>
      {on ? <IconPause /> : <IconPlay />}<span>{v.ndi ? `NDI: ${v.name}` : v.name}</span></button>;
  })}</div>
    {all.length > 1 && <button class="btn mediabar-all" aria-label={anyOn ? 'Pause all videos' : 'Play all videos'} onClick={setAll}>
      {anyOn ? <IconPause /> : <IconPlay />}{anyOn ? 'Pause all' : 'Play all'}</button>}</div>;
}
