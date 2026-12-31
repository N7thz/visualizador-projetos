import {
  Code,
  EllipsisVertical,
  ExternalLink,
  Eye,
  EyeOff,
  Folder,
  ImagePlus,
  Pin,
  PinOff,
  SquareTerminal,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Kbd } from '@/components/ui/kbd'
import { TableCell, TableHead, TableRow } from '@/components/ui/table'
import { toast } from '@/components/ui/toast'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import * as ipc from './ipc'
import { ago, gitError, gitOf, matches, type Project, pendingText } from './projects'
import { ScriptsMenu } from './ScriptsMenu'
import { useImage } from './useImage'

/** `view` é o leitor de código do próprio app; `changes`, o mesmo leitor nas alterações. */
export type OpenTarget = ipc.Target | 'view' | 'changes'

const TARGETS: { id: OpenTarget; label: string; Icon: typeof Code; shortcut?: string }[] = [
  { id: 'view', label: 'Ver código', Icon: Code, shortcut: 'Enter' },
  { id: 'termo', label: 'Abrir no Termo', Icon: SquareTerminal, shortcut: 'T' },
  { id: 'explorer', label: 'Abrir a pasta', Icon: Folder },
  { id: 'remote', label: 'Abrir o repositório no navegador', Icon: ExternalLink },
]

export const showError = (title: string, error: unknown) =>
  toast.add({ title, description: String(error), type: 'error', priority: 'high', timeout: 10000 })

export type Item = {
  project: Project
  running: ipc.Running[]
  pinned: boolean
  hidden: boolean
  onOpen: (project: Project, target: OpenTarget) => void
  onPin: (project: Project) => void
  onHide: (project: Project) => void
}
/** Marca do item para a navegação por teclado, e o foco dele. */
type Focus = { 'data-project': string; tabIndex: number }

const FOCUS = 'outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring'

/** Projeto como linha da lista. */
export function ProjectRow({ focus, ...item }: Item & { focus: Focus }) {
  const p = item.project
  return (
    <TableRow {...focus} className={cn('h-11', FOCUS)}>
      <TableHead scope="row" className="truncate pl-4" title={p.path}>
        <Name {...item} />
      </TableHead>
      <TableCell className="truncate text-muted-foreground" title={p.stack.join(', ')}>
        {p.stack.join(', ') || '–'}
      </TableCell>
      <TableCell>
        <Branch project={p} />
      </TableCell>
      <TableCell>
        <State {...item} />
      </TableCell>
      <TableCell>
        <LastCommit project={p} />
      </TableCell>
      <TableCell className="py-0 pr-4">
        <OpenButtons {...item} />
      </TableCell>
    </TableRow>
  )
}

/** Projeto como quadro da grade. */
export function ProjectCard({ focus, ...item }: Item & { focus: Focus }) {
  const p = item.project
  return (
    <Card {...focus} size="sm" className={cn('h-full pt-0', FOCUS)}>
      <Preview project={p} />
      <CardHeader className="grid-cols-[auto_1fr] gap-x-3">
        <ProjectIcon path={p.path} />
        <CardTitle className="min-w-0">
          <h2 className="truncate" title={p.path}>
            <Name {...item} />
          </h2>
        </CardTitle>
        <CardDescription className="truncate" title={p.stack.join(', ')}>
          {p.stack.join(', ') || 'Stack não identificada'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        <State {...item} />
        {gitOf(p) && <Branch project={p} />}
        {p.git && <LastCommit project={p} />}
      </CardContent>
      <CardFooter className="mt-auto py-1">
        <OpenButtons {...item} />
      </CardFooter>
    </Card>
  )
}

function Name({ project, pinned, hidden }: Item) {
  return (
    <>
      {pinned && (
        <Pin role="img" aria-label="Fixado" className="mr-1.5 inline size-3 fill-current text-muted-foreground" />
      )}
      {hidden && <EyeOff role="img" aria-label="Oculto" className="mr-1.5 inline size-3 text-muted-foreground" />}
      {project.name}
    </>
  )
}

function ProjectIcon({ path }: { path: string }) {
  const { url, fail } = useImage(() => ipc.projectImage(path, 'icon'), path)
  return (
    <div className="row-span-2 flex size-9 items-center justify-center self-center text-muted-foreground">
      {url ? <img src={url} alt="" className="size-full rounded-md object-contain" onError={fail} /> : <Folder />}
    </div>
  )
}

function Preview({ project: { name, path } }: { project: Project }) {
  const [version, setVersion] = useState(0)
  const { url, fail } = useImage(() => ipc.projectImage(path, 'preview'), `${version}:${path}`)
  const reload = () => setVersion((v) => v + 1)
  const pick = () =>
    ipc
      .pickPreview(path)
      .then((changed) => changed && reload())
      .catch((e) => showError(name, e))
  const remove = () =>
    ipc
      .removePreview(path)
      .then(reload)
      .catch((e) => showError(name, e))
  return (
    <div className="group/preview relative h-32 border-b">
      <Button
        variant="ghost"
        className="size-full rounded-none border-0 p-0 text-muted-foreground focus-visible:ring-inset"
        aria-label={`${url ? 'Trocar' : 'Escolher'} imagem: ${name}`}
        title={url ? 'Trocar imagem' : undefined}
        onClick={pick}
      >
        {url ? (
          <img src={url} alt="" className="size-full object-cover object-top" onError={fail} />
        ) : (
          <>
            <ImagePlus data-icon="inline-start" />
            Escolher imagem
          </>
        )}
      </Button>
      {url && (
        <Button
          variant="secondary"
          size="icon-sm"
          className="absolute top-2 right-2 opacity-0 group-hover/preview:opacity-100 focus-visible:opacity-100"
          aria-label={`Remover imagem: ${name}`}
          title="Remover imagem"
          onClick={remove}
        >
          <X />
        </Button>
      )}
    </div>
  )
}

function State({ project: p, onOpen }: Item) {
  const git = gitOf(p)
  const error = gitError(p)
  const text = git ? pendingText(git) : error ? 'Erro no git' : 'Sem git'
  const pending = matches(p, 'pending')
  if (git && (git.dirty || git.unpushed)) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className={cn(
          '-ml-2 max-w-full justify-start self-start px-2 text-sm font-normal text-muted-foreground',
          pending && 'text-warning hover:text-warning',
        )}
        title={`${text}: ver o que mudou`}
        aria-label={`${text}: ver o que mudou em ${p.name}`}
        onClick={() => onOpen(p, 'changes')}
      >
        <span className="truncate">{text}</span>
      </Button>
    )
  }
  return (
    <div className={cn('truncate text-muted-foreground', error && 'text-destructive')} title={error ?? text}>
      {text}
    </div>
  )
}

function Branch({ project }: { project: Project }) {
  const git = gitOf(project)
  return (
    <div className="truncate font-mono text-xs text-muted-foreground" title={git?.branch ?? undefined}>
      {git ? (git.branch ?? 'HEAD solto') : '–'}
    </div>
  )
}

function LastCommit({ project }: { project: Project }) {
  const git = gitOf(project)
  const error = gitError(project)
  const commit = git?.last_commit
  if (!commit) {
    return (
      <div className="truncate text-muted-foreground" title={error ?? undefined}>
        {git ? 'Nenhum commit' : (error ?? '–')}
      </div>
    )
  }
  const date = new Date(commit.time * 1000)
  return (
    <div className="flex gap-2 whitespace-nowrap">
      <time
        dateTime={date.toISOString()}
        title={date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
      >
        {ago(commit.time)}
      </time>
      <span className="truncate text-muted-foreground" title={commit.subject}>
        {commit.subject}
      </span>
    </div>
  )
}

function OpenButtons(item: Item) {
  const { project: p, onOpen } = item
  return (
    <div className="flex">
      {TARGETS.map(({ id, label, Icon, shortcut }) => {
        const off = id === 'remote' && !gitOf(p)?.url
        const text = off ? 'Sem repositório remoto' : label
        return (
          <Tooltip key={id}>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  // continua focável para a dica explicar por que está desativado
                  disabled={off}
                  focusableWhenDisabled
                  className="text-muted-foreground aria-disabled:opacity-40"
                  aria-label={`${text}: ${p.name}`}
                  onClick={() => onOpen(p, id)}
                />
              }
            >
              <Icon />
            </TooltipTrigger>
            <TooltipContent>
              {text} {shortcut && <Kbd>{shortcut}</Kbd>}
            </TooltipContent>
          </Tooltip>
        )
      })}
      <ScriptsMenu project={p} running={item.running} />
      <MoreMenu {...item} />
    </div>
  )
}

function MoreMenu({ project: p, pinned, hidden, onPin, onHide }: Item) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground"
            aria-label={`Mais opções: ${p.name}`}
            title="Mais opções"
          />
        }
      >
        <EllipsisVertical />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => onPin(p)}>
            {pinned ? <PinOff /> : <Pin />}
            {pinned ? 'Soltar do topo' : 'Fixar no topo'}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onHide(p)}>
            {hidden ? <Eye /> : <EyeOff />}
            {hidden ? 'Voltar a mostrar' : 'Ocultar da lista'}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
