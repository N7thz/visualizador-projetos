#!/usr/bin/env bun
/**
 * bun run release 0.2.0         troca a versão nos arquivos, commita e cria a tag v0.2.0 (sem push)
 * bun run release --check v0.2.0   confere se a tag bate com a versão do código (usado pelo release.yml)
 */
import { readFileSync, writeFileSync } from 'node:fs'

const FILES = {
  'package.json': /("version": ")([^"]+)/,
  'src-tauri/tauri.conf.json': /("version": ")([^"]+)/,
  'src-tauri/Cargo.toml': /^(version = ")([^"]+)/m,
  'src-tauri/Cargo.lock': /(name = "visualizador-projetos"\nversion = ")([^"]+)/,
}
const read = (file: string) => readFileSync(`${import.meta.dir}/../${file}`, 'utf8')

function fail(message: string): never {
  console.error(`release: ${message}`)
  process.exit(1)
}
function git(...args: string[]) {
  const run = Bun.spawnSync(['git', ...args], { cwd: `${import.meta.dir}/..` })
  if (run.exitCode) fail(run.stderr.toString().trim())
  return run.stdout.toString().trim()
}

const [first = '', tag = ''] = process.argv.slice(2)
if (first === '--check') {
  for (const [file, version] of Object.entries(FILES)) {
    const found = version.exec(read(file))?.[2]
    if (`v${found}` !== tag) fail(`a tag é ${tag}, mas ${file} está em ${found}.`)
  }
} else {
  if (!/^\d+\.\d+\.\d+$/.test(first)) fail('use bun run release 0.2.0')
  if (git('status', '--porcelain')) fail('há mudanças sem commit.')
  if (git('tag', '--list', `v${first}`)) fail(`a tag v${first} já existe.`)
  for (const [file, version] of Object.entries(FILES)) {
    const text = read(file)
    if (!version.test(text)) fail(`não achei a versão em ${file}.`)
    writeFileSync(`${import.meta.dir}/../${file}`, text.replace(version, `$1${first}`))
  }
  git('commit', '-m', `chore: versão ${first}`, '--', ...Object.keys(FILES))
  git('tag', `v${first}`)
  console.log(`v${first} pronta. Para publicar: git push origin main v${first}`)
}
