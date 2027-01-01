// On a tablet (html.touch) a tap with the Pencil always counts.
const SLOP = 10, HOLD = 400; // px and ms: further is a drag, longer a press and hold (Outliner.tsx, Menu.tsx)

export function installPencilTaps() {
  // Safari turns the first tap on some controls into a hover only: grey, and no click. So a Pencil tap that got no click is given one.
  // shortcut: a list (select) or text field can't be opened this way, only by the browser's own tap.
  let down: { id: number; x: number; y: number; at: number; el: Element } | null = null, clicks = 0, late = false;
  addEventListener('click', (e) => { if (!e.isTrusted) return; clicks++; if (late) { late = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true); // the browser's own click after all: once is enough
  addEventListener('pointerdown', (e: PointerEvent) => { late = false; down = e.pointerType === 'pen' && e.isPrimary && !e.button ? { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, el: e.target as Element } : null; }, true);
  addEventListener('pointercancel', (e: PointerEvent) => { if (e.pointerId === down?.id) down = null; }, true);
  addEventListener('pointerup', (e: PointerEvent) => {
    const d = down; if (!d || e.pointerId !== d.id) return;
    down = null;
    if (e.timeStamp - d.at >= HOLD || Math.hypot(e.clientX - d.x, e.clientY - d.y) > SLOP) return;
    const field = d.el.closest('label')?.control ?? d.el.closest('input, select, textarea');
    if (d.el.closest('.view-pad') || (field && !field.matches('[type=checkbox], [type=radio]'))) return;
    const was = clicks;
    setTimeout(() => {
      if (clicks !== was || down || !d.el.isConnected) return; // it came, the next tap has begun, or the control is gone
      late = true; setTimeout(() => { late = false; }, 600);
      for (const type of ['mousedown', 'mouseup', 'click']) d.el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, view: window, detail: 1, clientX: e.clientX, clientY: e.clientY }));
    }, 100);
  }, true);
}
