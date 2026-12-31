import { Copy, Minus, Square, X } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import * as ipc from './ipc'

/** Barra da janela, no lugar da nativa: arrasta pela área livre e maximiza com duplo clique. */
export function TitleBar({ title, children }: { title: string; children: ReactNode }) {
  const [maximized, setMaximized] = useState(false)
  useEffect(() => ipc.watchMaximized(setMaximized), [])

  const controls = [
    { label: 'Minimizar', Icon: Minus, onClick: ipc.minimizeWindow },
    {
      label: maximized ? 'Restaurar' : 'Maximizar',
      Icon: maximized ? Copy : Square,
      onClick: ipc.toggleMaximizeWindow,
    },
    { label: 'Fechar', Icon: X, onClick: ipc.closeWindow },
  ]
  return (
    <header data-tauri-drag-region className="flex h-10 shrink-0 items-center gap-1 bg-card pl-4 select-none">
      <h1 data-tauri-drag-region className="flex-1 font-semibold">
        {title}
      </h1>
      {children}
      <div className="ml-2 flex">
        {controls.map(({ label, Icon, onClick }) => (
          <Button
            key={label}
            variant={label === 'Fechar' ? 'close' : 'ghost'}
            className="h-10 w-11 rounded-none focus-visible:ring-inset"
            aria-label={label}
            title={label}
            onClick={onClick}
          >
            <Icon className="size-3.5" />
          </Button>
        ))}
      </div>
    </header>
  )
}
