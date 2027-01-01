import { createRoot } from 'react-dom/client';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/600.css';
import './ui/styles.css';
import { App } from './ui/App';
import { goOffline } from './ui/offline';

createRoot(document.getElementById('root')!).render(<App />);
goOffline();
// It loaded, so forget any failed tries (see index.html).
try {
  sessionStorage.removeItem('privateer-retry');
} catch {
  /* private window */
}
