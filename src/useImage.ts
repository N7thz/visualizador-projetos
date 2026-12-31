import { useEffect, useState } from 'react'

type State = { url: string | null; error: string; loading: boolean }

/** URL de uma imagem lida pelo Rust; `url` null se ela não existir. Mude `key` para ler de novo. */
export function useImage(load: () => Promise<ArrayBuffer>, key: string) {
  const [state, setState] = useState<State>({ url: null, error: '', loading: true })
  // biome-ignore lint/correctness/useExhaustiveDependencies: key identifica a imagem, load muda a cada render
  useEffect(() => {
    let current: string | null = null
    let active = true
    load().then(
      (data) => {
        if (!active) return
        // o navegador reconhece os formatos pelo conteúdo, menos o SVG, que é texto e começa com "<"
        const start = new TextDecoder().decode(data.slice(0, 64)).trimStart()
        const type = start.startsWith('<') ? { type: 'image/svg+xml' } : {}
        current = data.byteLength ? URL.createObjectURL(new Blob([data], type)) : null
        setState({ url: current, error: '', loading: false })
      },
      (e) => active && setState({ url: null, error: String(e), loading: false }),
    )
    return () => {
      active = false
      if (current) URL.revokeObjectURL(current)
    }
  }, [key])
  const fail = () => setState({ url: null, error: 'O arquivo não é uma imagem válida.', loading: false })
  return { ...state, fail }
}
