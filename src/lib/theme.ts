export const THEME_KEY = 'halocloset-theme';
export type Theme = 'light' | 'dark' | 'system';

// Runs before first paint, including on the sign-in and loading screens.
export const themeScript = `(() => {
  let theme = 'light';
  try {
    const saved = localStorage.getItem('${THEME_KEY}');
    if (['light', 'dark', 'system'].includes(saved)) theme = saved;
  } catch {}
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.themePreference = theme;
  const chrome = document.createElement('meta');
  chrome.name = 'theme-color';
  chrome.id = 'halocloset-browser-theme';
  chrome.content = dark ? '#181c21' : '#f7f6f2';
  document.head.appendChild(chrome);
})();`;
