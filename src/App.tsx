import { LayoutGrid, List, Plus, RefreshCw, ScanSearch, Search, TriangleAlert } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Kbd } from '@/components/ui/kbd'
import { Spinner } from '@/components/ui/spinner'
import { Toaster } from '@/components/ui/toast'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { CodeScreen, type Start } from './CodeScreen'
import * as ipc from './ipc'
import { NewProjectScreen } from './NewProjectScreen'
import { OptionsMenu } from './OptionsMenu'
import { type Item, type OpenTarget, showError } from './ProjectItem'
import { ProjectList, type View } from './ProjectList'
import { FILTERS, type Filter, matches, type Project, select } from './projects'
import { SearchScreen } from './SearchScreen'
import { useSavedList } from './saved'
import { TitleBar } from './TitleBar'

const VIEWS = [
  { id: 'list', label: 'Ver em lista', Icon: List },
  { id: 'grid', label: 'Ver em quadros', Icon: LayoutGrid },
]
/** De quanto em quanto tempo procura scripts rodando, só com o app em uso. */
const RUNNING_EVERY = 5000

export function App() {
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [loadError, setLoadError] = useState('')
  /** pastas da lista que não abriram */
  const [rootErrors, setRootErrors] = useState<string[]>([])
  const [running, setRunning] = useState<ipc.Running[]>([])
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [view, setView] = useState<View>(() => (localStorage.getItem('view') === 'grid' ? 'grid' : 'list'))
  const [pinned, togglePinned] = useSavedList('pinned')
  const [hidden, toggleHidden] = useSavedList('hidden')
  const [showHidden, setShowHidden] = useState(false)
  /** busca em todos os projetos aberta */
  const [searching, setSearching] = useState(false)
  /** tela de projeto novo aberta */
  const [creating, setCreating] = useState(false)
  /** projeto aberto no leitor de código, por cima da lista ou da busca */
  const [viewing, setViewing] = useState<{ project: Project; start?: Start } | null>(null)
  const closeCode = useCallback(() => setViewing(null), [])
  const closeSearch = useCallback(() => setSearching(false), [])
  const closeNew = useCallback(() => setCreating(false), [])
  const atHome = !viewing && !searching && !creating
  const search = useRef<HTMLInputElement>(null)
  const busy = useRef(false)
  /** pediram outra leitura no meio de uma: o que está sendo lido pode já ter mudado */
  const again = useRef(false)

  const load = useCallback(async () => {
    again.current = busy.current
    if (busy.current) return
    busy.current = true
    setLoading(true)
    do {
      again.current = false
      try {
        const list = await ipc.listProjects()
        setProjects(list.projects)
        setRootErrors(list.errors)
        setLoadError('')
      } catch (e) {
        setLoadError(String(e))
      }
    } while (again.current)
    busy.current = false
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [load])

  /** onde estava o foco em cada tela coberta, para devolver ao voltar */
  const focusBehind = useRef<HTMLElement[]>([])
  const cover = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) focusBehind.current.push(document.activeElement)
  }, [])
  const openSearch = useCallback(() => {
    cover()
    setSearching(true)
  }, [cover])
  const openNew = useCallback(() => {
    cover()
    setCreating(true)
  }, [cover])

  useEffect(() => {
    if (!atHome) return
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()
      if (e.ctrlKey && e.shiftKey && key === 'f') openSearch()
      else if (e.ctrlKey && key === 'n') openNew()
      else if (e.ctrlKey && ['f', 'k'].includes(key)) search.current?.select()
      else if (key === 'f5') load()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [atHome, load, openSearch, openNew])

  useEffect(() => {
    if (!atHome) return
    const check = () => {
      if (!document.hasFocus()) return
      // sem essa informação a lista continua útil: só não mostra o que está rodando
      ipc
        .runningScripts()
        .then((next) => setRunning((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next)), console.error)
    }
    check()
    const timer = setInterval(check, RUNNING_EVERY)
    window.addEventListener('focus', check)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', check)
    }
  }, [atHome])

  const depth = Number(!!viewing) + Number(searching) + Number(creating)
  const lastDepth = useRef(depth)
  useLayoutEffect(() => {
    if (depth < lastDepth.current) focusBehind.current.pop()?.focus()
    lastDepth.current = depth
  }, [depth])

  const openCode = (project: Project, start?: Start) => {
    cover()
    setViewing({ project, start })
  }
  const open = (project: Project, target: OpenTarget) => {
    if (target === 'view') openCode(project)
    else if (target === 'changes') openCode(project, { mode: 'changes' })
    else ipc.openProject(project.path, target).catch((e) => showError(project.name, e))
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

  const visible = projects?.filter((p) => showHidden || !hidden.includes(p.path)) ?? null
  const shown = visible && select(visible, query, filter, pinned)
  const itemOf = (project: Project): Item => ({
    project,
    running: running.filter((r) => r.path.toLowerCase() === project.path.toLowerCase()),
    pinned: pinned.includes(project.path),
    hidden: hidden.includes(project.path),
    onOpen: open,
    onPin: (p) => togglePinned(p.path),
    onHide: (p) => toggleHidden(p.path),
  })

  return (
    <TooltipProvider delay={400}>
      <Toaster>
        <div className="flex h-full flex-col">
          <TitleBar
            title={
              viewing?.project.name ??
              (searching ? 'Buscar em todos os projetos' : creating ? 'Novo projeto' : 'Projetos')
            }
            onBack={viewing ? closeCode : searching ? closeSearch : creating ? closeNew : undefined}
          >
            {atHome && (
              <>
                <Tooltip>
                  <TooltipTrigger
                    render={<Button variant="ghost" size="icon" onClick={openNew} aria-label="Novo projeto" />}
                  >
                    <Plus />
                  </TooltipTrigger>
                  <TooltipContent>
                    Novo projeto <Kbd>Ctrl N</Kbd>
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={openSearch}
                        aria-label="Buscar em todos os projetos"
                      />
                    }
                  >
                    <ScanSearch />
                  </TooltipTrigger>
                  <TooltipContent>
                    Buscar em todos os projetos <Kbd>Ctrl Shift F</Kbd>
                  </TooltipContent>
                </Tooltip>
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
                <OptionsMenu
                  hiddenCount={projects?.filter((p) => hidden.includes(p.path)).length ?? 0}
                  showHidden={showHidden}
                  onShowHidden={setShowHidden}
                  onRootsChange={load}
                />
              </>
            )}
          </TitleBar>
          {/* as telas cobertas continuam montadas, para guardar a busca, a rolagem e o foco */}
          <div hidden={!atHome} className="flex min-h-0 flex-1 flex-col [&[hidden]]:hidden">
            <div className="flex items-center gap-3 border-b bg-card px-4 pt-1 pb-3">
              <InputGroup className="flex-1">
                <InputGroupAddon>
                  <Search aria-hidden />
                </InputGroupAddon>
                <InputGroupInput
                  ref={search}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setQuery('')
                    else if (e.key === 'ArrowDown') document.querySelector<HTMLElement>('[data-project]')?.focus()
                    else return
                    e.preventDefault()
                  }}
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
                      {visible ? visible.filter((p) => matches(p, f)).length : '–'}
                    </span>
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>

            {(loadError || rootErrors.length > 0) && projects && (
              <Alert variant="warning" className="mx-4 my-3 w-auto pr-36">
                <TriangleAlert />
                <AlertTitle>
                  {loadError ? 'Não deu para atualizar; a lista pode estar antiga.' : 'Uma pasta da lista não abriu.'}
                </AlertTitle>
                <AlertDescription>{loadError || rootErrors.join(' ')}</AlertDescription>
                <AlertAction>
                  <Button variant="outline" size="sm" onClick={load}>
                    Tentar de novo
                  </Button>
                </AlertAction>
              </Alert>
            )}
            <ProjectList
              shown={shown}
              anyProject={!!visible?.length}
              loadError={loadError}
              view={view}
              itemOf={itemOf}
              onReload={load}
              onClear={clear}
            />
          </div>
          {creating && <NewProjectScreen projects={projects ?? []} onBack={closeNew} />}
          {searching && (
            <div hidden={!!viewing} className="flex min-h-0 flex-1 flex-col [&[hidden]]:hidden">
              <SearchScreen
                projects={visible ?? []}
                active={!viewing}
                onBack={closeSearch}
                onOpen={(project, path, line) => openCode(project, { mode: 'file', path, line })}
              />
            </div>
          )}
          {viewing && (
            <CodeScreen
              project={viewing.project}
              start={viewing.start}
              onBack={closeCode}
              onVsCode={() => open(viewing.project, 'vscode')}
            />
          )}
        </div>
      </Toaster>
    </TooltipProvider>
  )
}
