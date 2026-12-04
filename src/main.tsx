import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Prevent iOS Safari pinch-to-zoom gestures so Vault behaves like a native app
document.addEventListener(
  'gesturestart',
  (e) => {
    e.preventDefault();
  },
  { passive: false }
);
document.addEventListener(
  'gesturechange',
  (e) => {
    e.preventDefault();
  },
  { passive: false }
);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      // Service worker registration is best-effort
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
