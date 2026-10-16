'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { THEME_KEY, type Theme } from '@/lib/theme';

const ThemeContext = createContext<{ theme: Theme; choose: (theme: Theme) => void }>({
  theme: 'light',
  choose: () => {},
});

function preference(value: string | null | undefined): Theme {
  return value === 'dark' || value === 'system' ? value : 'light';
}

function applyTheme(theme: Theme) {
  const dark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.themePreference = theme;
  // Keep this browser-chrome preference outside React's hoisted metadata cache.
  // Mutating an SSR meta's content before hydration would produce duplicate tags.
  let chrome = document.getElementById('halocloset-browser-theme') as HTMLMetaElement | null;
  if (!chrome) {
    chrome = document.createElement('meta');
    chrome.name = 'theme-color';
    chrome.id = 'halocloset-browser-theme';
    document.head.appendChild(chrome);
  }
  chrome.content = dark ? '#181c21' : '#f7f6f2';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>('light');
  useEffect(() => {
    const initial = preference(document.documentElement.dataset.themePreference);
    setTheme(initial);
    applyTheme(initial);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const systemChanged = () => {
      if (document.documentElement.dataset.themePreference === 'system') applyTheme('system');
    };
    const storageChanged = (event: StorageEvent) => {
      if (event.key !== THEME_KEY && event.key !== null) return;
      const next = preference(event.newValue);
      setTheme(next);
      applyTheme(next);
    };
    media.addEventListener('change', systemChanged);
    window.addEventListener('storage', storageChanged);
    return () => {
      media.removeEventListener('change', systemChanged);
      window.removeEventListener('storage', storageChanged);
    };
  }, []);

  function choose(next: Theme) {
    applyTheme(next);
    setTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // The current session still supports themes when browser storage is unavailable.
    }
  }

  return <ThemeContext.Provider value={{ theme, choose }}>{children}</ThemeContext.Provider>;
}

export function ThemeControl() {
  const { theme, choose } = useContext(ThemeContext);
  return (
    <section className="panel appearance-panel" aria-labelledby="appearance-title">
      <span className="eyebrow">MAKE IT YOURS</span>
      <h2 id="appearance-title">Appearance</h2>
      <p className="muted">Choose a look that feels right for you.</p>
      <div className="theme-options" role="group" aria-label="Colour theme">
        {[
          { value: 'light', label: 'Light', icon: Sun },
          { value: 'dark', label: 'Dark', icon: Moon },
          { value: 'system', label: 'System', icon: Monitor },
        ].map(({ value, label, icon: Icon }) => (
          <button
            type="button"
            key={value}
            aria-pressed={theme === value}
            onClick={() => choose(value as Theme)}
          >
            <Icon size={21} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      <p className="form-note">
        System follows your device’s light or dark appearance. Your choice is saved on this browser.
      </p>
    </section>
  );
}
