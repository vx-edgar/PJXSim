// A line round the shape of items, whatever they are: in the accent colour round what is selected, in the opposite colour round what a click would pick (dashed when it is locked).
// The items are first drawn on black in a picture of their own, the size of the view; one quad over the view then draws the line round that shape.
import * as THREE from 'three';

// What is selected takes the accent colour (Settings), what is under the mouse the colour across from it on the colour wheel. Materials hold these very objects, so a new accent shows at the next draw.
export const PICKED = new THREE.Color(), POINTED = new THREE.Color();
const light = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, WHITE = new THREE.Color(1, 1, 1);
const lift = (c: THREE.Color, to: number) => { const l = light(c); if (l < to) c.lerp(WHITE, (to - l) / (1 - l)); }; // too dark to see on the stage: lighter, in the same hue
export function useAccent(accent: string) {
  const { h, s, l } = PICKED.set(accent).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  if (s * (1 - Math.abs(2 * l - 1)) < 0.1) POINTED.set(0x00ffff); // a grey has no opposite: aqua
  else POINTED.setHSL((h + 0.5) % 1, s, Math.min(l, 0.75), THREE.SRGBColorSpace);
  lift(PICKED, 0.12); lift(POINTED, 0.3);
}
const flat = { depthTest: false, depthWrite: false }, solid = { ...flat, side: THREE.DoubleSide, forceSinglePass: true };
// red: the shape; green: the shape is filled too
const shaped = new THREE.MeshBasicMaterial({ ...solid, color: 0xff0000 }), filled = new THREE.MeshBasicMaterial({ ...solid, color: 0xffff00 }), wire = new THREE.LineBasicMaterial({ ...flat, color: 0xff0000 });
// ranges: only these corners of a joined model. fill: the shape gets a light tint of the line's colour.
export interface MaskPart { mesh: THREE.Mesh | THREE.Line; fill?: boolean; ranges?: { from: number; count: number }[] }
// eyes: the seat or person this view looks from. The camera is inside its shape, which would tint the whole view.
const inSight = (o: THREE.Object3D | null, eyes?: string): boolean => !o || (o.visible && !(eyes && o.userData.pickId === eyes) && inSight(o.parent, eyes));

export function createOutline(layer: number, colour: THREE.Color, tint: number, strength: number, order: number) {
  const shape = new THREE.Scene(), target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, samples: 4 }), view = new THREE.Vector4(), box = new THREE.Vector4(), black = new THREE.Color(0);
  shape.background = black;
  let twins: { from: THREE.Mesh | THREE.Line; to: THREE.Mesh | THREE.Line; part: boolean }[] = [];
  const material = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { uShape: { value: target.texture }, uView: { value: view }, uPx: { value: 1 }, uBox: { value: box }, uDash: { value: false }, uFill: { value: tint }, uLine: { value: strength }, uColour: { value: new THREE.Color() } },
    vertexShader: 'uniform vec4 uBox; void main() { gl_Position = vec4(mix(uBox.xy, uBox.zw, position.xy * 0.5 + 0.5), 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D uShape; uniform vec4 uView; uniform vec3 uColour; uniform float uPx, uFill, uLine; uniform bool uDash;
      float at(vec2 d) { return texture2D(uShape, (gl_FragCoord.xy - uView.xy + d * uPx) / uView.zw).r; }
      void main() {
        vec2 here = texture2D(uShape, (gl_FragCoord.xy - uView.xy) / uView.zw).rg; float inside = here.r, line = 0.0, halo = 0.0; vec2 to = vec2(0.0);
        for (int i = 0; i < 8; i++) {
          float a = float(i) * 0.7853982; vec2 d = vec2(cos(a), sin(a));
          float s = at(d * 1.5); line = max(line, s); to += d * s; halo = max(halo, at(d * 2.5));
        }
        // dashes run along x or y, whichever the edge follows more, so a line at any angle keeps its gaps
        float along = (abs(to.x) > abs(to.y) ? gl_FragCoord.y : gl_FragCoord.x) / uPx, on = uDash ? step(mod(along, 14.0), 8.0) : 1.0;
        line *= on * uLine; halo *= on * 0.2; // the faint dark rim keeps the line in sight on a light background
        float a = mix(max(line, halo), uFill * here.g, inside);
        if (a < 0.004) discard;
        gl_FragColor = vec4(uColour * mix(line / max(line, halo + 0.0001), 1.0, inside), a);
      }`,
  });
  // The quad covers only the part of the view the items are in: over the whole view the line costs more than the scene.
  const all = new THREE.Box3(), one = new THREE.Box3(), corner = new THREE.Vector4(), toView = new THREE.Matrix4();
  function around(camera: THREE.Camera) {
    all.makeEmpty();
    for (const { to } of twins) { if (!to.visible) continue; if (!to.geometry.boundingBox) to.geometry.computeBoundingBox(); all.union(one.copy(to.geometry.boundingBox!).applyMatrix4(to.matrixWorld)); }
    toView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); box.set(1, 1, -1, -1);
    if (all.isEmpty()) return;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? all.max.x : all.min.x, i & 2 ? all.max.y : all.min.y, i & 4 ? all.max.z : all.min.z, 1).applyMatrix4(toView);
      if (corner.w <= 0) { box.set(-1, -1, 1, 1); return; } // partly behind the eye
      const x = corner.x / corner.w, y = corner.y / corner.w;
      box.set(Math.min(box.x, x), Math.min(box.y, y), Math.max(box.z, x), Math.max(box.w, y));
    }
    const mx = 8 * material.uniforms.uPx.value / view.z, my = 8 * material.uniforms.uPx.value / view.w; // room for the line
    box.set(Math.max(-1, box.x - mx), Math.max(-1, box.y - my), Math.min(1, box.z + mx), Math.min(1, box.w + my));
  }
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = quad.visible = false; quad.renderOrder = order; quad.layers.set(layer);
  quad.onBeforeRender = (r, _s, camera) => {
    const was = r.getRenderTarget();
    r.getCurrentViewport(view);
    target.samples = r.getPixelRatio() > 1 ? 0 : 4; // on a sharp screen the points are small enough; four samples of each took 115 MB on an iPad
    target.setSize(view.z, view.w);
    for (const { from, to, part } of twins) { to.matrixWorld.copy(from.matrixWorld); to.visible = inSight(from, camera.userData.eyesOf); if (!part) to.geometry = from.geometry; } // the shape itself can change: a person's with the distance, a big model's while the view moves
    material.uniforms.uColour.value.copy(colour).convertLinearToSRGB(); material.uniforms.uPx.value = r.getPixelRatio(); around(camera);
    const reset = r.info.autoReset; r.info.autoReset = false; // the count of what the view draws goes on
    r.setRenderTarget(target); r.render(shape, camera); r.setRenderTarget(was); r.info.autoReset = reset;
  };
  // The same points with only some of the corners drawn; kept, since disposing it would take the shared points off the graphics card.
  const pieces = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
  function pieceOf(g: THREE.BufferGeometry, ranges: { from: number; count: number }[]) {
    let own = pieces.get(g);
    if (!own) { pieces.set(g, own = new THREE.BufferGeometry().setAttribute('position', g.getAttribute('position')).setIndex(g.index)); own.boundingSphere = g.boundingSphere; }
    own.clearGroups();
    for (const x of ranges) own.addGroup(x.from, x.count, 0);
    return own;
  }
  return {
    quad,
    show(parts: MaskPart[], dashed = false) {
      shape.clear();
      twins = parts.map(({ mesh, ranges, fill }) => {
        const look = fill ? filled : shaped, to = !(mesh as THREE.Mesh).isMesh ? new ((mesh as THREE.LineSegments).isLineSegments ? THREE.LineSegments : THREE.Line)(mesh.geometry, wire) : new THREE.Mesh(ranges ? pieceOf(mesh.geometry, ranges) : mesh.geometry, ranges ? [look] : look);
        to.matrixAutoUpdate = to.matrixWorldAutoUpdate = to.frustumCulled = false; to.layers.set(layer);
        shape.add(to);
        return { from: mesh, to, part: !!ranges };
      });
      material.uniforms.uDash.value = dashed;
      quad.visible = twins.length > 0;
    },
  };
}
