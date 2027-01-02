import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { jump, Modal, Panel } from './bits';

const wide = matchMedia('(min-width: 1181px)');
/** Room for a list and what is picked from it, side by side. */
const useWide = () =>
  useSyncExternalStore(
    (f) => {
      wide.addEventListener('change', f);
      return () => wide.removeEventListener('change', f);
    },
    () => wide.matches,
  );
export interface PaneState {
  id: string;
  /** It sits next to the list. Otherwise it is a window of its own. */
  beside: boolean;
  open: boolean;
  show: () => void;
  hide: () => void;
}
/**
 * What opens when something in a list is picked. Next to the list where there is room, and in a window where there is not,
 * so nobody is sent down the page to look for it. `always` is for lists that never have it beside them.
 * `start` opens the window straight away, for somebody who came here to see one thing.
 */
export function usePane(id: string, { always = false, start = false } = {}): PaneState {
  const beside = useWide() && !always,
    [open, setOpen] = useState(start);
  return {
    id,
    beside,
    open,
    show: () => (beside ? jump(id) : setOpen(true)),
    hide: () => setOpen(false),
  };
}
/** `more` holds the panels that follow the first one. `column` when nothing else shares the column. */
export function Pane({
  pane,
  title,
  side,
  children,
  more,
  column,
}: {
  pane: PaneState;
  title: string;
  side?: ReactNode;
  children: ReactNode;
  more?: ReactNode;
  column?: boolean;
}) {
  if (pane.beside)
    return (
      <div className={`stack ${column ? 'beside' : ''}`} id={pane.id}>
        <Panel title={title} side={side}>
          {children}
        </Panel>
        {more}
      </div>
    );
  return pane.open ? (
    <Modal title={title} className="pane" onClose={pane.hide}>
      {side && <div className="soft">{side}</div>}
      {children}
      {more}
    </Modal>
  ) : null;
}
