# Visualizador de Projetos

App Tauri 2 + React que lista os projetos de `D:\estudos` (somente leitura). Visual e decisões em `DESIGN.md`.

## Comandos
- `bun run tauri dev`: abre o app em desenvolvimento (porta 1440)
- `bun run test`: testes da tela · `cd src-tauri && cargo test`: testes do Rust
- `bun run build`: checa os tipos e gera a tela · `bun run tauri build`: gera o exe e o instalador

## Regras
- O git dos projetos roda sempre com `--no-optional-locks` e só com comandos de leitura.
- A pasta vem de `ROOT` em `src-tauri/src/projects.rs`.
