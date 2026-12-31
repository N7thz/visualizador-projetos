/** Opções tiradas do que os projetos de D:\estudos mais usam. `text` é como a escolha aparece no prompt. */
export const TYPES = {
  web: { label: 'App web', base: 'Next.js (App Router), React e TypeScript' },
  desktop: { label: 'App desktop', base: 'Tauri 2 (Rust), React, Vite e TypeScript' },
  site: { label: 'Site simples', base: 'Vite, React e TypeScript, sem backend' },
}
export type Type = keyof typeof TYPES

export const GROUPS = { ui: 'Interface', data: 'Dados', quality: 'Qualidade', host: 'Hospedagem' }
export type Group = keyof typeof GROUPS

type Option = {
  id: string
  group: Group
  label: string
  text: string
  types: Type[]
  /** já vem marcada nestes tipos */
  on: Type[]
  /** só uma das opções com o mesmo valor pode ficar marcada */
  only?: string
  /** precisa de uma destas; sem nenhuma, entra a primeira */
  needs?: string[]
}
const ALL: Type[] = ['web', 'desktop', 'site']

export const OPTIONS: Option[] = [
  { id: 'tailwind', group: 'ui', label: 'Tailwind', text: 'Tailwind CSS 4', types: ALL, on: ALL },
  {
    id: 'shadcn',
    group: 'ui',
    label: 'shadcn/ui',
    text: 'shadcn/ui com Base UI e ícones do lucide-react',
    types: ALL,
    on: ALL,
    needs: ['tailwind'],
  },
  { id: 'themes', group: 'ui', label: 'Claro e escuro', text: 'Temas claro e escuro', types: ALL, on: ['web'] },
  { id: 'motion', group: 'ui', label: 'Motion', text: 'Motion para animações', types: ALL, on: [] },
  {
    id: 'postgres',
    group: 'data',
    label: 'PostgreSQL',
    text: 'PostgreSQL com Prisma',
    types: ['web'],
    on: ['web'],
    only: 'db',
  },
  { id: 'sqlite', group: 'data', label: 'SQLite', text: 'SQLite com Prisma', types: ['web'], on: [], only: 'db' },
  {
    id: 'auth',
    group: 'data',
    label: 'Login',
    text: 'Better Auth para login',
    types: ['web'],
    on: ['web'],
    needs: ['postgres', 'sqlite'],
  },
  {
    id: 'forms',
    group: 'data',
    label: 'Formulários',
    text: 'React Hook Form com Zod nos formulários',
    types: ALL,
    on: ['web'],
  },
  { id: 'query', group: 'data', label: 'TanStack Query', text: 'TanStack Query', types: ALL, on: ['web'] },
  { id: 'nuqs', group: 'data', label: 'nuqs', text: 'nuqs para o estado na URL', types: ['web'], on: [] },
  { id: 'biome', group: 'quality', label: 'Biome', text: 'Biome para lint e formatação', types: ALL, on: ALL },
  { id: 'tests', group: 'quality', label: 'Testes', text: 'Testes com bun test', types: ALL, on: ALL },
  { id: 'e2e', group: 'quality', label: 'Playwright', text: 'Playwright para testes de tela', types: ALL, on: [] },
  { id: 'ci', group: 'quality', label: 'CI', text: 'CI no GitHub Actions', types: ALL, on: [] },
  {
    id: 'vercel',
    group: 'host',
    label: 'Vercel',
    text: 'Hospedagem na Vercel',
    types: ['web', 'site'],
    on: [],
    only: 'host',
  },
  {
    id: 'cloudflare',
    group: 'host',
    label: 'Cloudflare',
    text: 'Hospedagem na Cloudflare',
    types: ['web', 'site'],
    on: [],
    only: 'host',
  },
]

export const defaults = (type: Type) => OPTIONS.filter((o) => o.on.includes(type)).map((o) => o.id)

/** Marca ou desmarca uma opção, levando junto o que ela precisa ou o que precisa dela. */
export function toggleOption(selected: string[], id: string) {
  const option = OPTIONS.find((o) => o.id === id)
  if (!option) return selected
  const met = (needs: string[] | undefined, list: string[]) => !needs || needs.some((n) => list.includes(n))
  if (selected.includes(id)) {
    const rest = selected.filter((s) => s !== id)
    return rest.filter((s) => met(OPTIONS.find((o) => o.id === s)?.needs, rest))
  }
  const rivals = option.only ? OPTIONS.filter((o) => o.only === option.only).map((o) => o.id) : []
  const next = [...selected.filter((s) => !rivals.includes(s)), id]
  return option.needs?.[0] && !met(option.needs, next) ? [...next, option.needs[0]] : next
}

/** Nome da pasta e do pacote: "Meu Café 2" → "meu-cafe-2". */
export const slug = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

type Choice = { name: string; path: string; type: Type; about: string; selected: string[] }

export function buildPrompt({ name, path, type, about, selected }: Choice) {
  const stack = OPTIONS.filter((o) => o.types.includes(type) && selected.includes(o.id)).map((o) => o.text)
  const has = (id: string) => selected.includes(id)
  const checks = ['typecheck', has('biome') && 'Biome', has('tests') && 'testes'].filter(Boolean).join(', ')
  return `Crie o projeto "${name}" na pasta ${path}.

## O que ele faz
${about.trim() || 'Ainda não defini. Antes de começar, me pergunte o que o app deve fazer e quem vai usar.'}

## Stack
${[`${TYPES[type].base}`, 'Bun como gerenciador de pacotes', ...stack].map((s) => `- ${s}`).join('\n')}

Use a versão estável mais recente de cada pacote, conferida no registro, e a documentação atual. Não acrescente outras dependências sem me perguntar.

## Como fazer
1. Se a pasta já existir com arquivos, pare e me avise.
2. Mostre um plano curto, com as telas${has('postgres') || has('sqlite') ? ' e os dados' : ''} principais, e espere eu aprovar.
3. Monte a base com as ferramentas oficiais de criação e confira que o app abre antes de seguir.
4. Faça a primeira versão com o mínimo que cumpre o que está em "O que ele faz".

## Regras
- Textos da interface em português do Brasil, curtos e diretos.
- Script \`check\` no package.json com ${checks}; rode-o, junto com o build, antes de dizer que terminou.
- CLAUDE.md com os comandos do projeto e onde fica cada coisa, DESIGN.md com as decisões visuais e README.md curto.
- Segredos só em \`.env\`, fora do git, com um \`.env.example\` sem valores.
- Inicie o git, mas só faça commit, crie o repositório remoto ou publique quando eu pedir.
`
}
