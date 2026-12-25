// The editor's cursor with their name, for whoever looks on (a live link's page, or a colleague in the app: src/drive/follow.ts).
import * as THREE from 'three';
import type { Viewport } from '../scene/viewport';
import type { Vec3 } from '../model/types';

export function createHand(vp: Viewport) {
  const hand = document.createElement('div'), aim = new THREE.Vector3(), now = new THREE.Vector3(), v = new THREE.Vector3();
  let moving = 0;
  hand.className = 'v-cursor'; hand.hidden = true; hand.innerHTML = '<svg width="20" height="22" viewBox="0 0 20 22"><path d="M2 2l15 8-7 1.500L6.500 18z" fill="#ffb020" stroke="#111" stroke-width="1.500" stroke-linejoin="round"/></svg><b></b>';
  document.body.append(hand);
  const place = () => { // follows the spot while the person who looks turns the view
    moving = hand.hidden ? 0 : requestAnimationFrame(place);
    now.lerp(aim, 0.25); v.copy(now).project(vp.camera);
    const b = vp.pad.getBoundingClientRect(), out = v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1;
    hand.style.visibility = out ? 'hidden' : ''; hand.style.transform = `translate(${b.left + (v.x + 1) / 2 * b.width}px, ${b.top + (1 - v.y) / 2 * b.height}px)`;
  };
  return {
    show(at: Vec3 | null | undefined, by = 'Editor') { // nothing: hidden
      if (at) { hand.querySelector('b')!.textContent = by; aim.fromArray(at); if (hand.hidden) now.copy(aim); }
      hand.hidden = !at; if (at && !moving) place();
    },
  };
}
