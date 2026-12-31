import { ScrollArea } from '@base-ui/react/scroll-area'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ScrollBar } from '@/components/ui/scroll-area'
import './highlight.css'

/** Em px; precisam bater com `leading-5` e `py-2`. */
const LINE_HEIGHT = 20
const PADDING = 8

export function CodeView({ path, text, line }: { path: string; text: string; line?: number }) {
  const source = useMemo(() => text.replace(/\r\n?/g, '\n'), [text])
  const { count, numbers } = useMemo(() => {
    const count = source.split('\n').length - (source.endsWith('\n') ? 1 : 0)
    return { count, numbers: Array.from({ length: count }, (_, i) => i + 1).join('\n') }
  }, [source])
  const [colored, setColored] = useState<{ path: string; source: string; html: string }>()
  const html = colored?.source === source && colored.path === path ? colored.html : null

  useEffect(() => {
    let current = true
    import('./highlight')
      .then(({ highlight }) => {
        if (current) setColored({ path, source, html: highlight(path, source) })
      })
      // sem as cores o texto puro continua na tela
      .catch(console.error)
    return () => {
      current = false
    }
  }, [path, source])

  const marked = line && line >= 1 && line <= count ? PADDING + (line - 1) * LINE_HEIGHT : null
  const viewport = useRef<HTMLDivElement>(null)
  const shownPath = useRef(path)

  useLayoutEffect(() => {
    const element = viewport.current
    if (!element) return
    const changedFile = shownPath.current !== path
    shownPath.current = path
    // `source` entra para rolar de novo quando o conteúdo chega depois do caminho
    if (line && source) {
      element.scrollTo({ left: 0, top: PADDING + (line - 1) * LINE_HEIGHT - (element.clientHeight - LINE_HEIGHT) / 2 })
    } else if (changedFile) {
      element.scrollTo({ left: 0, top: 0 })
    }
  }, [path, line, source])

  return (
    <ScrollArea.Root className="relative size-full min-h-0 bg-background">
      <ScrollArea.Viewport
        ref={viewport}
        // o Base UI esconde a barra nativa com um <style> que a CSP do Tauri bloqueia
        className="size-full outline-none [scrollbar-width:none] focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <ScrollArea.Content className="relative flex font-mono text-[13px] leading-5 [font-variant-ligatures:none] [tab-size:2]">
          <pre
            aria-hidden="true"
            className="sticky left-0 z-10 shrink-0 select-none border-r bg-background py-2 pr-3 pl-4 text-right font-[inherit] text-muted-foreground"
          >
            {numbers}
            {marked !== null && <span className="absolute left-0 h-5 w-0.5 bg-ring" style={{ top: marked }} />}
          </pre>
          <pre className="shrink-0 py-2 pr-4 pl-3 font-[inherit]">
            {html === null ? (
              <code key="plain" className="font-[inherit]">
                {source}
              </code>
            ) : (
              <code
                key="colored"
                className="font-[inherit]"
                // biome-ignore lint/security/noDangerouslySetInnerHtml: saída do highlight(), que escapa o conteúdo do arquivo
                dangerouslySetInnerHTML={{ __html: html }}
              />
            )}
          </pre>
          {marked !== null && (
            <div className="pointer-events-none absolute inset-x-0 z-20 h-5 bg-selected/20" style={{ top: marked }} />
          )}
        </ScrollArea.Content>
      </ScrollArea.Viewport>
      <ScrollBar className="z-30" />
      <ScrollBar className="z-30" orientation="horizontal" />
      <ScrollArea.Corner />
    </ScrollArea.Root>
  )
}
