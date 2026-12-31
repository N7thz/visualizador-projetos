import { ArrowLeft, Copy, Minus, Square, X } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import * as ipc from './ipc'
import { ThemePicker } from './theme/ThemePicker'
import { UpdateButton } from './UpdateButton'

/** Barra da janela, no lugar da nativa: arrasta pela área livre e maximiza com duplo clique. */
export function TitleBar(props: { title: string; onBack?: () => void; children?: ReactNode }) {
  const { title, onBack, children } = props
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
      {onBack && (
        <Button variant="ghost" size="icon" className="-ml-2" aria-label="Voltar" title="Voltar (Esc)" onClick={onBack}>
          <ArrowLeft />
        </Button>
      )}
      <h1 data-tauri-drag-region className="flex-1 truncate font-semibold">
        {title}
      </h1>
      {children}
      <UpdateButton />
      <ThemePicker />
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
