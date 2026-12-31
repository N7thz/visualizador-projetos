// Carregado só com import(), junto com as cores do código.
import { type ReactNode, useMemo } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ScrollArea } from '@/components/ui/scroll-area'
import { resolveLink } from '../files'
import * as ipc from '../ipc'
import { useImage } from '../useImage'
import { highlight } from './highlight'
import './highlight.css'
import './markdown.css'

type Props = {
  project: string
  path: string
  text: string
  /** abre outro arquivo do projeto */
  onOpen: (path: string) => void
  onError: (error: unknown) => void
}

/** HTML embutido no arquivo é ignorado; imagens só do próprio projeto. */
export default function Markdown({ project, path, text, onOpen, onError }: Props) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: as funções mudam a cada render sem mudar o que fazem
  const components = useMemo<Components>(
    () => ({
      a: ({ href = '', children }) => {
        const file = resolveLink(path, href)
        if (!file && !/^https?:/i.test(href)) return <span>{children}</span>
        return (
          <Link href={href} onClick={() => (file ? onOpen(file) : ipc.openLink(href).catch(onError))}>
            {children}
          </Link>
        )
      },
      img: ({ src, alt = '' }) => {
        const file = typeof src === 'string' ? resolveLink(path, src) : null
        return file ? <ProjectImage project={project} path={file} alt={alt} /> : <Missing alt={alt} />
      },
      code: ({ className, children }) => {
        const language = /language-([\w-]+)/.exec(className ?? '')?.[1]
        if (!language) return <code>{children}</code>
        const html = highlight(`x.${language}`, String(children).replace(/\n$/, ''))
        // biome-ignore lint/security/noDangerouslySetInnerHtml: saída do highlight(), que escapa o conteúdo do arquivo
        return <code dangerouslySetInnerHTML={{ __html: html }} />
      },
    }),
    [project, path],
  )
  return (
    <ScrollArea className="size-full">
      <article className="markdown mx-auto max-w-3xl px-8 py-6 select-text">
        <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={components}>
          {text}
        </ReactMarkdown>
      </article>
    </ScrollArea>
  )
}

/** Nunca navega: a janela do app não pode sair da própria tela. */
function Link({ href, onClick, children }: { href: string; onClick: () => void; children: ReactNode }) {
  return (
    <a
      href={href}
      title={href}
      onClick={(e) => {
        e.preventDefault()
        onClick()
      }}
      onAuxClick={(e) => e.preventDefault()}
    >
      {children}
    </a>
  )
}

function ProjectImage({ project, path, alt }: { project: string; path: string; alt: string }) {
  const { url, loading, fail } = useImage(() => ipc.projectFileImage(project, path), `${project}/${path}`)
  if (url) return <img src={url} alt={alt} onError={fail} />
  return loading ? null : <Missing alt={alt || path} />
}

const Missing = ({ alt }: { alt: string }) => <span className="missing">[imagem{alt && `: ${alt}`}]</span>
