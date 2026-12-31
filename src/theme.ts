export type ThemeId = 'obsidian' | 'navy' | 'cream';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  /** colors for the little preview dots; the first one is the page color */
  swatch: string[];
}

export const THEMES: ThemeOption[] = [
  { id: 'obsidian', name: 'Obsidian gold', swatch: ['#181818', '#2E2E2E', '#D4AF37', '#EAEAEA'] },
  { id: 'navy', name: 'Glossy Navy', swatch: ['#0A1224', '#212D45', '#648CD0', '#E5E9F1'] },
  { id: 'cream', name: 'Cream and Black', swatch: ['#FBF3E0', '#EFE4C8', '#161616', '#121212'] },
];

const STORAGE_KEY = 'aura_theme';

export function getStoredTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as ThemeId | null;
    if (saved && THEMES.some((t) => t.id === saved)) return saved;
  } catch {
    // storage can be blocked; fall back to the default
  }
  return 'obsidian';
}

export function applyTheme(id: ThemeId): void {
  document.documentElement.setAttribute('data-theme', id);
  const meta = document.querySelector('meta[name="theme-color"]');
  const page = THEMES.find((t) => t.id === id)?.swatch[0];
  if (meta && page) meta.setAttribute('content', page);
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // ignore
  }
}
