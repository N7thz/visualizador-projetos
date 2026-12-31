import { expect, test } from 'bun:test'
import { highlight } from './highlight'
import { languageOf } from './language'

const text = (html: string) =>
  html.replace(/<[^>]*>/g, '').replace(/&(lt|gt|quot|#x27|amp);/g, (_, e) => {
    return { lt: '<', gt: '>', quot: '"', '#x27': "'", amp: '&' }[e as string] ?? ''
  })

test('linguagem pelo nome do arquivo', () => {
  const cases = {
    'src/App.tsx': 'tsx',
    'a/bun.lock': 'json',
    'Cargo.lock': 'ini',
    '.env.local': 'ini',
    'docker/Dockerfile.dev': 'dockerfile',
    LICENSE: 'markdown',
    '.gitignore': 'ignore',
    'a.b/Makefile': 'makefile',
  }
  for (const [path, language] of Object.entries(cases)) expect(languageOf(path)).toBe(language)
})

test('todo tipo de arquivo ganha cor e mantém o texto', () => {
  const cases = {
    'a.tsx': 'const A = <T,>(p: Props<T>) => (\n  <p title="x">\n    {/* <style> */}\n    &amp; {p.a < 2}\n  </p>\n)\n',
    'a.ts': 'const a = <string>b\n\n// fim',
    'schema.prisma': 'model User {\n  id Int @id @default(1)\n}\n',
    '.gitignore': '# build\ndist\n!dist/a\n',
    'a.csv': 'nome,"a, b",12',
    'a.rs': 'fn main() {}',
    'a.php': '<?php echo "<b>"; ?>',
    'a.bat': '@echo off\nrem oi',
    'a.lock': '[[package]]\nname = "x"',
    'script-sem-extensao': '#!/bin/bash\nif [ -f x ]; then echo "$HOME"; fi',
  }
  for (const [path, source] of Object.entries(cases)) {
    const html = highlight(path, source)
    expect(html).toContain('class="hljs-')
    expect(text(html)).toBe(source)
  }
})

test('JSX com tag em comentário não perde a cor do resto', () => {
  const html = highlight('a.tsx', 'const a = (\n  <p\n    // vai no <style>\n    id="x"\n  />\n)\nconst b = 1\n')
  expect(html).toContain('<span class="hljs-keyword">const</span> <span class="hljs-title">b</span>')
})

test('o conteúdo do arquivo sai sempre escapado', () => {
  const extensions =
    'ts tsx js jsx json rs toml css html svg vue md py go java sql sh ps1 yml prisma txt constructor zzz'
  for (const extension of extensions.split(' ')) {
    expect(highlight(`a.${extension}`, '<img src=x onerror=alert(1)>')).not.toContain('<img')
  }
})
