import { expect, test } from 'bun:test'
import { ago, type Git, isRisky, type Project, pendingText, select } from './projects'

const git = (g: Partial<Git> = {}): Project['git'] => ({
  Ok: { branch: 'main', dirty: 0, unpushed: 0, has_remote: true, url: null, last_commit: null, ...g },
})
const p = (name: string, g: Project['git'], stack: string[] = []): Project => ({
  name,
  path: name,
  stack,
  scripts: [],
  git: g,
})
const names = (list: Project[]) => list.map((x) => x.name)

const list = [
  p('velho', git({ last_commit: { time: 1, subject: '' } }), ['Next.js']),
  p('novo', git({ dirty: 2, last_commit: { time: 9, subject: '' } })),
  p('local', git({ has_remote: false, unpushed: 5 })),
  p('solta', null),
  p('quebrado', { Err: 'dubious ownership' }),
]

test('ordena pelo último commit e deixa sem data no fim, por nome', () => {
  expect(names(select(list, '', 'all'))).toEqual(['novo', 'velho', 'local', 'quebrado', 'solta'])
})

test('filtros', () => {
  expect(names(select(list, '', 'pending'))).toEqual(['novo'])
  expect(names(select(list, '', 'noRemote'))).toEqual(['local'])
  expect(names(select(list, '', 'noGit'))).toEqual(['solta'])
})

test('busca ignora acento e maiúscula e exige todos os termos', () => {
  expect(names(select(list, 'NÉXT velho', 'all'))).toEqual(['velho'])
  expect(select(list, 'next novo', 'all')).toEqual([])
})

test('texto das pendências', () => {
  const text = (g: Partial<Git>) => pendingText((git(g) as { Ok: Git }).Ok)
  expect(text({})).toBe('Em dia')
  expect(text({ has_remote: false })).toBe('Sem remoto')
  expect(text({ dirty: 1, unpushed: 2 })).toBe('1 alteração · 2 sem push')
  expect(text({ dirty: 3, unpushed: 9, has_remote: false })).toBe('3 alterações · sem remoto')
})

test('tempo relativo', () => {
  expect(ago(1000, 1010)).toBe('agora')
  expect(ago(0, 86400)).toBe('ontem')
  expect(ago(0, 86400 * 3)).toBe('há 3 dias')
  expect(ago(2000, 1000)).toBe('agora')
})

test('fixados vêm primeiro', () => {
  expect(names(select(list, '', 'all', ['solta', 'velho']))).toEqual(['velho', 'solta', 'novo', 'local', 'quebrado'])
})

test('scripts que pedem confirmação', () => {
  const risky = (name: string, command = '') => isRisky({ name, command })
  for (const name of ['db:migrate', 'deploy', 'db:reset', 'release', 'db_push', 'predeploy:x deploy']) {
    expect(risky(name)).toBe(true)
  }
  expect(risky('build', 'prisma migrate deploy && next build')).toBe(true)
  for (const name of ['dev', 'build', 'test', 'presets', 'typecheck', 'seeded', 'dropdown']) {
    expect(risky(name)).toBe(false)
  }
})
