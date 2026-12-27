# Writing sprinkles

**What it is for:** adding a feature of your own to PJxSim. Sprinkles are written in plain JavaScript and loaded when the app starts. No build step is needed in the browser version; the desktop app needs a rebuild to pick up a new sprinkle.

## Where they live

Each sprinkle is a folder under `sprinkles/` with an `index.js`, listed in `sprinkles/index.js`. Copy `sprinkles/example/` to start. The example is off by default: add `'./example/index.js'` to `sprinkles/index.js` to see it.

```js
export default {
  id: 'my-sprinkle',
  name: 'My sprinkle',
  setup(app) {
    // your code
  },
};
```

## What `app` gives you

- `app.state.get()`, `subscribe(fn)`, `select(id)`, `activeProjectors()`: read the project and follow changes.
- `app.commands.run(label, fn)`: change the project in an undoable step. Keep your data under `project.sprinkles[id]`.
- `app.three`, `app.scene`, `app.viewport.probe(origin, dir)`: three.js and ray casts into the scene.
- `app.library.all()`, `addCustom(model)`: the projector library.
- `app.ui.addPanel({ id, title, render })`, `app.ui.toast(text)`: a panel in the right column, and short messages.
- `app.analysis.register({ id, label, compute })`: a line in the hover readout.
- `app.report.addSection({ id, render })`: a section of HTML in the report. Scripts and links to files on the internet don't work in there; put pictures in as `data:` addresses.
- `app.help.register(id, { name, tip, desc, key })`: tooltip and Info panel text for your own controls.

## Help for your controls

Give a control `data-help="my.id"` (or an `aria-label`), then register its text:

```js
app.help.register('my.id', { tip: 'Short tooltip', desc: 'Two or three sentences for the Info panel.' });
```

Data is stored in metres with Y up inside the project; the app shows Z up only on screen. A sprinkle that throws an error is skipped with a message, and the rest of the app keeps working.
