import { lazy, type ReactNode, Suspense, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { Opened } from './CodeScreen'
import { CodeView } from './code/CodeView'
import { DiffView } from './code/DiffView'
import * as ipc from './ipc'
import { showError } from './ProjectItem'
import { Loading, Notice } from './pieces'
import { useImage } from './useImage'

const Markdown = lazy(() => import('./code/Markdown'))

/** Lê de novo quando `key` muda; o conteúdo anterior fica na tela até o novo chegar. */
function useLoaded<T>(load: () => Promise<T>, key: string) {
  const [shown, setShown] = useState<{ key: string; value?: T; error?: string } | null>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: key identifica o conteúdo, load muda a cada render
  useEffect(() => {
    let active = true
    load().then(
      (value) => active && setShown({ key, value }),
      (e) => active && setShown({ key, error: String(e) }),
    )
    return () => {
      active = false
    }
  }, [key])
  return { shown, loading: shown?.key !== key }
}

function Pane(props: { label: string; title: string; loading: boolean; actions?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={props.label} className="flex min-w-0 flex-1 flex-col">
      <div className="flex h-9 shrink-0 items-center gap-2 border-b px-4">
        <h2 className="truncate font-mono text-xs text-muted-foreground" title={props.title}>
          {props.title}
        </h2>
        {props.loading && <Spinner />}
        <div className="ml-auto flex shrink-0 gap-1">{props.actions}</div>
      </div>
      {props.children}
    </section>
  )
}

type FileProps = {
  project: string
  opened: Extract<Opened, { kind: 'file' }>
  version: number
  onRetry: () => void
  onVsCode: () => void
  onOpen: (path: string) => void
}

export function FilePane({ project, opened, version, onRetry, onVsCode, onOpen }: FileProps) {
  const { path, line } = opened
  // o caminho vai junto do conteúdo: o anterior continua na tela com as cores certas
  const { shown, loading } = useLoaded(
    async () => ({ path, content: await ipc.readFile(project, path) }),
    `${version}:${path}`,
  )
  const [formatted, setFormatted] = useState(true)
  const file = shown?.value
  const content = file?.content
  const rich = file && content?.kind === 'text' && content.text && /\.(md|markdown|svg)$/i.test(file.path)
  // quem vem de uma busca quer ver a linha no código
  const asCode = !formatted || (line !== undefined && file?.path === path)
  return (
    <Pane
      label={`Arquivo ${path}`}
      title={path}
      loading={loading && !!shown}
      actions={
        rich &&
        line === undefined && (
          <ToggleGroup
            aria-label="Como mostrar"
            size="sm"
            spacing={1}
            value={[formatted ? 'formatted' : 'code']}
            onValueChange={([next]) => next && setFormatted(next === 'formatted')}
          >
            <ToggleGroupItem value="formatted">Formatado</ToggleGroupItem>
            <ToggleGroupItem value="code">Código</ToggleGroupItem>
          </ToggleGroup>
        )
      }
    >
      {!shown ? (
        <Loading label="Carregando arquivo" />
      ) : shown.error ? (
        <Notice title="Não deu para ler o arquivo" text={shown.error} action="Tentar de novo" onAction={onRetry} />
      ) : file && (content?.kind === 'image' || (rich && !asCode && /\.svg$/i.test(file.path))) ? (
        <ImageView project={project} path={file.path} version={version} />
      ) : file && content?.kind === 'text' ? (
        content.text ? (
          <div className="min-h-0 flex-1">
            {rich && !asCode ? (
              <Suspense fallback={<Loading label="Carregando arquivo" />}>
                <Markdown
                  key={file.path}
                  project={project}
                  path={file.path}
                  text={content.text}
                  onOpen={onOpen}
                  onError={(e) => showError('Link', e)}
                />
              </Suspense>
            ) : (
              <CodeView path={file.path} text={content.text} line={file.path === path ? line : undefined} />
            )}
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
    </Pane>
  )
}

function ImageView({ project, path, version }: { project: string; path: string; version: number }) {
  const { url, error, loading, fail } = useImage(() => ipc.projectFileImage(project, path), `${version}:${path}`)
  const [size, setSize] = useState('')
  if (error) return <Notice title="Não deu para mostrar a imagem" text={error} />
  if (!url)
    return loading ? (
      <Loading label="Carregando imagem" />
    ) : (
      <Notice title="Arquivo vazio" text="Este arquivo não tem conteúdo." />
    )
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6">
      <img
        src={url}
        alt={path}
        className="min-h-0 max-w-full rounded-md border bg-muted object-contain"
        onLoad={({ currentTarget: i }) => setSize(`${i.naturalWidth} × ${i.naturalHeight}`)}
        onError={fail}
      />
      <span className="text-xs text-muted-foreground tabular-nums">{size}</span>
    </div>
  )
}

type DiffProps = {
  project: string
  opened: Exclude<Opened, { kind: 'file' }>
  version: number
  onRetry: () => void
  onOpenFile: (path: string) => void
}

export function DiffPane({ project, opened, version, onRetry, onOpenFile }: DiffProps) {
  const commit = opened.kind === 'commit'
  const id = commit ? opened.hash : opened.path
  const { shown, loading } = useLoaded(
    () => (commit ? ipc.commitDiff(project, id) : ipc.fileDiff(project, id)),
    `${version}:${opened.kind}:${id}`,
  )
  const diff = shown?.value
  const title = commit ? `${id.slice(0, 7)} ${opened.subject}` : id
  return (
    <Pane
      label={commit ? `Commit ${title}` : `Alterações de ${id}`}
      title={title}
      loading={loading && !!shown}
      actions={
        opened.kind === 'change' &&
        !opened.deleted && (
          <Button variant="ghost" size="sm" onClick={() => onOpenFile(id)}>
            Ver arquivo
          </Button>
        )
      }
    >
      {!shown ? (
        <Loading label="Carregando diff" />
      ) : shown.error ? (
        <Notice title="Não deu para ver a alteração" text={shown.error} action="Tentar de novo" onAction={onRetry} />
      ) : diff?.kind === 'text' ? (
        diff.text ? (
          <div className="min-h-0 flex-1">
            <DiffView key={shown.key} text={diff.text} />
          </div>
        ) : (
          <Notice title="Sem diferença no conteúdo" text="O conteúdo é igual ao do último commit." />
        )
      ) : (
        <Notice title="Diff grande demais" text="Aqui só aparecem diffs de até 1 MB." />
      )}
    </Pane>
  )
}
