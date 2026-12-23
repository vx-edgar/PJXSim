// Duplicating a projector that sits inside an anchor, group, structure or array: does the copy stay in it, or stand free in the scene?
import { app } from './app-parts';
import { duplicateAsk } from '../actions';

export function DuplicateAsk() {
  const q = duplicateAsk.value;
  if (!q) return null;
  const answer = (where: 'inside' | 'outside' | null) => { duplicateAsk.value = null; if (where) { q.pick(where); app.refreshHandles(); } };
  const dismiss = () => answer(q.cancel ? null : 'inside');
  const into = q.holders.length === 1 ? q.holders[0] : `${q.holders.length} groups`;
  return (
    <div class="overlay" role="dialog" aria-modal="true" aria-label="Where does the copy go?" onClick={(e) => e.target === e.currentTarget && dismiss()}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') dismiss(); }}>
      <div class="dialog">
        <h2>Where does the copy go?</h2>
        <p class="muted">The original is inside <strong>{q.holders.join(', ')}</strong>.</p>
        <div class="ask-pair">
          <button class="btn primary" ref={(b) => { if (b && !b.closest('.dialog')!.contains(document.activeElement)) b.focus(); }} aria-label="Keep inside" onClick={() => answer('inside')}>
            <strong>Keep inside {into}</strong><span>Moves with it, and an array repeats it.</span></button>
          <button class="btn" aria-label="Place in the scene" onClick={() => answer('outside')}>
            <strong>Place in the scene</strong><span>Stands on its own, outside {into}.</span></button>
        </div>
        {q.cancel && <div class="dialog-foot"><button class="btn" aria-label="Cancel the copy" onClick={dismiss}>Cancel</button></div>}
      </div>
    </div>
  );
}
