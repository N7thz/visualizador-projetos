import { expect, test } from 'bun:test'
import { buildTree, findFiles, findReadme, parents, type TreeNode } from './files'

const show = (nodes: TreeNode[]): unknown[] => nodes.map((n) => (n.children ? [n.name, show(n.children)] : n.name))

test('árvore com pastas antes de arquivos, por nome', () => {
  expect(show(buildTree(['b.ts', 'src/z.ts', 'src/ui/a10.ts', 'src/ui/a2.ts', 'A.md']))).toEqual([
    ['src', [['ui', ['a2.ts', 'a10.ts']], 'z.ts']],
    'A.md',
    'b.ts',
  ])
  expect(buildTree([])).toEqual([])
})

test('pastas que contêm o arquivo', () => {
  expect(parents('src/ui/a.ts')).toEqual(['src', 'src/ui'])
  expect(parents('a.ts')).toEqual([])
})

test('busca por nome exige todos os termos e prefere o nome do arquivo', () => {
  const files = ['app/button/index.ts', 'src/ui/Button.tsx', 'src/app.ts']
  expect(findFiles(files, 'button')).toEqual(['src/ui/Button.tsx', 'app/button/index.ts'])
  expect(findFiles(files, 'ui BUTTON')).toEqual(['src/ui/Button.tsx'])
  expect(findFiles(files, 'nada')).toEqual([])
})

test('acha só o README da raiz', () => {
  expect(findReadme(['docs/README.md', 'readme.md'])).toBe('readme.md')
  expect(findReadme(['docs/README.md'])).toBeUndefined()
})
