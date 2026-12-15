import { SymmetryPicker } from './SymmetryPicker';
import { useEffect, useRef, useState } from 'preact/hooks';
import { app, overlay, sprinklePanels } from './app';
import { TopBar } from './TopBar';
import { Outliner } from './Outliner';
import { Library, ModelEditor } from './Library';
import { Inspector } from './Inspector';
import { StatsPanel } from './StatsPanel';
import { ViewBar } from './ViewBar';
import { ViewCube } from './ViewCube';
import { Legend } from './Legend';
import { Readout, ContextMenu, Toasts, ToolBar } from './Overlays';
import { StartScreen } from './StartScreen';
import { Wizard } from './Wizard';
import { Versions } from './Versions';
import { DefaultsPage } from './Defaults';
import { ReportDialog } from './ReportDialog';

function SprinklePanel({ panel }: { panel: { id: string; title: string; render: (el: HTMLElement) => void | (() => void) } }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const off = panel.render(ref.current!); return () => { if (typeof off === 'function') off(); }; }, [panel]);
  return <section class="panel sprinkle" aria-label={panel.title}><h3>{panel.title}</h3><div ref={ref} class="sprinkle-body" /></section>;
}

export function App({ viewportHost }: { viewportHost: HTMLElement }) {
  const slot = useRef<HTMLDivElement>(null);
  const [dropping, setDropping] = useState(false);
  useEffect(() => { slot.current!.appendChild(viewportHost); }, []);

  // Drop a model or a project file anywhere on the window.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => { if (hasFiles(e)) { depth++; setDropping(true); } };
    const leave = () => { depth = Math.max(0, depth - 1); if (!depth) setDropping(false); };
    const over = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); depth = 0; setDropping(false);
      const files = [...(e.dataTransfer?.files ?? [])];
      if (files.length) { overlay.value = null; app.actions.importFiles(files); }
    };
    window.addEventListener('dragenter', enter); window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over); window.addEventListener('drop', drop);
    return () => { window.removeEventListener('dragenter', enter); window.removeEventListener('dragleave', leave); window.removeEventListener('dragover', over); window.removeEventListener('drop', drop); };
  }, []);

  const o = overlay.value;
  return (
    <div class="app">
      <TopBar />
      <aside class="left"><Outliner /><Library /></aside>
      <main class="centre">
        <ViewBar />
        <div class="viewport-wrap"><div class="viewport" ref={slot} /><ViewCube /></div>
        <Legend />
        <ToolBar />
      </main>
      <aside class="right">
        <Inspector />
        <StatsPanel />
        {sprinklePanels.value.map((p) => <SprinklePanel key={p.id} panel={p} />)}
      </aside>
      <Readout />
      <ContextMenu />
      {o === 'start' && <StartScreen />}
      {o === 'wizard' && <Wizard />}
      {o === 'versions' && <Versions />}
      {o === 'defaults' && <DefaultsPage />}
      {o === 'report' && <ReportDialog />}
      {o === 'symmetry' && <SymmetryPicker />}
      {o === 'model-editor' && <ModelEditor />}
      {dropping && <div class="dropzone"><p>Drop to import<br /><span class="muted">OBJ, GLB, glTF, DAE, FBX, SKP or a .pjx.json project</span></p></div>}
      <Toasts />
    </div>
  );
}
