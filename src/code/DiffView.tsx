import { ScrollArea } from '@base-ui/react/scroll-area'
import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { CodeScroll } from './CodeScroll'
import { type DiffFile, type Hunk, parseDiff, splitHtml } from './diff'
import './highlight.css'

// shortcut: diff longo é cortado, desenhar só o que está na tela se isso incomodar
const MAX_LINES = 5000
const SIGNS = { same: ' ', add: '+', del: '-' }

type Highlight = (path: string, source: string) => string

/** HTML de cada linha do bloco; o lado antigo e o novo são coloridos separados para o código fazer sentido. */
function colorHunk(highlight: Highlight, path: string, { lines }: Hunk) {
  const side = (skip: 'add' | 'del') =>
    splitHtml(
      highlight(
        path,
        lines
          .filter((l) => l.kind !== skip)
          .map((l) => l.text)
          .join('\n'),
      ),
    ).values()
  const before = side('add')
  const after = side('del')
  return lines.map((l) => {
    const old = l.kind === 'add' ? undefined : before.next().value
    return (l.kind === 'del' ? old : after.next().value) ?? ''
  })
}

export function DiffView({ text }: { text: string }) {
  const { files, cut } = useMemo(() => {
    let left = MAX_LINES
    const files: DiffFile[] = []
    for (const file of parseDiff(text)) {
      if (left <= 0) return { files, cut: true }
      const hunks = file.hunks.map((h) => {
        const lines = h.lines.slice(0, Math.max(left, 0))
        left -= h.lines.length
        return { ...h, lines }
      })
      files.push({ ...file, hunks: hunks.filter((h) => h.lines.length) })
    }
    return { files, cut: left < 0 }
  }, [text])
  const [highlight, setHighlight] = useState<Highlight | null>(null)
  useEffect(() => {
    // sem as cores o diff continua legível
    import('./highlight').then((m) => setHighlight(() => m.highlight)).catch(console.error)
  }, [])

  return (
    <CodeScroll>
      <ScrollArea.Content className="font-mono text-[13px] leading-5 [tab-size:2]">
        {files.map((file) => (
          <section key={file.path} aria-label={file.path}>
            {files.length > 1 && (
              <h3 className="border-b bg-muted px-4 py-1.5 text-xs">
                <span className="sticky left-4">{file.path}</span>
              </h3>
            )}
            {file.note && !file.hunks.length && (
              <p className="px-4 py-3 font-sans text-sm text-muted-foreground">{file.note}</p>
            )}
            {file.hunks.map((hunk) => (
              <HunkLines
                key={`${hunk.lines[0]?.old}:${hunk.lines[0]?.new}`}
                path={file.path}
                hunk={hunk}
                highlight={highlight}
              />
            ))}
          </section>
        ))}
        {cut && (
          <p className="px-4 py-3 font-sans text-sm text-muted-foreground">
            Diff longo: só as primeiras {MAX_LINES.toLocaleString('pt-BR')} linhas aparecem.
          </p>
        )}
      </ScrollArea.Content>
    </CodeScroll>
  )
}

function HunkLines(props: { path: string; hunk: Hunk; highlight: Highlight | null }) {
  const { path, hunk, highlight } = props
  const html = useMemo(() => highlight && colorHunk(highlight, path, hunk), [highlight, path, hunk])
  return (
    <div className="border-b py-1">
      <div className="px-4 py-1 text-xs text-muted-foreground">
        <span className="sticky left-4">
          Linha {hunk.lines[0]?.new ?? hunk.lines[0]?.old} {hunk.title && `· ${hunk.title}`}
        </span>
      </div>
      {hunk.lines.map((line, i) => (
        <div
          key={`${line.old}:${line.new}`}
          className={cn(
            'flex whitespace-pre',
            line.kind === 'add' && 'bg-(--code-string)/10',
            line.kind === 'del' && 'bg-destructive/10',
          )}
        >
          <span aria-hidden className="flex shrink-0 select-none text-right text-muted-foreground">
            <span className="w-12 pr-2">{line.old}</span>
            <span className="w-12 pr-2">{line.new}</span>
          </span>
          <span
            className={cn(
              'w-5 shrink-0 select-none',
              line.kind === 'add' && 'text-(--code-string)',
              line.kind === 'del' && 'text-destructive',
            )}
          >
            {SIGNS[line.kind]}
          </span>
          {html ? (
            // biome-ignore lint/security/noDangerouslySetInnerHtml: saída do highlight(), que escapa o conteúdo do arquivo
            <code className="pr-4 font-[inherit]" dangerouslySetInnerHTML={{ __html: html[i] ?? '' }} />
          ) : (
            <code className="pr-4 font-[inherit]">{line.text}</code>
          )}
        </div>
      ))}
    </div>
  )
}
