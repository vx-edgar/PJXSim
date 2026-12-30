// One more view for the owner's list: only the time goes out, nothing about who looks. The database takes one every two seconds
// for a share (tools/firebase/rules.json), so a second client at the same moment tries again.
export async function countView({ url, id }: { url: string; id: string }) {
  if (window.name === 'pjx-counted') return; // the owner's own Preview, or the same tab again (public/view.html)
  const now = { '.sv': 'timestamp' };
  for (let i = 0; i < 5; i++) try {
    const view = Math.random().toString(36).slice(2), r = await fetch(`${url}/views/${id}.json?print=silent`, { method: 'PATCH', body: JSON.stringify({ last: { at: now, id: view }, [`times/${view}`]: now }), keepalive: true });
    if (r.ok) { parent.postMessage('pjx-viewed', '*'); return; }
    await new Promise((done) => setTimeout(done, 2100 + Math.random() * 4000));
  } catch { return; } // no internet
}
