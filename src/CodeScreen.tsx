import { FileQuestion, Search, TriangleAlert } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Kbd } from '@/components/ui/kbd'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { CodeView } from './code/CodeView'
import { savedTheme, THEMES, type Theme } from './code/themes'
import { FileTree } from './FileTree'
import { buildTree, findFiles, findReadme, parents, splitPath } from './files'
import * as ipc from './ipc'

const MODES = { names: 'Nomes', content: 'Conteúdo' }
type Mode = keyof typeof MODES
const MAX_NAMES = 200

type Opened = { path: string; line?: number }
type OnOpen = (path: string, line?: number) => void

export function CodeScreen({ name, onBack, onVsCode }: { name: string; onBack: () => void; onVsCode: () => void }) {
  const [list, setList] = useState<ipc.FileList | null>(null)
  const [listError, setListError] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<Mode>('names')
  const [opened, setOpened] = useState<Opened | null>(null)
  /** muda para reler tudo do disco */
  const [version, setVersion] = useState(0)
  const search = useRef<HTMLInputElement>(null)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  const open: OnOpen = (path, line) => {
    setOpened({ path, line })
    setExpanded((old) => new Set([...old, ...parents(path)]))
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: version só força a releitura
  useEffect(() => {
    let active = true
    ipc.projectFiles(name).then(
      (next) => {
        if (!active) return
        setList(next)
        setListError('')
        const readme = findReadme(next.files)
        if (readme) setOpened((old) => old ?? { path: readme })
      },
      (e) => active && setListError(String(e)),
    )
    return () => {
      active = false
    }
  }, [name, version])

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

  const tree = useMemo(() => buildTree(list?.files ?? []), [list])
  const toggle = (path: string) =>
    setExpanded((old) => {
      const next = new Set(old)
      if (!next.delete(path)) next.add(path)
      return next
    })

  if (list && !list.files.length) {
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
              placeholder={mode === 'names' ? 'Buscar arquivo' : 'Buscar no código'}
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
            {(Object.keys(MODES) as Mode[]).map((m) => (
              <ToggleGroupItem key={m} value={m}>
                {MODES[m]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        {listError ? (
          <Notice title="Não deu para listar os arquivos" text={listError} action="Tentar de novo" onAction={reload} />
        ) : !list ? (
          <Loading label="Carregando arquivos" />
        ) : (
          <ScrollArea className="min-h-0 flex-1">
            {!query.trim() ? (
              <FileTree nodes={tree} expanded={expanded} selected={opened?.path} onToggle={toggle} onOpen={open} />
            ) : mode === 'names' ? (
              <NameResults files={list.files} query={query} selected={opened?.path} onOpen={open} />
            ) : (
              <ContentResults name={name} query={query.trim()} version={version} onOpen={open} />
            )}
            {list.truncated && <Hint>Projeto grande: só os primeiros {list.files.length} arquivos aparecem.</Hint>}
          </ScrollArea>
        )}
      </nav>
      {opened ? (
        <FilePane name={name} opened={opened} version={version} onRetry={reload} onVsCode={onVsCode} />
      ) : (
        <Notice title="Escolha um arquivo" text="Clique num arquivo à esquerda para ler o código." />
      )}
    </div>
  )
}

function FilePane(props: { name: string; opened: Opened; version: number; onRetry: () => void; onVsCode: () => void }) {
  const { name, opened, version, onRetry, onVsCode } = props
  // o arquivo anterior fica na tela até o novo chegar
  const [shown, setShown] = useState<{ path: string; content?: ipc.FileContent; error?: string } | null>(null)
  const [loading, setLoading] = useState(false)
  const [theme, setTheme] = useState(savedTheme)
  const { path } = opened

  // biome-ignore lint/correctness/useExhaustiveDependencies: version só força a releitura
  useEffect(() => {
    let active = true
    setLoading(true)
    ipc
      .readFile(name, path)
      .then(
        (content) => active && setShown({ path, content }),
        (e) => active && setShown({ path, error: String(e) }),
      )
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [name, path, version])

  const changeTheme = (next: Theme) => {
    setTheme(next)
    localStorage.setItem('code-theme', next)
  }

  const content = shown?.content
  return (
    <section aria-label={`Arquivo ${path}`} data-code-theme={theme} className="flex min-w-0 flex-1 flex-col">
      <div className="flex h-9 shrink-0 items-center gap-2 border-b pr-1 pl-4">
        <h2 className="truncate font-mono text-xs text-muted-foreground" title={path}>
          {path}
        </h2>
        {loading && shown && <Spinner />}
        <Select items={THEMES} value={theme} onValueChange={(next) => next && changeTheme(next)}>
          <SelectTrigger size="sm" className="ml-auto" aria-label="Tema do código" title="Tema do código">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end" alignItemWithTrigger={false}>
            <SelectGroup>
              {(Object.keys(THEMES) as Theme[]).map((id) => (
                <SelectItem key={id} value={id}>
                  {THEMES[id]}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
      {!shown ? (
        <Loading label="Carregando arquivo" />
      ) : shown.error ? (
        <Notice title="Não deu para ler o arquivo" text={shown.error} action="Tentar de novo" onAction={onRetry} />
      ) : content?.kind === 'text' ? (
        content.text ? (
          <div className="min-h-0 flex-1">
            <CodeView path={shown.path} text={content.text} line={shown.path === path ? opened.line : undefined} />
          </div>
        ) : (
          <Notice title="Arquivo vazio" text="Este arquivo não tem conteúdo." />
        )
      ) : (
        <Notice
          title={content?.kind === 'large' ? 'Arquivo grande demais' : 'Não dá para mostrar este arquivo'}
          text={content?.kind === 'large' ? 'Aqui só abrem arquivos de até 1 MB.' : 'Ele não é um arquivo de texto.'}
          action="Abrir projeto no VS Code"
          onAction={onVsCode}
        />
      )}
    </section>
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

function ContentResults(props: { name: string; query: string; version: number; onOpen: OnOpen }) {
  const { name, query, version, onOpen } = props
  const [result, setResult] = useState<ipc.SearchResult | null>(null)
  const [error, setError] = useState('')
  const short = query.length < 2

  // biome-ignore lint/correctness/useExhaustiveDependencies: version só força a releitura
  useEffect(() => {
    if (short) return
    let active = true
    // espera a pessoa parar de digitar
    const timer = setTimeout(() => {
      ipc.searchCode(name, query).then(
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
  }, [name, query, short, version])

  if (short) return <Hint>Escreva pelo menos 2 letras.</Hint>
  if (error) return <Hint>Não deu para buscar: {error}</Hint>
  if (!result) return <Loading label="Buscando" />
  if (!result.matches.length) return <Hint>Nada encontrado no código.</Hint>
  return (
    <>
      <ul>
        {result.matches.map((m, i) => (
          <li key={`${m.path}:${m.line}`}>
            {m.path !== result.matches[i - 1]?.path && (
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
      {result.truncated && <Hint>Há mais resultados. Escreva mais para filtrar.</Hint>}
    </>
  )
}

function Result(props: { current?: boolean; title: string; onClick: () => void; children: ReactNode }) {
  return (
    <Button
      variant={props.current ? 'secondary' : 'ghost'}
      className="h-auto w-full flex-col items-start gap-0 rounded-none px-3 py-1 text-left font-normal focus-visible:ring-inset"
      aria-current={props.current || undefined}
      title={props.title}
      onClick={props.onClick}
    >
      {props.children}
    </Button>
  )
}

const Hint = ({ children }: { children: ReactNode }) => (
  <p role="status" className="p-3 text-xs wrap-anywhere text-muted-foreground">
    {children}
  </p>
)

function Loading({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-3 p-3">
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-1/3" />
    </div>
  )
}

function Notice(props: { title: string; text: string; action?: string; onAction?: () => void }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">{props.action ? <TriangleAlert /> : <FileQuestion />}</EmptyMedia>
        <EmptyTitle>{props.title}</EmptyTitle>
        <EmptyDescription className="wrap-anywhere">{props.text}</EmptyDescription>
      </EmptyHeader>
      {props.action && (
        <EmptyContent>
          <Button onClick={props.onAction}>{props.action}</Button>
        </EmptyContent>
      )}
    </Empty>
  )
}
