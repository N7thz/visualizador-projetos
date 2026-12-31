/** Temas do código; as cores de cada um ficam em `highlight.css`. */
export const THEMES = {
  padrao: 'Padrão',
  catppuccin: 'Catppuccin',
  dracula: 'Dracula',
  github: 'GitHub',
  monokai: 'Monokai',
  nord: 'Nord',
  'one-dark': 'One Dark',
}
export type Theme = keyof typeof THEMES

export function savedTheme(): Theme {
  const saved = localStorage.getItem('code-theme') ?? ''
  return Object.hasOwn(THEMES, saved) ? (saved as Theme) : 'padrao'
}
