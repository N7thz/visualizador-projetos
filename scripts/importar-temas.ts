// Gera src/theme/themes.json com os temas do Termo. Uso: bun run temas [pasta do Termo]
import { resolve } from 'node:path'
import { contrast } from '../src/theme/contrast'

type TermoTheme = {
  id: string
  name: string
  scheme: 'dark' | 'light'
  credit?: { author: string; source: string }
  ui: Record<'bg' | 'surface' | 'surfaceHover' | 'border' | 'text' | 'muted' | 'accent' | 'onAccent', string>
  terminal: Record<'red' | 'yellow' | 'green' | 'blue' | 'magenta' | 'cyan' | 'brightMagenta', string>
}

const termo = resolve(process.argv[2] ?? '../termo')
const { THEMES, SPLASH_THEMES } = (await import(`${termo}/src/features/theme/themes.ts`)) as Record<
  string,
  TermoTheme[]
>

const channel = (hex: string, i: number) => Number.parseInt(hex.slice(i, i + 2), 16)
const mix = (a: string, b: string, t: number) =>
  `#${[1, 3, 5]
    .map((i) =>
      Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`

/** A cor original ou, se faltar contraste sobre algum dos fundos, a mais próxima dela que tenha. */
function legible(color: string, min: number, ...backgrounds: string[]) {
  const worst = (c: string) => Math.min(...backgrounds.map((b) => contrast(c, b)))
  for (let step = 0; step <= 20; step++) {
    const found = ['#ffffff', '#000000'].map((end) => mix(color, end, step / 20)).filter((c) => worst(c) >= min)
    if (found[0]) return found[0]
  }
  throw new Error(`sem contraste: ${color} sobre ${backgrounds}`)
}

const convert = ({ id, name, scheme, credit, ui, terminal: t }: TermoTheme) => {
  const text = (color: string) => legible(color, 4.5, ui.bg, ui.surface, ui.surfaceHover)
  const code = (color: string) => legible(color, 4.5, ui.bg)
  const accent = legible(ui.accent, 3, ui.bg, ui.surface)
  // a ordem é a de TOKENS, em src/theme/theme.ts
  const colors = [
    ui.bg,
    text(ui.text),
    ui.surface,
    ui.surfaceHover,
    text(ui.muted),
    ui.border,
    accent,
    legible(ui.onAccent, 4.5, accent),
    text(t.red),
    text(t.yellow),
    code(t.magenta),
    code(t.green),
    code(t.yellow),
    code(t.blue),
    code(t.cyan),
    code(t.brightMagenta),
    code(ui.muted),
  ]
  return { id, name, scheme, ...credit, colors }
}

const themes = [...(THEMES ?? []), ...(SPLASH_THEMES ?? [])].map(convert)
const lines = themes.map((theme) => `  ${JSON.stringify(theme)}`).join(',\n')
await Bun.write(`${import.meta.dir}/../src/theme/themes.json`, `[\n${lines}\n]\n`)
console.log(`${themes.length} temas`)
