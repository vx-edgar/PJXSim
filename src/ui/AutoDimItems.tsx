// The choices of Automatic dimension, for the whole scene and for only what is selected, for the tool bar and the Arrange menu.
import { hintOf, keyName } from '../core/keys';
import { looking } from '../drive/config';
import { app } from './app-parts';
import { RUN } from './run-keys';

export const AutoDimItems = ({ close }: { close: () => void }) => <>{['relativeDimension', 'originDimension', 'relativeSelected', 'originSelected'].map((id) =>
  <button key={id} class="menu-item" role="menuitem" data-help={`autodim.${id}`} disabled={looking.value || (/Selected/.test(id) && !app.store.selection.value.length)} onClick={() => { close(); void RUN[id](); }}>{keyName(id)}{hintOf(id) && <kbd>{hintOf(id)}</kbd>}</button>)}</>;
