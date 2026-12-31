import { Folder, LayoutGrid, List, RefreshCw, Search, TriangleAlert } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Kbd } from '@/components/ui/kbd'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Toaster } from '@/components/ui/toast'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { CodeScreen } from './CodeScreen'
import * as ipc from './ipc'
import { type OpenTarget, ProjectCard, ProjectRow, showError } from './ProjectItem'
import { FILTERS, type Filter, matches, type Project, select } from './projects'
import { TitleBar } from './TitleBar'

type View = 'list' | 'grid'
const VIEWS = [
  { id: 'list', label: 'Ver em lista', Icon: List },
  { id: 'grid', label: 'Ver em quadros', Icon: LayoutGrid },
]
const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3 p-4'

const COLUMNS = [
  ['Projeto', 'w-[18%] pl-4'],
  ['Stack', 'w-[12%]'],
  ['Branch', 'w-[14%]'],
  ['Pendências', 'w-52'],
  ['Último commit', ''],
  ['Abrir', 'w-40 pr-4'],
]

export function App() {
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [view, setView] = useState<View>(() => (localStorage.getItem('view') === 'grid' ? 'grid' : 'list'))
  /** projeto aberto no leitor de código */
  const [viewing, setViewing] = useState<string | null>(null)
  const back = useCallback(() => setViewing(null), [])
  const search = useRef<HTMLInputElement>(null)
  const busy = useRef(false)

  const load = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    setLoading(true)
    try {
      setProjects(await ipc.listProjects())
      setLoadError('')
    } catch (e) {
      setLoadError(String(e))
    }
    busy.current = false
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
    const onKey = (e: KeyboardEvent) => {
      const find = e.ctrlKey && ['f', 'k'].includes(e.key.toLowerCase())
      if (!find && e.key !== 'F5') return
      e.preventDefault()
      if (find) search.current?.select()
      else load()
    }
    window.addEventListener('focus', load)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('focus', load)
      window.removeEventListener('keydown', onKey)
    }
  }, [load])

  const open = (name: string, target: OpenTarget) => {
    if (target === 'view') setViewing(name)
    else ipc.openProject(name, target).catch((e) => showError(name, e))
  }
  const openRoot = () => {
    ipc.openRoot().catch((e) => showError('D:\\estudos', e))
  }
  const changeView = (next: View) => {
    setView(next)
    localStorage.setItem('view', next)
  }
  const clear = () => {
    setQuery('')
    setFilter('all')
    search.current?.focus()
  }

  if (viewing) {
    return (
      <TooltipProvider delay={400}>
        <Toaster>
          <div className="flex h-full flex-col">
            <TitleBar title={viewing} onBack={back} />
            <CodeScreen name={viewing} onBack={back} onVsCode={() => open(viewing, 'vscode')} />
          </div>
        </Toaster>
      </TooltipProvider>
    )
  }

  const shown = projects && select(projects, query, filter)

  return (
    <TooltipProvider delay={400}>
      <Toaster>
        <div className="flex h-full flex-col">
          <TitleBar title="Projetos">
            <ToggleGroup
              aria-label="Modo de visualização"
              spacing={1}
              value={[view]}
              onValueChange={([next]) => next && changeView(next as View)}
            >
              {VIEWS.map(({ id, label, Icon }) => (
                <Tooltip key={id}>
                  <TooltipTrigger render={<ToggleGroupItem value={id} aria-label={label} />}>
                    <Icon />
                  </TooltipTrigger>
                  <TooltipContent>{label}</TooltipContent>
                </Tooltip>
              ))}
            </ToggleGroup>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button variant="ghost" size="icon" onClick={load} aria-label="Atualizar" aria-busy={loading} />
                }
              >
                {loading ? <Spinner /> : <RefreshCw />}
              </TooltipTrigger>
              <TooltipContent>
                Atualizar <Kbd>F5</Kbd>
              </TooltipContent>
            </Tooltip>
          </TitleBar>
          <div className="flex items-center gap-3 border-b bg-card px-4 pt-1 pb-3">
            <InputGroup className="flex-1">
              <InputGroupAddon>
                <Search aria-hidden />
              </InputGroupAddon>
              <InputGroupInput
                ref={search}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
                placeholder="Nome, stack ou branch"
                aria-label="Buscar projetos"
                spellCheck={false}
              />
              <InputGroupAddon align="inline-end">
                <Kbd>Ctrl K</Kbd>
              </InputGroupAddon>
            </InputGroup>
            <ToggleGroup
              aria-label="Filtrar projetos"
              spacing={1}
              value={[filter]}
              // clicar no filtro ativo devolve lista vazia: ele continua ativo
              onValueChange={([next]) => next && setFilter(next as Filter)}
            >
              {(Object.keys(FILTERS) as Filter[]).map((f) => (
                <ToggleGroupItem key={f} value={f}>
                  {FILTERS[f]}
                  <span className="text-muted-foreground tabular-nums">
                    {projects ? projects.filter((p) => matches(p, f)).length : '–'}
                  </span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          {loadError && projects && (
            <Alert variant="warning" className="mx-4 my-3 w-auto pr-36">
              <TriangleAlert />
              <AlertTitle>Não deu para atualizar; a lista pode estar antiga.</AlertTitle>
              <AlertDescription>{loadError}</AlertDescription>
              <AlertAction>
                <Button variant="outline" size="sm" onClick={load}>
                  Tentar de novo
                </Button>
              </AlertAction>
            </Alert>
          )}

          <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {shown?.length ? (
              <ScrollArea className="min-h-0 flex-1">
                {view === 'grid' ? (
                  <ul className={GRID}>
                    {shown.map((p) => (
                      <li key={p.name} className="min-w-0">
                        <ProjectCard project={p} onOpen={open} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  // isolate: o cabeçalho fixo não pode cobrir a barra de rolagem
                  <Table className="isolate table-fixed">
                    <TableHeader>
                      <TableRow>
                        {COLUMNS.map(([label, className]) => (
                          <TableHead
                            key={label}
                            // a borda da linha não acompanha o cabeçalho fixo; a sombra interna faz o papel dela
                            className={cn(
                              'sticky top-0 z-10 h-8 bg-background inset-shadow-[0_-1px_var(--border)]',
                              className,
                            )}
                          >
                            <span className="text-xs text-muted-foreground">{label}</span>
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {shown.map((p) => (
                        <ProjectRow key={p.name} project={p} onOpen={open} />
                      ))}
                    </TableBody>
                  </Table>
                )}
              </ScrollArea>
            ) : shown ? (
              projects?.length ? (
                <Message
                  title="Nada encontrado"
                  text="Nenhum projeto combina com a busca e o filtro."
                  action="Limpar busca e filtro"
                  onAction={clear}
                />
              ) : (
                <Message
                  title="Nenhum projeto"
                  text="A pasta D:\estudos está vazia."
                  action="Abrir pasta"
                  onAction={openRoot}
                />
              )
            ) : loadError ? (
              <Message title="Não deu para ler os projetos" text={loadError} action="Tentar de novo" onAction={load} />
            ) : (
              <div className={view === 'grid' ? GRID : 'pt-8'} role="status" aria-label="Carregando projetos">
                {Array.from({ length: 12 }, (_, i) =>
                  view === 'grid' ? (
                    // biome-ignore lint/suspicious/noArrayIndexKey: quadros iguais, sem identidade própria
                    <Skeleton key={i} className="h-78 rounded-xl" />
                  ) : (
                    // biome-ignore lint/suspicious/noArrayIndexKey: linhas iguais, sem identidade própria
                    <div key={i} className="flex h-11 items-center border-b px-4">
                      <Skeleton className="h-4 w-full" />
                    </div>
                  ),
                )}
              </div>
            )}
          </main>
        </div>
      </Toaster>
    </TooltipProvider>
  )
}

function Message(props: { title: string; text: string; action: string; onAction: () => void }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Folder />
        </EmptyMedia>
        <EmptyTitle>{props.title}</EmptyTitle>
        <EmptyDescription>{props.text}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button onClick={props.onAction}>{props.action}</Button>
      </EmptyContent>
    </Empty>
  )
}
