// Example sprinkle: shows each hook once. Copy this folder to start your own, then list it in ../index.js.
/** @typedef {import('../types').App} App */
const ID = 'example';

export default {
  id: ID,
  name: 'Example',
  /** @param {App} app */
  setup(app) {
    // 0. Tooltip and Info panel text for the sprinkle's own controls (matched by data-help or aria-label).
    app.help?.register('example.notes', { name: 'Notes', tip: 'Notes printed in the report', desc: 'Saved with the project and added to the report as their own section.' });
    // 1. A panel in the right column that follows the project.
    app.ui.addPanel({
      id: ID,
      title: 'Example sprinkle',
      render(el) {
        const stats = document.createElement('p');
        const notes = document.createElement('textarea');
        notes.placeholder = 'Notes for the report';
        notes.rows = 3;
        notes.className = 'field';
        notes.setAttribute('aria-label', 'Notes for the report');
        notes.dataset.help = 'example.notes';
        // Data lives under project.sprinkles[id], so it is saved with the project. commands.run makes it undoable.
        notes.onchange = () => app.commands.run('Edit notes', (p) => { p.sprinkles[ID] = { ...p.sprinkles[ID], notes: notes.value }; });
        el.append(stats, notes);
        const refresh = (p) => {
          const list = app.state.activeProjectors();
          const lm = list.reduce((a, x) => a + x.lumens, 0);
          stats.textContent = `${list.length} projectors, ${lm.toLocaleString('en-US')} lm total`;
          if (document.activeElement !== notes) notes.value = p.sprinkles[ID]?.notes ?? '';
        };
        refresh(app.state.get());
        return app.state.subscribe(refresh); // returned function runs when the panel goes away
      },
    });

    // 2. An extra line in the hover readout.
    app.analysis.register({
      id: `${ID}-nearest`,
      label: 'Nearest projector',
      compute(sample, projectors) {
        if (!projectors.length) return '–';
        const d = Math.min(...projectors.map((p) => Math.hypot(...p.position.map((v, i) => v - sample.point[i]))));
        return `${d.toFixed(2)} m`;
      },
    });

    // 3. A section in the one-page report (return HTML).
    app.report.addSection({
      id: ID,
      render: (a) => {
        const notes = a.state.get().sprinkles[ID]?.notes;
        return notes ? `<h2>Notes</h2><p>${notes.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</p>` : '';
      },
    });
  },
};
