/** Pasta quando tem `children`. */
export type TreeNode = { name: string; path: string; children?: TreeNode[] }

const byName = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

export function splitPath(path: string) {
  const cut = path.lastIndexOf('/')
  return { dir: path.slice(0, Math.max(cut, 0)), name: path.slice(cut + 1) }
}

/** Monta a árvore a partir dos caminhos com "/"; pastas antes de arquivos, por nome. */
export function buildTree(files: string[]) {
  const root: TreeNode[] = []
  const folders = new Map<string, TreeNode[]>([['', root]])
  const folder = (path: string): TreeNode[] => {
    const known = folders.get(path)
    if (known) return known
    const children: TreeNode[] = []
    folders.set(path, children)
    const { dir, name } = splitPath(path)
    folder(dir).push({ name, path, children })
    return children
  }
  for (const path of files) {
    const { dir, name } = splitPath(path)
    folder(dir).push({ name, path })
  }
  for (const nodes of folders.values()) {
    nodes.sort((a, b) => Number(!a.children) - Number(!b.children) || byName.compare(a.name, b.name))
  }
  return root
}

/** Pastas que contêm o arquivo, da raiz para dentro. */
export function parents(path: string) {
  const parts = path.split('/').slice(0, -1)
  return parts.map((_, i) => parts.slice(0, i + 1).join('/'))
}

/** Arquivos cujo caminho tem todos os termos; os que casam no próprio nome vêm antes. */
export function findFiles(files: string[], query: string) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  const all = (text: string) => terms.every((t) => text.toLowerCase().includes(t))
  const rank = (path: string) => Number(!all(splitPath(path).name))
  return files.filter(all).sort((a, b) => rank(a) - rank(b))
}

export const findReadme = (files: string[]) => files.find((f) => /^readme(\.\w+)?$/i.test(f))

/** Caminho no projeto para um link relativo do arquivo `from`; null se sair do projeto ou não for um caminho. */
export function resolveLink(from: string, href: string) {
  if (/^([a-z][a-z\d+.-]*:|\/\/|#|$)/i.test(href)) return null
  let clean = href.replace(/[?#].*$/, '')
  try {
    clean = decodeURIComponent(clean)
  } catch {
    // "%" solto no nome do arquivo: vale como está
  }
  const parts = clean.startsWith('/') ? [] : splitPath(from).dir.split('/').filter(Boolean)
  for (const part of clean.split('/')) {
    if (part === '..') {
      if (!parts.length) return null
      parts.pop()
    } else if (part && part !== '.') parts.push(part)
  }
  return parts.join('/') || null
}
