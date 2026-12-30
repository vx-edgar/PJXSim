// The editor's side of a live link: the cursor and every change go to a free Firebase Realtime Database, where the client's page
// (src/viewer/live.ts) listens. Only the two of you can write there (its rules), and a room's name is known only to its link.
import { effect } from '@preact/signals';
import * as THREE from 'three';
import { app } from '../ui/app-parts';
import { SURFACE_LAYER } from '../analysis/shadowmaps';
import { clientOptions, leaveOut } from '../share/client-project';
import { changes, toItems, type Cursor, type Items } from '../share/live';
import { held as staged } from '../share/on-stage';
import { everyOption, inOption } from '../model/options';
import type { Project, Share, Vec3 } from '../model/types';
import { NeedSignIn, Offline, me, signedIn, token } from './auth';
import { driveConfig, liveNote, livePaused } from './config';
import { editing, teamRoom } from './drive';
import { toPieces } from './stage';
import { firebaseSignIn } from './firebase';

const STEP = 50, ALIVE = 20_000, AGAIN = 15_000; // ms: between two messages, between two signs of life, before a new try

// ---- the database ----
let held: { id: string; until: number } | null = null;
export async function pass(): Promise<string> {
  if (held && held.until > Date.now()) return held.id;
  const j = await firebaseSignIn(driveConfig.value!.liveKey, await token());
  held = { id: j.idToken, until: Date.now() + (+j.expiresIn - 120) * 1000 };
  return held.id;
}
async function send(method: 'PUT' | 'PATCH' | 'DELETE', room: string, body?: object, leaving = false) {
  const id = leaving ? held?.id : await pass();
  const r = await fetch(`${driveConfig.value!.liveUrl}/rooms/${room}.json?print=silent&auth=${id}`, { method, body: body && JSON.stringify(body), keepalive: leaving }).catch(() => { throw new Offline(); });
  if (r.status === 401) { held = null; throw new Error('the database refused this Google account'); }
  if (!r.ok) throw new Error(`the database answered ${r.status}`);
}

// ---- the pointer: the spot on the stage under it ----
const ray = new THREE.Raycaster(), at = new THREE.Vector2(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0)), spot = new THREE.Vector3();
ray.layers.set(SURFACE_LAYER);
let pointer: [number, number] | null = null;
function under([x, y]: [number, number]): Vec3 {
  const { vp } = app, b = vp.pad.getBoundingClientRect(), camera = vp.camera as THREE.PerspectiveCamera;
  ray.setFromCamera(at.set((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2), camera);
  const hit = ray.intersectObjects(vp.sync.surfaceRoots(), true)[0]?.point, far = camera.position.distanceTo(vp.orbit.target) * 4 + 20;
  if (hit) spot.copy(hit);
  else if (!ray.ray.intersectPlane(floor, spot) || spot.distanceTo(ray.ray.origin) > far) // up in the air: level with what the view turns around
    if (!ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), vp.orbit.target), spot)) spot.copy(vp.orbit.target);
  return spot.toArray().map((v) => +v.toFixed(3)) as Vec3;
}

// ---- rooms ----
interface Open { p: Project; items: Items; cursor: string; by: string; told: number }
const open = new Map<string, Open>(), pages = new Map<string, number>(); // pages: made since, not told yet
const links = (p: Project): Share[] => (p.shares ?? []).filter((s) => s.kind === 'live' && s.room && s.fileId && !s.stopped && s.project === p.id && s.options.some((o) => everyOption(p).some((l) => l.id === o.id)));
export function pageRenewed(s: Share, stamp: number) { if (s.room) { pages.set(s.room, stamp); wake(); } }

async function tick() {
  if (staged()) return; // a snapshot or another option is on stage for a picture
  const p = app.store.project.value, mine = signedIn.value && editing(p), on = mine && !livePaused.value, team = mine ? teamRoom.value : ''; // team: a colleague who looks on sees the whole project, also while the clients' links are paused
  const rooms: { room: string; share?: Share }[] = [...(on ? links(p).map((share) => ({ room: share.room!, share })) : []), ...(team ? [{ room: team }] : [])], keep = new Set(rooms.map((x) => x.room));
  for (const room of [...open.keys()]) if (!keep.has(room)) { open.delete(room); await send('DELETE', room).catch(() => {}); }
  for (const { room, share } of rooms) {
    const was = open.get(room), options = share?.options.filter((o) => everyOption(p).some((l) => l.id === o.id)) ?? [], items = share ? toItems(clientOptions(options.map((o) => inOption(leaveOut(p, share.hidden), o.id))).projects) : was?.p === p ? was.items : toPieces(p);
    const option = (share ? options : everyOption(p)).findIndex((o) => o.id === p.activeLayerId), cursor: Cursor | null = pointer && option >= 0 ? { option, at: under(pointer) } : null;
    const now = Date.now(), by = me.value?.name || 'Editor', text = JSON.stringify(cursor), page = pages.get(room);
    if (!was) await send('PUT', room, { by, at: now, cursor, items, ...(page ? { page } : {}) });
    else {
      const diff = changes(was.items, items), body: Record<string, unknown> = {};
      for (const k in diff) body[`items/${k}`] = diff[k];
      if (text !== was.cursor) body.cursor = cursor;
      if (by !== was.by) body.by = by;
      if (page) body.page = page;
      if (!Object.keys(body).length && now - was.told < ALIVE) continue;
      await send('PATCH', room, { ...body, at: now });
    }
    if (pages.get(room) === page) pages.delete(room);
    open.set(room, { p, items, cursor: text, by, told: now });
  }
  note();
}
function note(trouble = '') {
  const p = app.store.project.value;
  liveNote.value = !links(p).length ? null : livePaused.value ? { text: 'Live paused', tone: 'off' } : trouble ? { text: `Live off: ${trouble}`, tone: 'wait' }
    : watched() ? { text: 'Live', tone: 'ok' } : { text: signedIn.value ? 'Live starts with your first change' : 'Live off: sign in to Google', tone: 'wait' };
}

const watched = () => [...open.keys()].some((room) => room !== teamRoom.value); // a client follows
let running = false, again = false, timer: ReturnType<typeof setTimeout> | undefined, waitUntil = 0;
function wake() {
  if (running) { again = true; return; }
  timer ??= setTimeout(async () => {
    timer = undefined; running = true; again = false;
    try { await tick(); } catch (e) {
      open.clear(); waitUntil = Date.now() + AGAIN; // the next try sends the whole stage again
      note(e instanceof Offline ? 'no internet' : e instanceof NeedSignIn ? 'sign in to Google' : (e as Error).message);
      setTimeout(wake, AGAIN);
    }
    running = false; if (again) wake();
  }, Math.max(STEP, waitUntil - Date.now()));
}

let started = false;
export function startLive() {
  if (started) return;
  started = true;
  const pad = app.vp.pad, move = (e: PointerEvent) => { pointer = [e.clientX, e.clientY]; if (open.size) wake(); };
  pad.addEventListener('pointermove', move); pad.addEventListener('pointerdown', move);
  pad.addEventListener('pointerleave', () => { pointer = null; if (open.size) wake(); });
  app.store.subscribe(wake);
  effect(() => { void livePaused.value; void signedIn.value; void teamRoom.value; waitUntil = 0; wake(); });
  setInterval(wake, ALIVE / 2);
  window.addEventListener('pagehide', () => { for (const room of open.keys()) void send('DELETE', room, undefined, true).catch(() => {}); open.clear(); });
}
