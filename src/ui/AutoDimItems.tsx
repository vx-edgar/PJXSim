// The two choices of Automatic dimension, for the tool bar and the Arrange menu.
import { hintOf, keyName } from '../core/keys';
import { looking } from '../drive/config';
import { RUN } from './run-keys';

export const AutoDimItems = ({ close }: { close: () => void }) => <>{['relativeDimension', 'originDimension'].map((id) =>
  <button key={id} class="menu-item" role="menuitem" data-help={`autodim.${id}`} disabled={looking.value} onClick={() => { close(); void RUN[id](); }}>{keyName(id)}{hintOf(id) && <kbd>{hintOf(id)}</kbd>}</button>)}</>;
