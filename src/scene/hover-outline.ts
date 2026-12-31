// A white line round what a click would pick: dashed when it is locked, and with a light fill for one thing inside an open group.
// The item is first drawn white on black in a picture of its own, the size of the view; one quad over the view then draws the line round that shape.
import * as THREE from 'three';

const white = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, forceSinglePass: true, depthTest: false, depthWrite: false });
export interface MaskPart { mesh: THREE.Mesh; ranges?: { from: number; count: number }[] } // ranges: only these corners of a joined model

export function createHoverOutline(layer: number) {
  const shape = new THREE.Scene(), target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, samples: 4 }), view = new THREE.Vector4(), black = new THREE.Color(0);
  shape.background = black;
  let twins: { from: THREE.Mesh; to: THREE.Mesh; part: boolean }[] = [];
  const material = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { uShape: { value: target.texture }, uView: { value: view }, uPx: { value: 1 }, uDash: { value: false }, uFill: { value: 0 } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D uShape; uniform vec4 uView; uniform float uPx, uFill; uniform bool uDash;
      float at(vec2 d) { return texture2D(uShape, (gl_FragCoord.xy - uView.xy + d * uPx) / uView.zw).r; }
      void main() {
        float inside = at(vec2(0.0)), line = 0.0, halo = 0.0; vec2 to = vec2(0.0);
        for (int i = 0; i < 16; i++) {
          float a = float(i) * 0.3926991; vec2 d = vec2(cos(a), sin(a));
          float s = at(d * 2.5); line = max(line, s); to += d * s; halo = max(halo, at(d * 3.8));
        }
        // dashes run along x or y, whichever the edge follows more, so a line at any angle keeps its gaps
        float along = (abs(to.x) > abs(to.y) ? gl_FragCoord.y : gl_FragCoord.x) / uPx, on = uDash ? step(mod(along, 14.0), 8.0) : 1.0;
        line *= on; halo *= on * 0.45; // the dark rim keeps the white line in sight on a light background
        float a = mix(max(line, halo), uFill, inside);
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(mix(line / max(line, halo + 0.0001), 1.0, inside)), a);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = quad.visible = false; quad.renderOrder = 9; quad.layers.set(layer);
  quad.onBeforeRender = (r, _s, camera) => {
    const was = r.getRenderTarget();
    r.getCurrentViewport(view);
    target.setSize(view.z, view.w);
    for (const { from, to, part } of twins) { to.matrixWorld.copy(from.matrixWorld); to.visible = from.visible; if (!part) to.geometry = from.geometry; } // a person's figure changes with the distance
    material.uniforms.uPx.value = r.getPixelRatio();
    r.setRenderTarget(target); r.render(shape, camera); r.setRenderTarget(was);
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
    show(parts: MaskPart[], dashed: boolean, fill: boolean) {
      shape.clear();
      twins = parts.map(({ mesh, ranges }) => {
        const to = new THREE.Mesh(ranges ? pieceOf(mesh.geometry, ranges) : mesh.geometry, ranges ? [white] : white);
        to.matrixAutoUpdate = to.matrixWorldAutoUpdate = to.frustumCulled = false; to.layers.set(layer);
        shape.add(to);
        return { from: mesh, to, part: !!ranges };
      });
      material.uniforms.uDash.value = dashed; material.uniforms.uFill.value = fill ? 0.22 : 0;
      quad.visible = twins.length > 0;
    },
  };
}
