/** Contrato tipado com o Rust (comandos em src-tauri/src/main.rs). Toda chamada ao Tauri passa por aqui. */
import { invoke } from '@tauri-apps/api/core'
import type { Project } from './projects'

export type Target = 'vscode' | 'termo' | 'explorer' | 'remote'

export const listProjects = () => invoke<Project[]>('list_projects')
export const openProject = (name: string, target: Target) => invoke<void>('open_project', { name, target })
/** Vazio quando o projeto não tem a imagem. */
export const projectImage = (name: string, kind: 'icon' | 'preview') =>
  invoke<ArrayBuffer>('project_image', { name, kind })
/** false se a pessoa cancelar o seletor. */
export const pickPreview = (name: string) => invoke<boolean>('pick_preview', { name })
export const removePreview = (name: string) => invoke<void>('remove_preview', { name })
export const openRoot = () => invoke<void>('open_root')
