import { Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Spinner } from '@/components/ui/spinner'
import { MatchList } from './CodeScreen'
import * as ipc from './ipc'
import { Hint, Loading } from './pieces'
import type { Project } from './projects'

type Found = Awaited<ReturnType<typeof ipc.searchAll>>
type Props = {
  projects: Project[]
  /** false enquanto o leitor está por cima */
  active: boolean
  onBack: () => void
  onOpen: (project: Project, path: string, line: number) => void
}

/** Busca no código de todos os projetos da lista. */
export function SearchScreen({ projects, active, onBack, onOpen }: Props) {
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState<{ query: string; found?: Found; error?: string } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const text = query.trim()
  const short = text.length < 2

  useEffect(() => {
    if (short) return
    let current = true
    // espera a pessoa parar de digitar: cada busca lê todos os projetos
    const timer = setTimeout(() => {
      ipc.searchAll(text).then(
        (found) => current && setShown({ query: text, found }),
        (e) => current && setShown({ query: text, error: String(e) }),
      )
    }, 400)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [text, short])

  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) onBack()
      else if (e.ctrlKey && ['f', 'k'].includes(e.key.toLowerCase())) input.current?.select()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, onBack])

  const groups = projects.flatMap((project) => {
    const result = shown?.found?.find((f) => f.path === project.path)?.result
    return result ? [{ project, result }] : []
  })
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b bg-card px-4 pt-1 pb-3">
        <InputGroup>
          <InputGroupAddon>
            <Search aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            ref={input}
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Escape' || !query) return
              e.preventDefault()
              setQuery('')
            }}
            placeholder="Trecho de código"
            aria-label="Buscar no código de todos os projetos"
            spellCheck={false}
          />
          {!short && shown?.query !== text && (
            <InputGroupAddon align="inline-end">
              <Spinner />
            </InputGroupAddon>
          )}
        </InputGroup>
      </div>
      {short ? (
        <Hint>Escreva pelo menos 2 letras. A busca não diferencia maiúsculas.</Hint>
      ) : !shown ? (
        <Loading label="Buscando" />
      ) : shown.error ? (
        <Hint>Não deu para buscar: {shown.error}</Hint>
      ) : !groups.length ? (
        <Hint>Nada encontrado em nenhum projeto.</Hint>
      ) : (
        <ScrollArea className="min-h-0 flex-1">
          {groups.map(({ project, result }) => (
            <section key={project.path} aria-label={project.name} className="border-b pb-2">
              <h2 className="sticky top-0 z-10 flex items-baseline gap-2 bg-background px-3 pt-3 pb-1 font-semibold">
                {project.name}
                {'Ok' in result && (
                  <span className="text-xs font-normal text-muted-foreground tabular-nums">
                    {result.Ok.truncated ? `primeiros ${result.Ok.matches.length}` : result.Ok.matches.length}
                  </span>
                )}
              </h2>
              {'Ok' in result ? (
                <MatchList matches={result.Ok.matches} onOpen={(path, line = 1) => onOpen(project, path, line)} />
              ) : (
                <Hint>Não deu para buscar aqui: {result.Err}</Hint>
              )}
            </section>
          ))}
        </ScrollArea>
      )}
    </div>
  )
}
