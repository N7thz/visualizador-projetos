import { expect, test } from 'bun:test'
import { buildPrompt, defaults, OPTIONS, slug, TYPES, type Type, toggleOption } from './newProject'

test('nome vira pasta', () => {
  expect(slug('  Meu Café 2! ')).toBe('meu-cafe-2')
  expect(slug('../..\\x')).toBe('x')
  expect(slug('!!!')).toBe('')
})

test('opções levam junto o que precisam', () => {
  expect(toggleOption([], 'shadcn')).toEqual(['shadcn', 'tailwind'])
  expect(toggleOption(['tailwind', 'shadcn'], 'tailwind')).toEqual([])
  expect(toggleOption(['postgres', 'auth'], 'sqlite')).toEqual(['auth', 'sqlite'])
  expect(toggleOption(['sqlite', 'auth'], 'sqlite')).toEqual([])
  expect(toggleOption([], 'auth')).toEqual(['auth', 'postgres'])
  expect(toggleOption(['vercel'], 'cloudflare')).toEqual(['cloudflare'])
})

test('o que já vem marcado é válido em cada tipo', () => {
  for (const type of Object.keys(TYPES) as Type[]) {
    for (const id of defaults(type)) {
      const option = OPTIONS.find((o) => o.id === id)
      expect(option?.types).toContain(type)
      if (option?.needs) expect(option.needs.some((n) => defaults(type).includes(n))).toBe(true)
    }
  }
})

test('prompt com a stack escolhida', () => {
  const choice = { name: 'Meu App', path: 'D:\\estudos\\meu-app', type: 'web' as const, about: '' }
  const web = buildPrompt({ ...choice, selected: ['sqlite', 'biome'] })
  expect(web).toContain('Crie o projeto "Meu App" na pasta D:\\estudos\\meu-app.')
  expect(web).toContain('- SQLite com Prisma\n- Biome')
  expect(web).toContain('me pergunte o que o app deve fazer')
  expect(web).toContain('com typecheck, Biome;')
  expect(web).not.toContain('Better Auth')
  // opção que não existe no tipo não entra
  expect(buildPrompt({ ...choice, type: 'desktop', about: 'Lista.', selected: ['sqlite'] })).not.toContain('- SQLite')
})
