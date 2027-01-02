import type { ReactNode } from 'react';
import { toast } from './store';

/** A word or figure with more behind it. A mouse can hover, everybody else can press it. */
export const Word = ({ text, children }: { text?: string | false; children: ReactNode }) =>
  text ? (
    <button type="button" className="word" title={text} onClick={() => toast(text)}>
      {children}
    </button>
  ) : (
    <>{children}</>
  );
