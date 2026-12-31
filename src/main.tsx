import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const isDev = import.meta.env.DEV;
    if (isDev) {
      // In development preview, unregister stale service workers and clear old caches
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((reg) => {
          void reg.unregister();
        });
      }).catch(() => {});
      if ('caches' in window) {
        caches.keys().then((keys) => {
          keys.forEach((k) => {
            void caches.delete(k);
          });
        }).catch(() => {});
      }
      return;
    }
    navigator.serviceWorker.register('/sw.js').then((reg) => {
      void reg.update();
    }).catch(() => {
      // Non-fatal if preview restricts SW scope
    });
  });
}
