import { expect, test } from 'bun:test'
import { parseDiff, splitHtml } from './diff'

const DIFF = `diff --git a/src/a b.ts b/src/a b.ts
index 1..2 100644
--- a/src/a b.ts\t
+++ b/src/a b.ts\t
@@ -10,3 +10,3 @@ function x() {
 igual
--- parece cabeçalho
+++ também parece
 fim
@@ -30 +30,2 @@
-um
\\ No newline at end of file
+um
+dois
diff --git a/img.png b/img.png
index 1..2 100644
Binary files a/img.png and b/img.png differ
diff --git a/velho.ts b/velho.ts
deleted file mode 100644
--- a/velho.ts
+++ /dev/null
@@ -1 +0,0 @@
-x
diff --git a/de.ts b/para-ca.ts
similarity index 100%
rename from de.ts
rename to para-ca.ts
`

test('lê arquivos, blocos e números de linha', () => {
  const files = parseDiff(DIFF)
  expect(files.map((f) => f.path)).toEqual(['src/a b.ts', 'img.png', 'velho.ts', 'para-ca.ts'])
  expect(files[0]?.hunks.map((h) => h.title)).toEqual(['function x() {', ''])
  expect(files[0]?.hunks[0]?.lines).toEqual([
    { kind: 'same', old: 10, new: 10, text: 'igual' },
    { kind: 'del', old: 11, text: '-- parece cabeçalho' },
    { kind: 'add', new: 11, text: '++ também parece' },
    { kind: 'same', old: 12, new: 12, text: 'fim' },
  ])
  expect(files[0]?.hunks[1]?.lines.map((l) => l.new)).toEqual([undefined, 30, 31])
  expect(files[1]?.note).toBe('Arquivo binário alterado.')
  expect(files[2]?.hunks[0]?.lines).toEqual([{ kind: 'del', old: 1, text: 'x' }])
  expect(parseDiff('')).toEqual([])
})

test('divide o HTML colorido sem deixar marca aberta', () => {
  expect(splitHtml('<span class="a">um\n<span class="b">dois</span>\n</span>x')).toEqual([
    '<span class="a">um</span>',
    '<span class="a"><span class="b">dois</span></span>',
    '<span class="a"></span>x',
  ])
})
