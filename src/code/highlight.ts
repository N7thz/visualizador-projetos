// Carregado só com import(), para as linguagens não pesarem na abertura do app.
import { highlightCode, tags as t, tagHighlighter } from '@lezer/highlight'
import { parser } from '@lezer/javascript'
import hljs, { type HLJSApi, type Language } from 'highlight.js'
import { languageOf } from './language'

// JS e TS vão pelo Lezer: o highlight.js se perde em JSX e deixa o resto do arquivo sem cor
const SCRIPT = new Map(
  Object.entries({ jsx: 'js mjs cjs jsx', ts: 'ts mts cts', 'ts jsx': 'tsx' }).flatMap(([dialect, extensions]) => {
    const configured = parser.configure({ dialect })
    return extensions.split(' ').map((extension) => [extension, configured] as const)
  }),
)

/** As mesmas classes do highlight.js, para um CSS só. */
const classes = tagHighlighter([
  { tag: [t.keyword, t.operatorKeyword, t.self], class: 'hljs-keyword' },
  { tag: [t.string, t.special(t.string), t.regexp], class: 'hljs-string' },
  { tag: [t.number, t.bool, t.null, t.atom], class: 'hljs-number' },
  { tag: t.comment, class: 'hljs-comment' },
  { tag: [t.typeName, t.className, t.namespace], class: 'hljs-type' },
  {
    tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.variableName)],
    class: 'hljs-title',
  },
  { tag: t.tagName, class: 'hljs-name' },
  { tag: [t.attributeName, t.propertyName, t.definition(t.propertyName)], class: 'hljs-attr' },
  { tag: t.meta, class: 'hljs-meta' },
])

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' }
const escapeHtml = (text: string) => text.replace(/[&<>]/g, (c) => ENTITIES[c] ?? c)

hljs.registerLanguage('ignore', (h) => ({
  name: 'Lista de caminhos',
  contains: [h.COMMENT(/^\s*#/, /$/), { scope: 'keyword', begin: /^!/ }, { scope: 'string', begin: /[^\s!#]\S*/ }],
}))
hljs.registerLanguage(
  'prisma',
  (h: HLJSApi): Language => ({
    name: 'Prisma',
    keywords: {
      keyword: 'model enum type view datasource generator',
      type: 'String Boolean Int BigInt Float Decimal DateTime Json Bytes Unsupported',
      literal: 'true false null',
    },
    contains: [
      h.C_LINE_COMMENT_MODE,
      h.QUOTE_STRING_MODE,
      h.C_NUMBER_MODE,
      { scope: 'built_in', begin: /@{1,2}[\w.]+/ },
      { scope: 'title', begin: /(?<=\b(?:model|enum|type|view|datasource|generator)\s+)\w+/ },
      { scope: 'attr', begin: /^\s*\w+(?=\s+[\w"[])(?<!\b(?:model|enum|type|view|datasource|generator))/ },
    ],
  }),
)

/** HTML do código com as cores; o conteúdo do arquivo sai sempre escapado. */
export function highlight(path: string, source: string) {
  const language = languageOf(path)
  const script = SCRIPT.get(language)
  if (script) {
    let html = ''
    highlightCode(
      source,
      script.parse(source),
      classes,
      (text, className) => {
        html += className ? `<span class="${className}">${escapeHtml(text)}</span>` : escapeHtml(text)
      },
      () => {
        html += '\n'
      },
    )
    return html
  }
  // extensão desconhecida: adivinha pelo começo do arquivo
  const known = hljs.getLanguage(language) ? language : hljs.highlightAuto(source.slice(0, 5000)).language
  return hljs.highlight(source, { language: known ?? 'markdown' }).value
}
