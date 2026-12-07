import { useCallback, useEffect, useMemo, useState } from 'react';
import { ThemeContext } from './themeContextInstance';

// Mesma chave lida pelo script em index.html (evita piscar o tema claro ao abrir)
const STORAGE_KEY = 'ribeiro-tema';
const THEMES = ['light', 'dark'];

function readSavedTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return THEMES.includes(saved) ? saved : 'light';
  } catch {
    return 'light';
  }
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(readSavedTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Sem localStorage (modo privado restrito): o tema vale só nesta visita
    }
  }, [theme]);

  const setTheme = useCallback((next) => {
    if (!THEMES.includes(next)) return;
    // Liga a transição de cores só durante a troca
    const root = document.documentElement;
    root.classList.add('theme-switching');
    setThemeState(next);
    window.setTimeout(() => root.classList.remove('theme-switching'), 300);
  }, []);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
