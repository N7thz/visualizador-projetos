export type Git = {
  branch: string | null
  dirty: number
  unpushed: number
  has_remote: boolean
  url: string | null
  last_commit: { time: number; subject: string } | null
}
export type Script = { name: string; command: string }
export type Project = {
  name: string
  path: string
  stack: string[]
  scripts: Script[]
  git: { Ok: Git } | { Err: string } | null
}

export const FILTERS = { all: 'Todos', pending: 'Pendentes', noRemote: 'Sem remoto', noGit: 'Sem git' }
export type Filter = keyof typeof FILTERS

export const gitOf = (p: Project) => (p.git && 'Ok' in p.git ? p.git.Ok : null)
export const gitError = (p: Project) => (p.git && 'Err' in p.git ? p.git.Err : null)

export function matches(p: Project, filter: Filter) {
  const git = gitOf(p)
  if (filter === 'pending') return !!git && (git.dirty > 0 || (git.has_remote && git.unpushed > 0))
  if (filter === 'noRemote') return !!git && !git.has_remote
  if (filter === 'noGit') return !p.git
  return true
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Todos os termos precisam aparecer no nome, na stack ou na branch; fixados primeiro, depois os mais recentes. */
export function select(projects: Project[], query: string, filter: Filter, pinned: string[] = []) {
  const terms = plain(query).split(/\s+/).filter(Boolean)
  const fixed = (p: Project) => Number(pinned.includes(p.path))
  const time = (p: Project) => gitOf(p)?.last_commit?.time ?? 0
  return projects
    .filter((p) => {
      const text = plain([p.name, ...p.stack, gitOf(p)?.branch ?? ''].join(' '))
      return matches(p, filter) && terms.every((t) => text.includes(t))
    })
    .sort((a, b) => fixed(b) - fixed(a) || time(b) - time(a) || a.name.localeCompare(b.name, 'pt-BR'))
}

const RISKY =
  /(?<![a-z])(migrat\w*|deploy\w*|publish\w*|release|reset|push|drop|seed|truncate|destroy|delete|rollback)(?![a-z])/i

/** Script que pode mexer em banco, servidor ou publicação: pede confirmação antes de rodar. */
export const isRisky = (s: Script) => RISKY.test(s.name) || RISKY.test(s.command)

export function pendingText(git: Git) {
  const parts = []
  if (git.dirty) parts.push(git.dirty === 1 ? '1 alteração' : `${git.dirty} alterações`)
  if (!git.has_remote) parts.push('sem remoto')
  else if (git.unpushed) parts.push(`${git.unpushed} sem push`)
  const text = parts.join(' · ') || 'em dia'
  return text[0].toUpperCase() + text.slice(1)
}

const relative = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' })
const UNITS = [
  ['year', 31536000],
  ['month', 2592000],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
] as const

export function ago(time: number, now = Date.now() / 1000) {
  const seconds = Math.max(0, now - time)
  const unit = UNITS.find(([, size]) => seconds >= size)
  return unit ? relative.format(-Math.floor(seconds / unit[1]), unit[0]) : 'agora'
}
