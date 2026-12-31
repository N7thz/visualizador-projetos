/** Contrato tipado com o Rust (comandos em src-tauri/src/main.rs). Toda chamada ao Tauri passa por aqui. */
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import type { Project } from './projects'

export type Target = 'vscode' | 'termo' | 'explorer' | 'remote'

export const listProjects = () => invoke<Project[]>('list_projects')
export const openProject = (name: string, target: Target) => invoke<void>('open_project', { name, target })
/** Roda o script do package.json numa aba nova do Termo. */
export const runScript = (name: string, script: string) => invoke<void>('run_script', { name, script })
/** Vazio quando o projeto não tem a imagem. */
export const projectImage = (name: string, kind: 'icon' | 'preview') =>
  invoke<ArrayBuffer>('project_image', { name, kind })
/** false se a pessoa cancelar o seletor. */
export const pickPreview = (name: string) => invoke<boolean>('pick_preview', { name })
export const removePreview = (name: string) => invoke<void>('remove_preview', { name })
export const openRoot = () => invoke<void>('open_root')

export type FileList = { files: string[]; truncated: boolean }
export type FileContent = { kind: 'text'; text: string } | { kind: 'binary' } | { kind: 'large' }
export type Match = { path: string; line: number; text: string }
export type SearchResult = { matches: Match[]; truncated: boolean }

/** Arquivos do projeto, sem os ignorados pelo git; caminhos relativos com "/". */
export const projectFiles = (name: string) => invoke<FileList>('project_files', { name })
export const readFile = (name: string, path: string) => invoke<FileContent>('read_file', { name, path })
/** Busca texto puro no conteúdo, sem diferenciar maiúsculas. */
export const searchCode = (name: string, query: string) => invoke<SearchResult>('search_code', { name, query })

export const minimizeWindow = () => getCurrentWindow().minimize()
export const toggleMaximizeWindow = () => getCurrentWindow().toggleMaximize()
export const closeWindow = () => getCurrentWindow().close()

/** Avisa agora e a cada mudança se a janela está maximizada; devolve a função que para de avisar. */
export function watchMaximized(onChange: (maximized: boolean) => void) {
  const window = getCurrentWindow()
  const check = () => window.isMaximized().then(onChange)
  check()
  const unlisten = window.onResized(check)
  return () => {
    unlisten.then((stop) => stop())
  }
}
