import { FileQuestion, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'

/** Item clicável das listas do leitor e da busca. */
export function Result(props: { current?: boolean; title: string; onClick: () => void; children: ReactNode }) {
  return (
    <Button
      variant={props.current ? 'secondary' : 'ghost'}
      className="h-auto w-full flex-col items-start gap-0 rounded-none px-3 py-1 text-left font-normal focus-visible:ring-inset"
      aria-current={props.current || undefined}
      title={props.title}
      onClick={props.onClick}
    >
      {props.children}
    </Button>
  )
}

export const Hint = ({ children }: { children: ReactNode }) => (
  <p role="status" className="p-3 text-xs wrap-anywhere text-muted-foreground">
    {children}
  </p>
)

export function Loading({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-3 p-3">
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-1/3" />
    </div>
  )
}

export function Notice(props: { title: string; text: string; action?: string; onAction?: () => void }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">{props.action ? <TriangleAlert /> : <FileQuestion />}</EmptyMedia>
        <EmptyTitle>{props.title}</EmptyTitle>
        <EmptyDescription className="wrap-anywhere">{props.text}</EmptyDescription>
      </EmptyHeader>
      {props.action && (
        <EmptyContent>
          <Button onClick={props.onAction}>{props.action}</Button>
        </EmptyContent>
      )}
    </Empty>
  )
}
