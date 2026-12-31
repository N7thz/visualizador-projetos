import { Play } from 'lucide-react'
import { useState } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Kbd } from '@/components/ui/kbd'
import { toast } from '@/components/ui/toast'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import * as ipc from './ipc'
import { showError } from './ProjectItem'
import { isRisky, type Project, type Script } from './projects'

/** Menu com os scripts do package.json: escolher um roda no Termo; os que já rodam levam à aba. */
export function ScriptsMenu({ project: p, running }: { project: Project; running: ipc.Running[] }) {
  /** fica preenchido enquanto a janela fecha, para o texto não sumir antes dela */
  const [risky, setRisky] = useState<Script | null>(null)
  const [asking, setAsking] = useState(false)
  const off = !p.scripts.length
  const names = running.map((r) => r.script).join(', ')
  const text = off ? 'Sem scripts no package.json' : names ? `Rodando ${names}` : 'Rodar script'

  const run = (script: string) =>
    ipc
      .runScript(p.path, script)
      .then(() => toast.add({ title: `${script} aberto no Termo`, description: p.name }))
      .catch((e) => showError(p.name, e))
  const choose = (script: Script) => {
    if (!isRisky(script)) return run(script.name)
    setRisky(script)
    setAsking(true)
  }

  return (
    <>
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger
            render={
              <DropdownMenuTrigger
                // continua focável para a dica explicar por que está desativado
                disabled={off}
                render={
                  <Button
                    data-scripts
                    variant="ghost"
                    size="icon"
                    focusableWhenDisabled
                    className={cn('text-muted-foreground aria-disabled:opacity-40', names && 'text-(--code-string)')}
                    aria-label={`${text}: ${p.name}`}
                  />
                }
              />
            }
          >
            <Play className={cn(names && 'fill-current')} />
          </TooltipTrigger>
          <TooltipContent>
            {text} {!off && <Kbd>S</Kbd>}
          </TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end" className="no-scrollbar max-h-96 w-80">
          {running.length > 0 && (
            <>
              <DropdownMenuGroup>
                <DropdownMenuLabel>Rodando agora</DropdownMenuLabel>
                {running.map(({ script, pty }, i) => (
                  <DropdownMenuItem
                    // biome-ignore lint/suspicious/noArrayIndexKey: o mesmo script pode rodar duas vezes fora do Termo
                    key={`${script}:${pty}:${i}`}
                    disabled={pty === null}
                    onClick={() => pty !== null && ipc.focusScript(p.path, pty).catch((e) => showError(p.name, e))}
                  >
                    <span className="flex-1 truncate">{script}</span>
                    <span className="text-xs text-muted-foreground">
                      {pty === null ? 'fora do Termo' : 'ir para a aba'}
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuGroup>
            <DropdownMenuLabel>Rodar no Termo</DropdownMenuLabel>
            {p.scripts.map((s) => (
              <DropdownMenuItem key={s.name} title={s.command} onClick={() => choose(s)}>
                <span className="shrink-0">
                  {s.name}
                  {isRisky(s) && '…'}
                </span>
                <span className="truncate font-mono text-xs text-muted-foreground">{s.command}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Rodar {risky?.name} em {p.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Este script pode mexer em banco, servidor ou publicação:{' '}
              <code className="font-mono text-xs wrap-anywhere">{risky?.command}</code>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setAsking(false)
                if (risky) run(risky.name)
              }}
            >
              Rodar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
