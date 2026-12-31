import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { audioManager } from './audio-manager/AudioManager.js';
import type { AppSettings } from './components/SettingsModal.js';
import { HostApp } from './pages/HostApp.js';
import { MobileControllerApp } from './pages/MobileControllerApp.js';
import { SimulatorApp } from './pages/SimulatorApp.js';
import './styles/nexora.css';

function parseRoute(): { page: 'host' | 'join' | 'simulator'; code: string } {
  const hash = window.location.hash.replace(/^#/, '');
  const route = hash || window.location.pathname;
  const parts = route.split('/').filter(Boolean);

  if (parts[0] === 'join') {
    return { page: 'join', code: (parts[1] ?? '').toUpperCase() };
  }
  if (parts[0] === 'simulator') {
    return { page: 'simulator', code: '' };
  }
  return { page: 'host', code: '' };
}

function RootApp() {
  const [route, setRoute] = useState(parseRoute);
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('nexora_settings') || 'null');
      return {
        lang: saved?.lang === 'en' ? 'en' : 'es',
        volume: typeof saved?.volume === 'number' ? saved.volume : 0.65,
        muted: Boolean(saved?.muted),
        reducedMotion: Boolean(saved?.reducedMotion),
        highContrast: Boolean(saved?.highContrast),
        controlSize: saved?.controlSize || 'normal',
      };
    } catch {
      return {
        lang: 'es',
        volume: 0.65,
        muted: false,
        reducedMotion: false,
        highContrast: false,
        controlSize: 'normal',
      };
    }
  });

  useEffect(() => {
    const onHashChange = () => setRoute(parseRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    localStorage.setItem('nexora_settings', JSON.stringify(settings));
    audioManager.setVolume(settings.volume);
    audioManager.setMuted(settings.muted);
    document.documentElement.classList.toggle('reduced-motion', settings.reducedMotion);
    document.documentElement.classList.toggle('high-contrast', settings.highContrast);
  }, [settings]);

  if (route.page === 'join') {
    return <MobileControllerApp initialCode={route.code} settings={settings} onSettingsChange={setSettings} />;
  }

  if (route.page === 'simulator') {
    return <SimulatorApp settings={settings} onSettingsChange={setSettings} />;
  }

  return <HostApp settings={settings} onSettingsChange={setSettings} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootApp />
  </StrictMode>
);
