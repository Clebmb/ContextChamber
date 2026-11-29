import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  DEFAULT_THEME_ID,
  THEMES,
  pickStoredTextScale,
  pickStoredTheme,
  setActiveTheme,
  setTextScale,
} from './kit';
import { Shell } from './app/shell';
import './styles.css';

/**
 * Boot order matters: the theme must be active before the first chrome draw, and
 * the pixel faces must be loaded before the first text frame, or the first
 * screen is a flash of fallback serif the size of a barn.
 */
async function boot(): Promise<void> {
  const known = THEMES.map((theme) => theme.id);
  setActiveTheme(pickStoredTheme(known) ?? DEFAULT_THEME_ID);
  // The text-size choice belongs to the browser, not the run: it is read before
  // the first frame so the first paint is already the size it was left at.
  setTextScale(pickStoredTextScale());

  const faces = ['8px Silkscreen', '9px Silkscreen', '12px Sangoku4', '8px Alagard'];
  await Promise.allSettled(faces.map((face) => document.fonts.load(face)));
  await document.fonts.ready;

  const root = document.getElementById('root');
  if (!root) throw new Error('missing #root');
  createRoot(root).render(
    <StrictMode>
      <Shell />
    </StrictMode>,
  );
}

void boot();
