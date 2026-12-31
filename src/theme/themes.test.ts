import { expect, test } from 'bun:test'
import { contrast } from './contrast'
import themes from './themes.json'

const names =
  'background foreground card muted mutedForeground border primary primaryForeground destructive warning keyword string number title type attribute comment'.split(
    ' ',
  )

test('todo tema tem id único, todas as cores e texto legível', () => {
  expect(new Set(themes.map((t) => t.id)).size).toBe(themes.length)
  for (const { id, colors } of themes) {
    expect([id, colors.length]).toEqual([id, names.length])
    for (const color of colors) expect(color).toMatch(/^#[0-9a-f]{6}$/i)
    const c = Object.fromEntries(names.map((name, i) => [name, colors[i] as string])) as Record<string, string>
    const check = (color: string, background: string, min = 4.5) => {
      const ratio = contrast(c[color] as string, c[background] as string)
      expect(ratio, `${id}: ${color} sobre ${background}`).toBeGreaterThanOrEqual(min)
    }
    for (const text of ['foreground', 'mutedForeground', 'destructive', 'warning']) {
      for (const background of ['background', 'card', 'muted']) check(text, background)
    }
    for (const text of names.slice(10)) check(text, 'background')
    check('primaryForeground', 'primary')
    check('primary', 'background', 3)
  }
})
