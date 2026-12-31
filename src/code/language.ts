/** Nomes e extensões que o highlight.js não reconhece sozinho → linguagem. */
const KNOWN = new Map(
  Object.entries({
    xml: 'vue svelte astro',
    json: 'jsonc json5 webmanifest map bun.lock csv tsv',
    yaml: 'yarn.lock',
    ini: 'lock env example npmrc editorconfig properties conf gitmodules',
    ignore:
      'gitignore gitattributes dockerignore eslintignore prettierignore vercelignore npmignore _headers _redirects',
    bash: 'bashrc profile',
    powershell: 'psm1 psd1',
    accesslog: 'log',
    nsis: 'nsi nsh',
    dockerfile: 'dockerfile containerfile',
    makefile: 'makefile',
    // texto corrido: só títulos, listas e links ganham cor
    markdown: 'txt mdx license licence notice authors changelog readme',
  }).flatMap(([language, names]) => names.split(' ').map((name) => [name, language] as const)),
)

/** Linguagem do highlight.js para o arquivo, ou a própria extensão quando ela não está na lista. */
export function languageOf(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase()
  const first = name.split('.').find(Boolean) ?? ''
  const extension = name.slice(name.lastIndexOf('.') + 1)
  // .env.local e Dockerfile.dev valem pelo começo do nome
  const byStart = ['env', 'dockerfile'].includes(first) ? KNOWN.get(first) : undefined
  return byStart ?? KNOWN.get(name) ?? KNOWN.get(extension) ?? extension
}
