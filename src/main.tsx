import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './styles/ui-theme.css';
import { initViewportUiScale } from './ui/viewportScale';

initViewportUiScale();

const tryLockLandscape = () => {
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (orientation: 'landscape' | 'landscape-primary' | 'landscape-secondary') => Promise<void>;
  };
  if (orientation && typeof orientation.lock === 'function') {
    orientation.lock('landscape').catch(() => {
      // Orientation lock requires fullscreen or supported mobile browser; CSS portrait overlay handles fallback.
    });
  }
};

window.addEventListener('pointerdown', tryLockLandscape, { once: true, passive: true });
window.addEventListener('touchstart', tryLockLandscape, { once: true, passive: true });

createRoot(document.getElementById('root')!).render(<App />);

