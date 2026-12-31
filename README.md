# Visualizador de Projetos

App desktop para Windows que mostra os projetos de `D:\estudos` num só lugar. É somente leitura: nunca altera os projetos.

## O que faz

- **Projetos em lista ou em quadros**, com stack, branch, alterações pendentes, commits sem push e último commit.
- **Busca** por nome, stack ou branch (Ctrl+K) e filtros: pendentes, sem remoto e sem git.
- **Quadros** com o ícone do projeto e uma imagem que você escolhe.
- **Leitor de código** no próprio app: árvore de arquivos, busca por nome ou conteúdo, cores em todos os arquivos de
  texto de até 1 MB e sete temas.
- **Atalhos** para abrir o projeto no Termo, no Explorador de Arquivos ou no repositório remoto.

A lista se atualiza com F5 e quando a janela volta ao foco.

## Desenvolvimento

Precisa de [Bun](https://bun.sh), Rust (a versão está em `rust-toolchain.toml`), git e dos
[pré-requisitos do Tauri](https://tauri.app/start/prerequisites/).

```sh
bun install
bun run dev        # app em desenvolvimento
bun run build:web  # necessário uma vez antes do check, num clone novo
bun run check      # tipos, Biome, clippy e testes
bun run build      # exe e instalador em src-tauri/target/release
```

A pasta listada é fixa: `ROOT`, em `src-tauri/src/projects.rs`.

Feito com Tauri 2, React 19 e shadcn/ui. As regras do código estão no [CLAUDE.md](CLAUDE.md) e as decisões visuais no
[DESIGN.md](DESIGN.md).
