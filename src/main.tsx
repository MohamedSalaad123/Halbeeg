import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

registerSW({
  immediate: true,
  onRegisterError() {
    // Fail open if service worker registration is blocked or fails on mobile data
  },
});

createRoot(document.getElementById('root')!).render(<App />);
