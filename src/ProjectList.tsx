import { Folder } from 'lucide-react'
import { type KeyboardEvent, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { type Item, type OpenTarget, ProjectCard, ProjectRow } from './ProjectItem'
import type { Project } from './projects'

export type View = 'list' | 'grid'
const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3 p-4'

const COLUMNS = [
  ['Projeto', 'w-[18%] pl-4'],
  ['Stack', 'w-[11%]'],
  ['Branch', 'w-[12%]'],
  ['Pendências', 'w-52'],
  ['Último commit', ''],
  ['Abrir', 'w-56 pr-4'],
]

const KEYS: Record<string, OpenTarget> = { enter: 'view', t: 'termo', a: 'changes' }

type Props = {
  /** null enquanto a primeira leitura não termina */
  shown: Project[] | null
  anyProject: boolean
  loadError: string
  view: View
  itemOf: (project: Project) => Item
  onReload: () => void
  onClear: () => void
}

export function ProjectList({ shown, anyProject, loadError, view, itemOf, onReload, onClear }: Props) {
  const main = useRef<HTMLElement>(null)
  // só o primeiro entra no Tab; as setas andam entre os outros
  const item = (p: Project, index: number) => ({
    ...itemOf(p),
    focus: { 'data-project': p.path, tabIndex: index ? -1 : 0 },
  })

  const onKeyDown = (e: KeyboardEvent) => {
    const current = e.target as HTMLElement
    // o foco num botão do item, ou num menu aberto, fica com as teclas dele
    if (!current.dataset.project || e.ctrlKey || e.altKey || e.metaKey) return
    const items = [...(main.current?.querySelectorAll<HTMLElement>('[data-project]') ?? [])]
    const index = items.indexOf(current)
    const top = items[0]?.getBoundingClientRect().top
    const columns = view === 'grid' ? items.filter((i) => i.getBoundingClientRect().top === top).length : 1
    const steps: Record<string, number> = {
      ArrowDown: columns,
      ArrowUp: -columns,
      ...(view === 'grid' && { ArrowRight: 1, ArrowLeft: -1 }),
      Home: -index,
      End: items.length - 1 - index,
    }
    const step = steps[e.key]
    const key = e.key.toLowerCase()
    const target = KEYS[key]
    const project = shown?.[index]
    if (step !== undefined) items[index + step]?.focus()
    else if (key === 's') current.querySelector<HTMLElement>('[data-scripts]')?.click()
    else if (target && project) {
      if (target !== 'changes' || project.git) itemOf(project).onOpen(project, target)
    } else return
    e.preventDefault()
  }

  return (
    <main ref={main} className="flex min-h-0 flex-1 flex-col overflow-hidden" onKeyDown={onKeyDown}>
      {shown?.length ? (
        <ScrollArea className="min-h-0 flex-1">
          {view === 'grid' ? (
            <ul className={GRID}>
              {shown.map((p, i) => (
                <li key={p.path} className="min-w-0">
                  <ProjectCard {...item(p, i)} />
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
                {shown.map((p, i) => (
                  <ProjectRow key={p.path} {...item(p, i)} />
                ))}
              </TableBody>
            </Table>
          )}
        </ScrollArea>
      ) : shown ? (
        anyProject ? (
          <Message
            title="Nada encontrado"
            text="Nenhum projeto combina com a busca e o filtro."
            action="Limpar busca e filtro"
            onAction={onClear}
          />
        ) : (
          <Message
            title="Nenhum projeto"
            text="As pastas da lista não têm nenhum projeto."
            action="Atualizar"
            onAction={onReload}
          />
        )
      ) : loadError ? (
        <Message title="Não deu para ler os projetos" text={loadError} action="Tentar de novo" onAction={onReload} />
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
