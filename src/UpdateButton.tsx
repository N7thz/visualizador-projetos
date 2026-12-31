import { ArrowDownToLine } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import * as ipc from './ipc'
import { showError } from './ProjectItem'

const EVERY = 6 * 60 * 60 * 1000

/** Só aparece quando há versão nova; clicar instala e reabre o app. */
export function UpdateButton() {
  const [version, setVersion] = useState<string | null>(null)
  const [installing, setInstalling] = useState(false)
  useEffect(() => {
    // em desenvolvimento, instalar trocaria o app instalado
    if (import.meta.env.DEV) return
    // sem internet, tenta de novo na próxima vez
    const check = () => ipc.checkUpdate().then(setVersion, console.error)
    check()
    const timer = setInterval(check, EVERY)
    return () => clearInterval(timer)
  }, [])
  if (!version) return null
  const install = () => {
    setInstalling(true)
    ipc.installUpdate().catch((e) => {
      setInstalling(false)
      showError('Atualização', e)
    })
  }
  return (
    <Button size="sm" disabled={installing} title="Instala e abre o app de novo" onClick={install}>
      {installing ? <Spinner data-icon="inline-start" /> : <ArrowDownToLine data-icon="inline-start" />}
      {installing ? 'Atualizando' : `Atualizar para ${version}`}
    </Button>
  )
}
