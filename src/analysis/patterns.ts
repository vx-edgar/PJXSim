// Test patterns, drawn with Canvas 2D in each projector's own pixels and handed to the analysis shader as layers of
// one texture array. Only projectors showing a pattern get a layer, and a layer is redrawn only when its inputs change.
import * as THREE from 'three';
import type { PatternOptions, Project, Projector } from '../model/types';
import { videoFor } from '../core/video';

export const DEFAULT_PATTERN: PatternOptions = {
  cellsX: 16, cellsY: null, line: '#ffffff', lineWidth: 2, background: null, circle: true, cross: true,
  showId: false, idText: null, showLogo: false, border: false, borderColor: '#ff3b30', borderWidth: 8, imageAssetId: null, video: null,
};
export const patternOptions = (p: Projector): PatternOptions => ({ ...DEFAULT_PATTERN, ...p.patternOptions });

// Images (uploaded patterns, the logo) decoded once per asset.
const images = new Map<string, HTMLImageElement>();
function imageFor(project: Project, id: string | null | undefined, onLoad: () => void): HTMLImageElement | null {
  const a = id ? project.assets[id] : undefined;
  if (!id || !a) return null;
  let img = images.get(id);
  if (!img) {
    img = new Image();
    img.onload = onLoad;
    img.src = `data:${a.format};base64,${a.data}`;
    images.set(id, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

const dark = (hex: string) => { const c = new THREE.Color(hex).multiplyScalar(0.28); return `#${c.getHexString()}`; };

// Draws one projector's pattern on a canvas of the projector's aspect. k = canvas pixels per projector pixel.
export function drawPattern(ctx: CanvasRenderingContext2D, w: number, h: number, p: Projector, project: Project, onImage: () => void) {
  const o = patternOptions(p), k = w / p.resX;
  const px = (n: number) => Math.max(1, n * k);
  ctx.save();
  if (p.pattern === 'surface') { ctx.clearRect(0, 0, w, h); drawOverlays(ctx, w, h, p, project, onImage, o, px); ctx.restore(); return; } // only the marks, over each surface's own content
  ctx.fillStyle = o.background ?? dark(p.color);
  ctx.fillRect(0, 0, w, h);
  const cellsY = o.cellsY ?? Math.max(1, Math.round(o.cellsX * h / w));
  if (p.pattern === 'white') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); }
  else if (p.pattern === 'bars') {
    const bars = ['#fff', '#ff0', '#0ff', '#0f0', '#f0f', '#f00', '#00f', '#000'];
    bars.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect((i * w) / 8, 0, w / 8 + 1, h * 0.88); });
    const g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#000'); g.addColorStop(1, '#fff');
    ctx.fillStyle = g; ctx.fillRect(0, h * 0.88, w, h * 0.12);
  } else if (p.pattern === 'checker') {
    ctx.fillStyle = o.line;
    for (let i = 0; i < o.cellsX; i++) for (let j = 0; j < cellsY; j++) if ((i + j) % 2 === 0) ctx.fillRect((i * w) / o.cellsX, (j * h) / cellsY, w / o.cellsX + 0.5, h / cellsY + 0.5);
  } else if (p.pattern === 'video') {
    const v = o.video && videoFor(o.video, onImage);
    if (v) ctx.drawImage(v, 0, 0, w, h);
  } else if (p.pattern === 'image') {
    const img = imageFor(project, o.imageAssetId, onImage);
    if (img) ctx.drawImage(img, 0, 0, w, h);
  } else { // grid
    ctx.strokeStyle = o.line; ctx.lineWidth = px(o.lineWidth);
    ctx.beginPath();
    for (let i = 0; i <= o.cellsX; i++) { const x = (i * w) / o.cellsX; ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let j = 0; j <= cellsY; j++) { const y = (j * h) / cellsY; ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
    ctx.lineWidth = px(o.lineWidth * 1.5);
    if (o.circle) { ctx.beginPath(); ctx.arc(w / 2, h / 2, h * 0.42, 0, Math.PI * 2); ctx.stroke(); }
    if (o.cross) { ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke(); }
  }
  drawOverlays(ctx, w, h, p, project, onImage, o, px);
  ctx.restore();
}

// Logo, ID and border: drawn over any pattern, and alone (on transparent) for Surface content.
function drawOverlays(ctx: CanvasRenderingContext2D, w: number, h: number, p: Projector, project: Project, onImage: () => void, o: ReturnType<typeof patternOptions>, px: (n: number) => number) {
  if (o.showLogo) {
    const logo = imageFor(project, project.logoAssetId, onImage);
    if (logo) { const s = Math.min(w * 0.22 / logo.naturalWidth, h * 0.22 / logo.naturalHeight); const lw = logo.naturalWidth * s, lh = logo.naturalHeight * s; ctx.drawImage(logo, (w - lw) / 2, h * 0.62, lw, lh); }
  }
  if (o.showId) {
    const text = o.idText || p.name, size = Math.round(h * 0.11);
    ctx.font = `700 ${size}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(w / 2 - tw / 2 - size * 0.4, h * 0.3 - size * 0.7, tw + size * 0.8, size * 1.4);
    ctx.fillStyle = '#ffffff'; ctx.fillText(text, w / 2, h * 0.3);
  }
  if (o.border) { const b = px(o.borderWidth); ctx.strokeStyle = o.borderColor; ctx.lineWidth = b; ctx.strokeRect(b / 2, b / 2, w - b, h - b); }
}

export function createPatternTextures(onChange: () => void) {
  let size = 1024, texture = new THREE.DataArrayTexture(new Uint8Array(4 * 4), 1, 1, 1);
  const keys: string[] = [];
  const canvas = document.createElement('canvas'), square = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!, sq = square.getContext('2d', { willReadFrequently: true })!;
  let redraw = false; // an image finished loading: draw again next time
  const imageLoaded = () => { redraw = true; onChange(); };

  return {
    get texture() { return texture; },
    // Layer index for each projector id that shows a pattern.
    update(project: Project, projectors: Projector[]): Map<string, number> {
      const showing = projectors.filter((p) => p.pattern); // for Surface content the layer holds only the overlays (transparent elsewhere)
      const layers = new Map(showing.map((p, i) => [p.id, i]));
      const want = showing.length > 12 ? 512 : 1024; // keep memory sane with many patterned projectors
      if (want !== size || texture.image.depth < Math.max(1, showing.length) || texture.image.width === 1) {
        size = want;
        texture.dispose();
        const depth = Math.max(1, showing.length);
        texture = new THREE.DataArrayTexture(new Uint8Array(size * size * 4 * depth), size, size, depth);
        texture.minFilter = THREE.LinearFilter; texture.magFilter = THREE.LinearFilter; texture.generateMipmaps = false;
        keys.length = 0;
      }
      const force = redraw; redraw = false;
      showing.forEach((p, i) => {
        const key = JSON.stringify([p.pattern, p.patternOptions, p.name, p.color, p.resX, p.resY, p.pattern === 'image' ? p.patternOptions?.imageAssetId : 0, project.logoAssetId,
          p.pattern === 'video' ? performance.now() : 0]); // shortcut: a video layer is redrawn on every frame through Canvas 2D; a VideoTexture in the shader if this gets slow with many video projectors
        if (!force && keys[i] === key) return;
        keys[i] = key;
        // draw at the projector's aspect, then stretch into the square layer (the shader samples it by image uv)
        canvas.width = size; canvas.height = Math.max(1, Math.round(size * p.resY / p.resX));
        drawPattern(ctx, canvas.width, canvas.height, p, project, imageLoaded);
        square.width = square.height = size;
        sq.save(); sq.translate(0, size); sq.scale(1, -1); // texture rows run bottom-up
        sq.drawImage(canvas, 0, 0, size, size);
        sq.restore();
        (texture.image.data as Uint8Array).set(sq.getImageData(0, 0, size, size).data, i * size * size * 4);
        texture.addLayerUpdate(i);
        texture.needsUpdate = true;
      });
      return layers;
    },
  };
}
