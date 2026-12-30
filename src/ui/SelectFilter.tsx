// The type a click in the view selects, with a button for every item of it. At the foot of the left panel; in the tool bar while that panel is folded away.
import { app } from './app-parts';
import { pickFilter } from '../scene/interact';
import { KINDS as ALL, allOfKind, type Kind } from '../model/pick';

const KINDS = ALL.flatMap((k) => (k[0] === 'model' ? [k, ['part', 'Model parts'] as [Kind, string]] : [k]));
export function SelectFilter() {
  const { store, actions, refreshHandles } = app;
  const selectAll = () => { actions.select(allOfKind(store.project.value, pickFilter.value, store.open.value)); refreshHandles(); };
  return <div class="seg pick" role="group" aria-label="Selection">
    <select class={`field${pickFilter.value === 'all' ? '' : ' on'}`} aria-label="What clicks select" value={pickFilter.value} onChange={(e) => { pickFilter.value = e.currentTarget.value as Kind; e.currentTarget.blur(); if (pickFilter.value === 'part') actions.select([]); else if (pickFilter.value !== 'all') selectAll(); refreshHandles(); }}>
      {KINDS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
    <button aria-label="Select all of this type" onClick={selectAll}>All</button>
  </div>;
}
