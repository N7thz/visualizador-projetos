import { expect, test } from 'bun:test'
import { THEMES } from './themes'

const luminance = (hex: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

test('todo tema tem as 7 cores, legíveis sobre o fundo do app', async () => {
  const css = await Bun.file(`${import.meta.dir}/highlight.css`).text()
  const background = /--background: (#\w{6})/.exec(await Bun.file(`${import.meta.dir}/../styles.css`).text())?.[1] ?? ''
  for (const theme of Object.keys(THEMES)) {
    const block = css.split(`[data-code-theme="${theme}"] {`)[1]?.split('}')[0] ?? ''
    const colors = [...block.matchAll(/--code-[\w]+: (#\w{6});/g)].map((m) => m[1] as string)
    expect([theme, colors.length]).toEqual([theme, 7])
    for (const color of colors) {
      const ratio = (luminance(color) + 0.05) / (luminance(background) + 0.05)
      expect(ratio, `${theme} ${color}`).toBeGreaterThanOrEqual(4.5)
    }
  }
})
