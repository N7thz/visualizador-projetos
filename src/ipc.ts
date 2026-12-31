/** Contrato tipado com o Rust (comandos em src-tauri/src/main.rs). Toda chamada ao Tauri passa por aqui. */
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import type { Project } from './projects'

export type Target = 'vscode' | 'termo' | 'explorer' | 'remote'

/** `errors`: pastas que não deu para ler. */
export type ProjectList = { projects: Project[]; errors: string[] }

// `project` é sempre o caminho do projeto (`Project.path`)
export const listProjects = () => invoke<ProjectList>('list_projects')
export const openProject = (project: string, target: Target) => invoke<void>('open_project', { project, target })
/** Vazio quando o projeto não tem a imagem. */
export const projectImage = (project: string, kind: 'icon' | 'preview') =>
  invoke<ArrayBuffer>('project_image', { project, kind })
/** false se a pessoa cancelar o seletor. */
export const pickPreview = (project: string) => invoke<boolean>('pick_preview', { project })
export const removePreview = (project: string) => invoke<void>('remove_preview', { project })

export const listRoots = () => invoke<string[]>('list_roots')
export const openRoot = (root: string) => invoke<void>('open_root', { root })
/** false se a pessoa cancelar o seletor. */
export const addRoot = () => invoke<boolean>('add_root')
export const removeRoot = (root: string) => invoke<void>('remove_root', { root })

/** Script rodando agora; `pty` é o terminal do Termo, ou null fora dele. */
export type Running = { path: string; script: string; pty: number | null }
/** Roda o script do package.json numa aba nova do Termo. */
export const runScript = (project: string, script: string) => invoke<void>('run_script', { project, script })
export const runningScripts = () => invoke<Running[]>('running_scripts')
/** Traz o Termo para a frente, na aba do script. */
export const focusScript = (project: string, pty: number) => invoke<void>('focus_script', { project, pty })

export type FileList = { files: string[]; truncated: boolean }
export type FileContent = { kind: 'text'; text: string } | { kind: 'image' } | { kind: 'binary' } | { kind: 'large' }
export type Match = { path: string; line: number; text: string }
export type SearchResult = { matches: Match[]; truncated: boolean }

/** Arquivos do projeto, sem os ignorados pelo git; caminhos relativos com "/". */
export const projectFiles = (project: string) => invoke<FileList>('project_files', { project })
export const readFile = (project: string, path: string) => invoke<FileContent>('read_file', { project, path })
export const projectFileImage = (project: string, path: string) =>
  invoke<ArrayBuffer>('project_file_image', { project, path })
/** Busca texto puro no conteúdo, sem diferenciar maiúsculas. */
export const searchCode = (project: string, query: string) => invoke<SearchResult>('search_code', { project, query })
/** A mesma busca em todos os projetos; só vêm os que têm resultado ou erro. */
export const searchAll = (query: string) =>
  invoke<{ path: string; result: { Ok: SearchResult } | { Err: string } }[]>('search_all', { query })

/** `untracked` não tem diff: abre como arquivo. */
export type Change = { path: string; kind: 'untracked' | 'added' | 'modified' | 'deleted' | 'renamed' | 'conflict' }
export type Unpushed = { hash: string; time: number; subject: string }
export type Changes = { files: Change[]; truncated: boolean; commits: Unpushed[] }
export type Diff = { kind: 'text'; text: string } | { kind: 'large' }

export const projectChanges = (project: string) => invoke<Changes>('project_changes', { project })
export const fileDiff = (project: string, path: string) => invoke<Diff>('file_diff', { project, path })
export const commitDiff = (project: string, hash: string) => invoke<Diff>('commit_diff', { project, hash })

/** Versão nova publicada, ou null. */
export const checkUpdate = () => invoke<string | null>('check_update')
/** Baixa, instala e reabre o app. */
export const installUpdate = () => invoke<void>('install_update')

/** Abre no navegador; só http e https. */
export const openLink = (url: string) => invoke<void>('open_link', { url })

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
