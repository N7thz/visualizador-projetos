import { cn } from '@/lib/utils'
import type { Opened } from './CodeScreen'
import { splitPath } from './files'
import type { Change, Changes } from './ipc'
import { Hint, Result } from './pieces'
import { ago } from './projects'

const KINDS: Record<Change['kind'], [label: string, color: string]> = {
  untracked: ['novo', 'text-(--code-string)'],
  added: ['novo', 'text-(--code-string)'],
  modified: ['alterado', 'text-warning'],
  renamed: ['renomeado', 'text-warning'],
  deleted: ['apagado', 'text-destructive'],
  conflict: ['conflito', 'text-destructive'],
}

/** Arquivo que ainda não está no git não tem diff: abre inteiro. */
const openChange = ({ path, kind }: Change): Opened =>
  kind === 'untracked' ? { kind: 'file', path } : { kind: 'change', path, deleted: kind === 'deleted' }

export function firstChange({ files, commits }: Changes): Opened | null {
  if (files[0]) return openChange(files[0])
  return commits[0] ? { kind: 'commit', ...commits[0] } : null
}

type Props = { changes: Changes; query: string; opened: Opened | null; onOpen: (opened: Opened) => void }

export function ChangesList({ changes, query, opened, onOpen }: Props) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  const fits = (text: string) => terms.every((t) => text.toLowerCase().includes(t))
  const files = changes.files.filter((f) => fits(f.path))
  const commits = changes.commits.filter((c) => fits(c.subject))
  if (!files.length && !commits.length) {
    return <Hint>{terms.length ? 'Nenhuma alteração com esse texto.' : 'Tudo commitado e enviado.'}</Hint>
  }
  return (
    <>
      {files.length > 0 && (
        <section aria-label="Arquivos alterados">
          <Title text="Arquivos alterados" count={files.length} />
          <ul>
            {files.map((change) => {
              const { dir, name } = splitPath(change.path)
              const [label, color] = KINDS[change.kind]
              const current = opened?.kind !== 'commit' && opened?.path === change.path
              return (
                <li key={change.path}>
                  <Result current={current} title={change.path} onClick={() => onOpen(openChange(change))}>
                    <span className="flex w-full items-baseline gap-2">
                      <span className="flex-1 truncate">{name}</span>
                      <span className={cn('text-xs', color)}>{label}</span>
                    </span>
                    {dir && <span className="w-full truncate text-xs text-muted-foreground">{dir}</span>}
                  </Result>
                </li>
              )
            })}
          </ul>
          {changes.truncated && <Hint>Há mais arquivos do que cabe aqui.</Hint>}
        </section>
      )}
      {commits.length > 0 && (
        <section aria-label="Commits sem push">
          <Title text="Commits sem push" count={commits.length} />
          <ul>
            {commits.map((c) => (
              <li key={c.hash}>
                <Result
                  current={opened?.kind === 'commit' && opened.hash === c.hash}
                  title={c.subject}
                  onClick={() => onOpen({ kind: 'commit', ...c })}
                >
                  <span className="w-full truncate">{c.subject}</span>
                  <span className="text-xs text-muted-foreground">
                    <span className="font-mono">{c.hash.slice(0, 7)}</span> · {ago(c.time)}
                  </span>
                </Result>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

const Title = ({ text, count }: { text: string; count: number }) => (
  <h2 className="px-3 pt-3 pb-1 text-xs text-muted-foreground">
    {text} <span className="tabular-nums">{count}</span>
  </h2>
)
