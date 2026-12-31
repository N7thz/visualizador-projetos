export type DiffLine = { kind: 'same' | 'add' | 'del'; old?: number; new?: number; text: string }
export type Hunk = { title: string; lines: DiffLine[] }
export type DiffFile = { path: string; hunks: Hunk[]; note?: string }

/** Caminho de `--- a/x` e `+++ b/x`; null para /dev/null. */
function headerPath(line: string) {
  const path = line.slice(4).replace(/\t.*$/, '').replace(/^"|"$/g, '')
  return path === '/dev/null' ? null : path.slice(2)
}

/** Lê a saída do `git diff`; as contagens do cabeçalho dizem onde cada bloco acaba. */
export function parseDiff(text: string) {
  const files: DiffFile[] = []
  let file: DiffFile | undefined
  let hunk: Hunk | undefined
  let [oldLine, newLine, oldLeft, newLeft] = [0, 0, 0, 0]
  for (const line of text.split('\n')) {
    if (hunk && (oldLeft > 0 || newLeft > 0)) {
      const body = line.slice(1).replace(/\r$/, '')
      if (line[0] === '+') {
        hunk.lines.push({ kind: 'add', new: newLine++, text: body })
        newLeft--
      } else if (line[0] === '-') {
        hunk.lines.push({ kind: 'del', old: oldLine++, text: body })
        oldLeft--
      } else if (line[0] !== '\\') {
        hunk.lines.push({ kind: 'same', old: oldLine++, new: newLine++, text: body })
        oldLeft--
        newLeft--
      }
      continue
    }
    if (line.startsWith('diff --git ')) {
      // só vale quando não há linhas --- e +++ (binário, troca de permissão)
      const names = line.slice('diff --git '.length)
      file = { path: names.slice(Math.ceil(names.length / 2) + 2), hunks: [] }
      hunk = undefined
      files.push(file)
      continue
    }
    if (!file) continue
    const at = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$/.exec(line)
    if (at) {
      oldLine = Number(at[1])
      newLine = Number(at[3])
      oldLeft = Number(at[2] ?? 1)
      newLeft = Number(at[4] ?? 1)
      hunk = { title: at[5] ?? '', lines: [] }
      file.hunks.push(hunk)
    } else if (line.startsWith('--- ') || line.startsWith('+++ ')) file.path = headerPath(line) ?? file.path
    else if (line.startsWith('rename to ')) {
      file.path = line.slice('rename to '.length)
      file.note = 'Arquivo renomeado, sem mudança no conteúdo.'
    } else if (line.startsWith('Binary files ')) file.note = 'Arquivo binário alterado.'
    else if (line.startsWith('new mode ')) file.note ??= 'Só a permissão do arquivo mudou.'
  }
  return files
}

/** Divide por linha o HTML colorido, fechando e reabrindo as marcas que passam de uma linha para outra. */
export function splitHtml(html: string) {
  let open: string[] = []
  return html.split('\n').map((line) => {
    const start = open.join('')
    for (const [tag] of line.matchAll(/<\/?span[^>]*>/g)) {
      open = tag === '</span>' ? open.slice(0, -1) : [...open, tag]
    }
    return start + line + '</span>'.repeat(open.length)
  })
}
