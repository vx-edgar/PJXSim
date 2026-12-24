// Home's filters: when a project was last saved, and by whom it was made. Forgotten when Home closes, so no project stays hidden.
export interface HomeFilter { date: '' | 'today' | '7' | '30' | 'day'; day: string; year: string; author: string }
export const NO_FILTER: HomeFilter = { date: '', day: '', year: '', author: '' };
export const filtering = (f: HomeFilter) => !!(f.year || f.author || (f.date === 'day' ? f.day : f.date));

const midnight = (t: number, back = 0) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime(); };
export function passes(f: HomeFilter, at: number, author?: string, now = Date.now()): boolean {
  if (f.year && String(new Date(at).getFullYear()) !== f.year) return false;
  if (f.author && author !== f.author) return false;
  if (f.date === 'day') { if (!f.day) return true; const [y, m, d] = f.day.split('-').map(Number); return midnight(at) === new Date(y, m - 1, d).getTime(); }
  return !f.date || at >= midnight(now, f.date === 'today' ? 0 : +f.date - 1);
}

const options = (chosen: string, all: string[]) => [...new Set(chosen ? [chosen, ...all] : all)].sort();
// authors: left out on "On this device", where the author isn't known.
export function HomeFilters({ f, set, times, authors }: { f: HomeFilter; set: (f: HomeFilter) => void; times: number[]; authors?: string[] }) {
  return <div class="home-filters" role="group" aria-label="Filters">
    <select class="field" data-help="home.date" aria-label="Date" value={f.date} onChange={(e) => set({ ...f, date: e.currentTarget.value as HomeFilter['date'] })}>
      <option value="">Any date</option><option value="today">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="day">Pick a day…</option>
    </select>
    {f.date === 'day' && <input class="field" type="date" data-help="home.day" aria-label="Day" value={f.day} onInput={(e) => set({ ...f, day: e.currentTarget.value })} />}
    <select class="field" data-help="home.year" aria-label="Year" value={f.year} onChange={(e) => set({ ...f, year: e.currentTarget.value })}>
      <option value="">All years</option>{options(f.year, times.map((t) => String(new Date(t).getFullYear()))).reverse().map((y) => <option key={y} value={y}>{y}</option>)}
    </select>
    {authors && <select class="field" data-help="home.author" aria-label="Author" value={f.author} onChange={(e) => set({ ...f, author: e.currentTarget.value })}>
      <option value="">All authors</option>{options(f.author, authors.filter(Boolean)).map((a) => <option key={a} value={a}>{a}</option>)}
    </select>}
    {(f.date || f.year || f.author) && <button class="btn ghost" data-help="home.clear" onClick={() => set(NO_FILTER)}>Clear</button>}
  </div>;
}
