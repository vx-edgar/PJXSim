// Coverage, blend, shadow, brightness and pixel size for the selected surfaces (or all of them).
import { useEffect, useState } from 'preact/hooks';
import * as THREE from 'three';
import { app, fmt } from './app';
import { sampleSurface, surfaceStats, type Sample, type SurfaceStats } from '../analysis/stats';
import { nitsFromLux } from '../model/photometry';
import { sub, length, scale } from '../core/vec';
import type { Vec3 } from '../model/types';

function samplesFor(ids: string[]): Sample[] {
  const out: Sample[] = [];
  for (const id of ids) {
    const root = app.vp.sync.objectFor(id);
    root?.updateMatrixWorld(true);
    root?.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible) out.push(...sampleSurface(m.geometry, m.matrixWorld, 0.1)); });
  }
  return out;
}

export function computeStats(ids?: string[]): { stats: SurfaceStats; scope: string } | null {
  const p = app.store.project.value;
  const sel = new Set(app.store.selection.value);
  const surfaces = p.surfaces.filter((s) => s.visible);
  const chosen = ids ?? (surfaces.some((s) => sel.has(s.id)) ? surfaces.filter((s) => sel.has(s.id)) : surfaces).map((s) => s.id);
  if (!chosen.length) return null;
  const occluded = (lens: Vec3, point: Vec3) => {
    const d = sub(point, lens), dist = length(d);
    const hit = app.vp.probe(lens, scale(d, 1 / dist));
    return !!hit && hit.distance < dist - 0.02;
  };
  const stats = surfaceStats(samplesFor(chosen), app.actions.activeProjectors(), occluded, p.settings.efficiency);
  const scope = chosen.length === surfaces.length ? 'All visible surfaces' : chosen.length === 1 ? p.surfaces.find((s) => s.id === chosen[0])!.name : `${chosen.length} surfaces`;
  return { stats, scope };
}

export function StatsPanel() {
  const { store } = app;
  const p = store.project.value, sel = store.selection.value;
  const [res, setRes] = useState<ReturnType<typeof computeStats>>(null);
  useEffect(() => {
    const t = setTimeout(() => setRes(computeStats()), 300); // let drags settle first
    return () => clearTimeout(t);
  }, [p, sel]);
  const nits = p.settings.brightnessUnit === 'nits';
  const b = (v: number) => (nits ? nitsFromLux(v) : v).toFixed(0);
  if (!res) return <section class="panel stats" aria-label="Surface stats"><h3>Surface stats</h3><p class="empty">Add a surface to see how much of it is lit.</p></section>;
  const { stats: s, scope } = res;
  return (
    <section class="panel stats" aria-label="Surface stats">
      <h3>Surface stats <span class="muted small">{scope}</span></h3>
      <div class="meters">
        <Meter label="Lit" pct={s.coveredPct} />
        <Meter label="Blend" pct={s.blendPct} />
        <Meter label="In shadow" pct={s.shadowPct} tone="bad" />
      </div>
      <table class="mma">
        <thead><tr><th /><th>min</th><th>avg</th><th>max</th></tr></thead>
        <tbody>
          <tr><th>{nits ? 'Nits' : 'Lux'} <span class="est">estimate</span></th><td>{b(s.lux.min)}</td><td>{b(s.lux.avg)}</td><td>{b(s.lux.max)}</td></tr>
          <tr><th>Pixel mm</th><td>{fmt(s.pixelMm.min, 1)}</td><td>{fmt(s.pixelMm.avg, 1)}</td><td>{fmt(s.pixelMm.max, 1)}</td></tr>
        </tbody>
      </table>
    </section>
  );
}

const Meter = ({ label, pct, tone }: { label: string; pct: number; tone?: 'bad' }) => (
  <div class={`meter ${tone ?? ''}`}>
    <span class="meter-label">{label}</span><span class="meter-value">{pct.toFixed(0)}%</span>
    <span class="meter-track"><span style={{ width: `${Math.min(100, pct)}%` }} /></span>
  </div>
);
