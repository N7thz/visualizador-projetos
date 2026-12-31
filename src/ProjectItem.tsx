import { Code, ExternalLink, Folder, ImagePlus, Play, SquareTerminal, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { TableCell, TableHead, TableRow } from '@/components/ui/table'
import { toast } from '@/components/ui/toast'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import * as ipc from './ipc'
import { ago, gitError, gitOf, matches, type Project, pendingText } from './projects'

/** `view` é o leitor de código do próprio app. */
export type OpenTarget = ipc.Target | 'view'

const TARGETS: { id: OpenTarget; label: string; Icon: typeof Code }[] = [
  { id: 'view', label: 'Ver código', Icon: Code },
  { id: 'termo', label: 'Abrir no Termo', Icon: SquareTerminal },
  { id: 'explorer', label: 'Abrir a pasta', Icon: Folder },
  { id: 'remote', label: 'Abrir o repositório no navegador', Icon: ExternalLink },
]

export const showError = (title: string, error: unknown) =>
  toast.add({ title, description: String(error), type: 'error', priority: 'high', timeout: 10000 })

type Item = { project: Project; onOpen: (name: string, target: OpenTarget) => void }

/** Projeto como linha da lista. */
export function ProjectRow({ project: p, onOpen }: Item) {
  return (
    <TableRow className="h-11">
      <TableHead scope="row" className="truncate pl-4" title={p.path}>
        {p.name}
      </TableHead>
      <TableCell className="truncate text-muted-foreground" title={p.stack.join(', ')}>
        {p.stack.join(', ') || '–'}
      </TableCell>
      <TableCell>
        <Branch project={p} />
      </TableCell>
      <TableCell>
        <State project={p} />
      </TableCell>
      <TableCell>
        <LastCommit project={p} />
      </TableCell>
      <TableCell className="py-0 pr-4">
        <OpenButtons project={p} onOpen={onOpen} />
      </TableCell>
    </TableRow>
  )
}

/** Projeto como quadro da grade. */
export function ProjectCard({ project: p, onOpen }: Item) {
  return (
    <Card size="sm" className="h-full pt-0">
      <Preview name={p.name} />
      <CardHeader className="grid-cols-[auto_1fr] gap-x-3">
        <ProjectIcon name={p.name} />
        <CardTitle className="min-w-0">
          <h2 className="truncate" title={p.path}>
            {p.name}
          </h2>
        </CardTitle>
        <CardDescription className="truncate" title={p.stack.join(', ')}>
          {p.stack.join(', ') || 'Stack não identificada'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        <State project={p} />
        {gitOf(p) && <Branch project={p} />}
        {p.git && <LastCommit project={p} />}
      </CardContent>
      <CardFooter className="mt-auto py-1">
        <OpenButtons project={p} onOpen={onOpen} />
      </CardFooter>
    </Card>
  )
}

/** URL da imagem do projeto; null enquanto carrega ou se não houver. Mude `version` para ler de novo. */
function useProjectImage(name: string, kind: 'icon' | 'preview', version = 0) {
  const [url, setUrl] = useState<string | null>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: version só força a releitura
  useEffect(() => {
    let current: string | null = null
    let active = true
    ipc
      .projectImage(name, kind)
      .then((data) => {
        if (!active) return
        // o navegador reconhece os formatos pelo conteúdo, menos o SVG, que começa com "<"
        const svg = new Uint8Array(data)[0] === 0x3c
        current = data.byteLength ? URL.createObjectURL(new Blob([data], svg ? { type: 'image/svg+xml' } : {})) : null
        setUrl(current)
      })
      .catch(() => active && setUrl(null))
    return () => {
      active = false
      if (current) URL.revokeObjectURL(current)
    }
  }, [name, kind, version])
  return [url, () => setUrl(null)] as const
}

function ProjectIcon({ name }: { name: string }) {
  const [url, clear] = useProjectImage(name, 'icon')
  return (
    <div className="row-span-2 flex size-9 items-center justify-center self-center text-muted-foreground">
      {url ? <img src={url} alt="" className="size-full rounded-md object-contain" onError={clear} /> : <Folder />}
    </div>
  )
}

function Preview({ name }: { name: string }) {
  const [version, setVersion] = useState(0)
  const [url, clear] = useProjectImage(name, 'preview', version)
  const reload = () => setVersion((v) => v + 1)
  const pick = () =>
    ipc
      .pickPreview(name)
      .then((changed) => changed && reload())
      .catch((e) => showError(name, e))
  const remove = () =>
    ipc
      .removePreview(name)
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
          <img src={url} alt="" className="size-full object-cover object-top" onError={clear} />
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

function State({ project: p }: { project: Project }) {
  const git = gitOf(p)
  const error = gitError(p)
  const text = git ? pendingText(git) : error ? 'Erro no git' : 'Sem git'
  return (
    <div
      className={cn(
        'truncate text-muted-foreground',
        matches(p, 'pending') && 'text-warning',
        error && 'text-destructive',
      )}
      title={error ?? text}
    >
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

function OpenButtons({ project: p, onOpen }: Item) {
  return (
    <div className="flex">
      {TARGETS.map(({ id, label, Icon }) => {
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
                  onClick={() => onOpen(p.name, id)}
                />
              }
            >
              <Icon />
            </TooltipTrigger>
            <TooltipContent>{text}</TooltipContent>
          </Tooltip>
        )
      })}
      <Scripts project={p} />
    </div>
  )
}

/** Menu com os scripts do package.json; escolher um roda no Termo. */
function Scripts({ project: p }: { project: Project }) {
  const off = !p.scripts.length
  const text = off ? 'Sem scripts no package.json' : 'Rodar script'
  const run = (script: string) =>
    ipc
      .runScript(p.name, script)
      .then(() => toast.add({ title: `${script} rodando no Termo`, description: p.name }))
      .catch((e) => showError(p.name, e))
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              // continua focável para a dica explicar por que está desativado
              disabled={off}
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  focusableWhenDisabled
                  className="text-muted-foreground aria-disabled:opacity-40"
                  aria-label={`${text}: ${p.name}`}
                />
              }
            />
          }
        >
          <Play />
        </TooltipTrigger>
        <TooltipContent>{text}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="no-scrollbar max-h-96 w-80">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Rodar no Termo</DropdownMenuLabel>
          {p.scripts.map((s) => (
            <DropdownMenuItem key={s.name} title={s.command} onClick={() => run(s.name)}>
              <span className="shrink-0">{s.name}</span>
              <span className="truncate font-mono text-xs text-muted-foreground">{s.command}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
