import { Search } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Kbd } from '@/components/ui/kbd'
import { ScrollArea } from '@/components/ui/scroll-area'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { ChangesList, firstChange } from './ChangesList'
import { DiffPane, FilePane } from './FilePane'
import { FileTree } from './FileTree'
import { buildTree, findFiles, findReadme, parents, splitPath } from './files'
import * as ipc from './ipc'
import { Hint, Loading, Notice, Result } from './pieces'
import type { Project } from './projects'

const MODES = { names: 'Nomes', content: 'Conteúdo', changes: 'Alterações' }
const PLACEHOLDERS = { names: 'Buscar arquivo', content: 'Buscar no código', changes: 'Filtrar alterações' }
type Mode = keyof typeof MODES
const MAX_NAMES = 200

/** O que aparece à direita: um arquivo, o diff dele ou o de um commit. */
export type Opened =
  | { kind: 'file'; path: string; line?: number }
  | { kind: 'change'; path: string; deleted: boolean }
  | { kind: 'commit'; hash: string; subject: string }
type OnOpen = (path: string, line?: number) => void

/** Por onde o leitor começa; sem nada, pelo README. */
export type Start = { mode: 'changes' } | { mode: 'file'; path: string; line: number }

type Props = { project: Project; start?: Start; onBack: () => void; onVsCode: () => void }

export function CodeScreen({ project, start, onBack, onVsCode }: Props) {
  const { name, path: id } = project
  const [list, setList] = useState<ipc.FileList | null>(null)
  const [listError, setListError] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(start?.mode === 'file' ? parents(start.path) : []),
  )
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<Mode>(start?.mode === 'changes' ? 'changes' : 'names')
  const [opened, setOpened] = useState<Opened | null>(
    start?.mode === 'file' ? { kind: 'file', path: start.path, line: start.line } : null,
  )
  const [changes, setChanges] = useState<ipc.Changes | null>(null)
  const [changesError, setChangesError] = useState('')
  /** muda para reler tudo do disco */
  const [version, setVersion] = useState(0)
  const search = useRef<HTMLInputElement>(null)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  const open: OnOpen = (path, line) => {
    setOpened({ kind: 'file', path, line })
    setExpanded((old) => new Set([...old, ...parents(path)]))
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: version só força a releitura
  useEffect(() => {
    let active = true
    ipc.projectFiles(id).then(
      (next) => {
        if (!active) return
        setList(next)
        setListError('')
        const readme = findReadme(next.files)
        if (readme && start?.mode !== 'changes') setOpened((old) => old ?? { kind: 'file', path: readme })
      },
      (e) => active && setListError(String(e)),
    )
    return () => {
      active = false
    }
  }, [id, version])

  const showChanges = mode === 'changes'
  // biome-ignore lint/correctness/useExhaustiveDependencies: version só força a releitura
  useEffect(() => {
    if (!showChanges) return
    let active = true
    ipc.projectChanges(id).then(
      (next) => {
        if (!active) return
        setChanges(next)
        setChangesError('')
        setOpened((old) => old ?? firstChange(next))
      },
      (e) => active && setChangesError(String(e)),
    )
    return () => {
      active = false
    }
  }, [id, version, showChanges])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) onBack()
      else if (e.key === 'F5') reload()
      else if (e.ctrlKey && ['f', 'k'].includes(e.key.toLowerCase())) search.current?.select()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBack, reload])

  const selected = opened?.kind === 'file' ? opened.path : undefined
  const tree = useMemo(() => buildTree(list?.files ?? []), [list])
  const toggle = (path: string) =>
    setExpanded((old) => {
      const next = new Set(old)
      if (!next.delete(path)) next.add(path)
      return next
    })

  if (list && !list.files.length && !showChanges) {
    return <Notice title="Nenhum arquivo" text={`Não há arquivos em ${name}.`} action="Voltar" onAction={onBack} />
  }
  return (
    <div className="flex min-h-0 flex-1 border-t">
      <nav aria-label="Arquivos do projeto" className="flex w-72 shrink-0 flex-col border-r bg-card">
        <div className="flex flex-col gap-2 border-b p-2">
          <InputGroup>
            <InputGroupAddon>
              <Search aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              ref={search}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Escape' || !query) return
                e.preventDefault()
                setQuery('')
              }}
              placeholder={PLACEHOLDERS[mode]}
              aria-label="Buscar no projeto"
              spellCheck={false}
            />
            <InputGroupAddon align="inline-end">
              <Kbd>Ctrl K</Kbd>
            </InputGroupAddon>
          </InputGroup>
          <ToggleGroup
            aria-label="Onde buscar"
            size="sm"
            spacing={1}
            value={[mode]}
            onValueChange={([next]) => next && setMode(next as Mode)}
          >
            {(Object.keys(MODES) as Mode[])
              .filter((m) => m !== 'changes' || project.git)
              .map((m) => (
                <ToggleGroupItem key={m} value={m}>
                  {MODES[m]}
                </ToggleGroupItem>
              ))}
          </ToggleGroup>
        </div>
        {showChanges ? (
          changesError ? (
            <Notice
              title="Não deu para ver as alterações"
              text={changesError}
              action="Tentar de novo"
              onAction={reload}
            />
          ) : !changes ? (
            <Loading label="Carregando alterações" />
          ) : (
            <ScrollArea className="min-h-0 flex-1">
              <ChangesList changes={changes} query={query} opened={opened} onOpen={setOpened} />
            </ScrollArea>
          )
        ) : listError ? (
          <Notice title="Não deu para listar os arquivos" text={listError} action="Tentar de novo" onAction={reload} />
        ) : !list ? (
          <Loading label="Carregando arquivos" />
        ) : (
          <ScrollArea className="min-h-0 flex-1">
            {!query.trim() ? (
              <FileTree nodes={tree} expanded={expanded} selected={selected} onToggle={toggle} onOpen={open} />
            ) : mode === 'names' ? (
              <NameResults files={list.files} query={query} selected={selected} onOpen={open} />
            ) : (
              <ContentResults project={id} query={query.trim()} version={version} onOpen={open} />
            )}
            {list.truncated && <Hint>Projeto grande: só os primeiros {list.files.length} arquivos aparecem.</Hint>}
          </ScrollArea>
        )}
      </nav>
      {opened?.kind === 'file' ? (
        <FilePane project={id} opened={opened} version={version} onRetry={reload} onVsCode={onVsCode} onOpen={open} />
      ) : opened ? (
        <DiffPane project={id} opened={opened} version={version} onRetry={reload} onOpenFile={open} />
      ) : (
        <Notice
          title={showChanges ? 'Nada para comparar' : 'Escolha um arquivo'}
          text={
            showChanges ? 'As alterações do projeto aparecem aqui.' : 'Clique num arquivo à esquerda para ler o código.'
          }
        />
      )}
    </div>
  )
}

function NameResults(props: { files: string[]; query: string; selected?: string; onOpen: OnOpen }) {
  const found = useMemo(() => findFiles(props.files, props.query), [props.files, props.query])
  if (!found.length) return <Hint>Nenhum arquivo com esse nome.</Hint>
  return (
    <>
      <ul>
        {found.slice(0, MAX_NAMES).map((path) => {
          const { dir, name } = splitPath(path)
          return (
            <li key={path}>
              <Result current={path === props.selected} title={path} onClick={() => props.onOpen(path)}>
                <span className="w-full truncate">{name}</span>
                {dir && <span className="w-full truncate text-xs text-muted-foreground">{dir}</span>}
              </Result>
            </li>
          )
        })}
      </ul>
      {found.length > MAX_NAMES && (
        <Hint>
          Mostrando {MAX_NAMES} de {found.length}. Escreva mais para filtrar.
        </Hint>
      )}
    </>
  )
}

function ContentResults(props: { project: string; query: string; version: number; onOpen: OnOpen }) {
  const { project, query, version, onOpen } = props
  const [result, setResult] = useState<ipc.SearchResult | null>(null)
  const [error, setError] = useState('')
  const short = query.length < 2

  // biome-ignore lint/correctness/useExhaustiveDependencies: version só força a releitura
  useEffect(() => {
    if (short) return
    let active = true
    // espera a pessoa parar de digitar
    const timer = setTimeout(() => {
      ipc.searchCode(project, query).then(
        (next) => {
          if (!active) return
          setResult(next)
          setError('')
        },
        (e) => active && setError(String(e)),
      )
    }, 250)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [project, query, short, version])

  if (short) return <Hint>Escreva pelo menos 2 letras.</Hint>
  if (error) return <Hint>Não deu para buscar: {error}</Hint>
  if (!result) return <Loading label="Buscando" />
  if (!result.matches.length) return <Hint>Nada encontrado no código.</Hint>
  return (
    <>
      <MatchList matches={result.matches} onOpen={onOpen} />
      {result.truncated && <Hint>Há mais resultados. Escreva mais para filtrar.</Hint>}
    </>
  )
}

/** Linhas encontradas, com o caminho do arquivo antes do primeiro resultado dele. */
export function MatchList({ matches, onOpen }: { matches: ipc.Match[]; onOpen: OnOpen }) {
  return (
    <ul>
      {matches.map((m, i) => (
        <li key={`${m.path}:${m.line}`}>
          {m.path !== matches[i - 1]?.path && (
            <div className="truncate px-3 pt-3 pb-1 text-xs text-muted-foreground" title={m.path}>
              {m.path}
            </div>
          )}
          <Result title={`${m.path}:${m.line}`} onClick={() => onOpen(m.path, m.line)}>
            <span className="w-full truncate font-mono text-xs">
              <span className="text-muted-foreground">{m.line}</span> {m.text}
            </span>
          </Result>
        </li>
      ))}
    </ul>
  )
}
