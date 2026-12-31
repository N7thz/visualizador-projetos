import { FolderPlus, Settings2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import * as ipc from './ipc'
import { showError } from './ProjectItem'

type Props = {
  hiddenCount: number
  showHidden: boolean
  onShowHidden: (show: boolean) => void
  /** as pastas mudaram: ler os projetos de novo */
  onRootsChange: () => void
}

/** Pastas listadas e projetos ocultos. */
export function OptionsMenu({ hiddenCount, showHidden, onShowHidden, onRootsChange }: Props) {
  const [roots, setRoots] = useState<string[]>([])
  const read = useCallback(() => {
    ipc.listRoots().then(setRoots, (e) => showError('Pastas', e))
  }, [])
  useEffect(read, [read])
  const changed = () => {
    read()
    onRootsChange()
  }
  const failed = (e: unknown) => showError('Pastas', e)
  const add = () =>
    ipc
      .addRoot()
      .then((added) => added && changed())
      .catch(failed)
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger
          render={<DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Opções da lista" />} />}
        >
          <Settings2 />
        </TooltipTrigger>
        <TooltipContent>Pastas e projetos ocultos</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Pastas com projetos</DropdownMenuLabel>
          {roots.map((root) => (
            <DropdownMenuSub key={root}>
              <DropdownMenuSubTrigger>
                <span className="truncate" title={root}>
                  {root}
                </span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={() => ipc.openRoot(root).catch(failed)}>Abrir a pasta</DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={roots.length === 1}
                    onClick={() => ipc.removeRoot(root).then(changed).catch(failed)}
                  >
                    Tirar da lista
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          ))}
          <DropdownMenuItem onClick={add}>
            <FolderPlus />
            Adicionar pasta…
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuCheckboxItem
            checked={showHidden && hiddenCount > 0}
            disabled={!hiddenCount}
            onCheckedChange={onShowHidden}
          >
            Mostrar ocultos ({hiddenCount})
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
