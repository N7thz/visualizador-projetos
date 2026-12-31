import themes from './themes.json'

/** Variáveis CSS que cada cor de `themes.json` preenche, na mesma ordem. Ao mudar, rode `bun run temas`. */
export const TOKENS = [
  ['background'],
  ['foreground'],
  ['card'],
  ['muted'],
  ['muted-foreground'],
  ['border', 'input'],
  ['primary', 'selected', 'ring'],
  ['primary-foreground'],
  ['destructive'],
  ['warning'],
  ['code-keyword'],
  ['code-string'],
  ['code-number'],
  ['code-title'],
  ['code-type'],
  ['code-attribute'],
  ['code-comment'],
]

export type ThemeOption = { id: string; name: string }

/** As cores do Padrão estão no `styles.css`. */
const DEFAULT: ThemeOption = { id: 'padrao', name: 'Padrão' }
const SYSTEM: ThemeOption = { id: 'system', name: 'Sistema (segue o Windows)' }

export const THEME_GROUPS: { label: string; items: ThemeOption[] }[] = [
  { label: 'Visualizador', items: [DEFAULT, SYSTEM] },
  { label: 'Termo', items: themes.filter((t) => !t.id.startsWith('ts-')) },
  { label: 'TerminalSplash', items: themes.filter((t) => t.id.startsWith('ts-')) },
]

const prefersDark = matchMedia('(prefers-color-scheme: dark)')

export function savedTheme(): ThemeOption {
  const id = localStorage.getItem('theme')
  return THEME_GROUPS.flatMap((g) => g.items).find((t) => t.id === id) ?? DEFAULT
}

function apply({ id }: ThemeOption) {
  const wanted = id === SYSTEM.id ? (prefersDark.matches ? 'termo-dark' : 'termo-light') : id
  const theme = themes.find((t) => t.id === wanted)
  const root = document.documentElement
  TOKENS.forEach((names, i) => {
    // sem tema, volta a valer o que está no styles.css
    for (const name of names) root.style.setProperty(`--${name}`, theme?.colors[i] ?? null)
  })
  root.style.colorScheme = theme?.scheme ?? ''
  root.classList.toggle('dark', theme?.scheme !== 'light')
}

export function changeTheme(theme: ThemeOption) {
  localStorage.setItem('theme', theme.id)
  apply(theme)
}

/** Aplica o tema salvo e, no "Sistema", acompanha a troca de claro/escuro do Windows. */
export function startTheme() {
  apply(savedTheme())
  prefersDark.addEventListener('change', () => apply(savedTheme()))
}
