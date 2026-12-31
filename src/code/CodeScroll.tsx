import { ScrollArea } from '@base-ui/react/scroll-area'
import type { ReactNode, Ref } from 'react'
import { ScrollBar } from '@/components/ui/scroll-area'

/** Área com rolagem nos dois sentidos, para código e diff. */
export function CodeScroll({ viewport, children }: { viewport?: Ref<HTMLDivElement>; children: ReactNode }) {
  return (
    <ScrollArea.Root className="relative size-full min-h-0 bg-background">
      <ScrollArea.Viewport
        ref={viewport}
        // o Base UI esconde a barra nativa com um <style> que a CSP do Tauri bloqueia
        className="size-full outline-none [scrollbar-width:none] focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        {children}
      </ScrollArea.Viewport>
      <ScrollBar className="z-30" />
      <ScrollBar className="z-30" orientation="horizontal" />
      <ScrollArea.Corner />
    </ScrollArea.Root>
  )
}
