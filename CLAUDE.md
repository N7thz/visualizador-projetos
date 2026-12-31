# Visualizador de Projetos: regras para quem trabalha neste repositório

App desktop para Windows que lista os projetos de `D:\estudos` (e de outras pastas escolhidas no app), somente leitura: Tauri 2 (Rust, `src-tauri/`) e
React 19 (`src/`). O DESIGN.md tem as regras visuais e as decisões. Estas regras seguem as do Termo.

## Validar

- `bun run check` antes de commitar: typecheck, Biome, clippy com `-D warnings` e todos os testes (bun e cargo). O CI
  roda o mesmo.
- Testes do frontend ficam ao lado do código (`*.test.ts`); os do Rust, num `mod tests` no próprio arquivo.
- O clippy e os testes do Rust precisam da pasta `dist`: num clone novo, rode `bun run build:web` antes.
- Rust fixo em `rust-toolchain.toml`. Para subir a versão, troque lá e corrija os avisos novos do clippy no mesmo commit.
- Fim de linha LF (`.gitattributes`). O Biome falha com CRLF; `bun run format` corrige a formatação.
- `bun run dev` abre o app em desenvolvimento (porta 1440); `bun run build` gera o exe e o instalador.

## Onde mexer

- **Chamada nova ao backend**: o comando `#[tauri::command]` vai em `src-tauri/src/main.rs`, entra no
  `generate_handler!` e ganha a função tipada em `src/ipc.ts`. O frontend nunca chama `invoke` direto.
- **Dado novo do projeto**: leitura em `src-tauri/src/projects.rs`, tipo em `src/projects.ts`.
- **Imagens dos quadros**: `src-tauri/src/images.rs` (lista de nomes de ícone procurados e previews guardados).
- **Leitor de código**: tela em `src/CodeScreen.tsx`, texto colorido em `src/code/`, leitura e busca em `src-tauri/src/files.rs`.
  JS e TS são coloridos pelo Lezer e o resto pelo highlight.js, com as mesmas classes; nome de arquivo não reconhecido entra em `language.ts`.
- **Temas**: `src/theme/`. O `themes.json` é gerado dos temas do Termo com `bun run temas`; não edite à mão. O Padrão está no
  `src/styles.css`.
- **Scripts dos projetos**: `script_command` em `src-tauri/src/projects.rs` e `run_script` em `main.rs`.
- **Novo projeto**: opções de stack e texto do prompt em `src/newProject.ts`; tela em `src/NewProjectScreen.tsx`.
- **Versão nova**: `bun run release X.Y.Z` e push da tag; o `release.yml` compila, assina e publica. O app lê o `latest.json`
  da última release (`src-tauri/src/updater.rs`). A chave de assinatura não pode ser trocada: os apps instalados só aceitam ela.
- **Alterações e diff**: `src-tauri/src/changes.rs`, `src/ChangesList.tsx` e `src/code/DiffView.tsx`.
- **Markdown**: `src/code/Markdown.tsx`; HTML embutido é ignorado e link nunca navega a janela do app.
- **Scripts rodando**: `src-tauri/src/running.rs`, pelos processos. Os que pedem confirmação: `isRisky` em `src/projects.ts`.
- **Pastas listadas**: `src-tauri/src/roots.rs` (`pastas.json` na configuração do app; a padrão é `D:\estudos`).
- **Telas**: `src/App.tsx` empilha lista, busca global e leitor; a coberta continua montada para guardar rolagem e foco.

## Interface

- Todo texto em português do Brasil, curto e direto.
- Componentes do shadcn (Base UI) em `src/components/ui`; para outro, `bunx --bun shadcn@latest add <nome>`. Use o que já
  existe antes de escrever marcação própria.
- Mudanças nossas nesses arquivos, a manter ao atualizar: `table.tsx` (sem overflow), `toggle.tsx` (contorno do ativo),
  `alert.tsx` (variante `warning`), `toast.tsx` e `spinner.tsx` (textos em português),
  `scroll-area.tsx` (barra nativa escondida por classe, barra mais visível e foco por dentro), `button.tsx` (variante `close`). O Biome ignora essa pasta.
- Cores só pelos tokens do `src/styles.css`. Nunca hex fixo em componente. Há temas claros e escuros: confira nos dois.
- Confira mudança visual no app compilado (`bun run build`): a CSP só vale nele e bloqueia `<style>` embutido por biblioteca.
- Respeitar "reduzir movimento". Ícones de `lucide-react`.

## Segurança

- O app nunca altera os projetos: git só com comandos de leitura e `--no-optional-locks`.
- Dado que vem de fora (nome de pasta, remoto do git) nunca chega a um sink privilegiado sem validação: só abre pasta
  que está direto numa das pastas da lista, e do remoto só sai URL https sem credencial.
- O leitor só lê arquivo que, depois de seguir links, continue dentro do projeto e fora do `.git`.
- Programa externo recebe o caminho como argumento, nunca por uma linha de shell. O `termo run` digita o comando no shell:
  só vai para ele script que existe no package.json e com nome de caracteres seguros.

## Não mexer

- Não reabrir a escolha do Tauri.
