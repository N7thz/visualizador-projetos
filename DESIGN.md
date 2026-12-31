# DESIGN.md · Visualizador de Projetos

> Se este arquivo e o código discordarem, o código vale até a pessoa decidir. Registre o conflito em Perguntas em aberto.

## Product

App desktop (Tauri 2 + React) para Windows, de uso pessoal. Lista os projetos de `D:\estudos` com stack, estado do git e último commit, com atalhos para abrir cada um.
Tela mais usada: a lista de projetos. Tarefa principal: ver o que ficou sem commit, sem push ou parado, e abrir o projeto certo em poucos segundos. (assumed)
Somente leitura: o app nunca altera os projetos. (assumed)

## Audience and voice

Uma pessoa só, desenvolvedora, no próprio PC. Português (Brasil), textos curtos e diretos, sem exclamações nem emojis.
Datas relativas na lista ("há 3 dias") e completas ao passar o mouse (30/12/2026 22:48). Caminhos do Windows (`D:\estudos`).

## Mood

Palavras: preciso, denso, contido (do estilo escolhido).
Nunca como: dashboard SaaS genérico (cards brancos, sombra em tudo, KPIs gigantes), neon/gamer. (assumed: vem do DESIGN.md do Jupter Explorer)

## Brand

Base: estilo [Linear Precision Dark](https://designmd.app.br/library/linear-precision-dark). Sem logo próprio.
Os componentes são do shadcn (`src/components/ui`). A tabela usa os nomes do estilo; no `src/styles.css` eles são: `--bg` → `--background`, `--panel` → `--card`, `--surface` → `--muted`/`--popover`, `--text` → `--foreground`, `--muted` → `--muted-foreground`, `--accent` → `--selected`, `--accent-fill` → `--primary`, `--focus` → `--ring`, `--warn` → `--warning`, `--error` → `--destructive`.

| Token           | Valor                    | Uso                                                                                    |
| --------------- | ------------------------ | -------------------------------------------------------------------------------------- |
| `--bg`          | `#08090a`                | fundo da janela                                                                        |
| `--panel`       | `#0f1011`                | barra superior e lateral                                                               |
| `--surface`     | `#191a1b`                | linha em hover, campo, menu                                                            |
| `--text`        | `#f7f8f8`                | texto principal                                                                        |
| `--muted`       | `#8a8f98`                | texto secundário (assumed)                                                             |
| `--accent`      | `#5e6ad2`                | seleção                                                                                |
| `--accent-fill` | `#5561cc`                | fundo do botão principal; mais escuro que o acento para o texto passar em AA (assumed) |
| `--focus`       | `#828fff`                | anel de foco, 2px                                                                      |
| `--border`      | `rgba(255,255,255,0.08)` | divisórias                                                                             |
| `--warn`        | `#e8b546`                | alterações sem commit, commits sem push (assumed)                                      |
| `--error`       | `#f87171`                | falha ao ler um projeto (assumed)                                                      |

- Fonte: Inter Variable (`cv01`, `ss03`, peso 510 nos rótulos), embutida. JetBrains Mono só para branch e caminhos.
- Escala: 20 título, 14 texto da lista, 12 secundário. O estilo original pede 16 e títulos grandes, que servem para site, não para lista densa. (assumed)
- Espaço em múltiplos de 4px; linhas de 44px; cantos de 8px (6px em controles). (assumed)

## References

- Linear — pegar: lista densa, bordas quase invisíveis, acento único, uso pelo teclado; evitar: hero, zigue-zague e textos de site. (assumed)
- Jupter Explorer e Termo (apps próprios) — pegar: busca instantânea e abrir projetos no Termo; evitar: gradiente de fundo e translucidez, que não combinam com este estilo. (assumed)

## Constraints

- Windows 10/11, WebView2. Janela a partir de 900 × 600.
- O tema Padrão é escuro, como o estilo recomenda; os outros, inclusive claros, são escolha da pessoa.
- Contraste AA; tudo acessível pelo teclado; estado nunca indicado só por cor.
- Ícones: lucide-react. Movimento: só transições de 150 a 200ms, desligadas com "reduzir movimento".

## Decisions log

- 2026-12-30 — Projeto novo; função principal: painel dos projetos.
- 2026-12-30 — Visual Linear Precision Dark, escolhido entre quatro opções.
- 2026-12-30 — App desktop em Tauri, em vez de página local.
- 2026-12-30 — Lista densa em vez de cards; só tema escuro; app somente leitura (aprovado com o brief).
- 2026-12-30 — Lista ordenada pelo último commit; "sem push" conta commits que não estão em nenhum remoto; projeto sem remoto não entra em Pendentes só por isso.
- 2026-12-30 — Atualiza ao voltar para a janela, sem observar os arquivos o tempo todo.
- 2026-12-30 — Componentes do shadcn (base-nova, sobre Base UI) com os tokens deste arquivo; saíram os estilos próprios. Dicas nos botões viraram Tooltip e o erro ao abrir virou Toast, que some em 10 s.
- 2026-12-30 — Visualização em quadros (grade de cards) como alternativa à lista; a lista continua o padrão e a última escolha fica lembrada.
- 2026-12-30 — Quadros mostram o ícone do próprio projeto e um preview escolhido pela pessoa, copiado para a pasta de dados do app (`%APPDATA%\dev.visualizador.projetos\previews`), nunca para o projeto.
- 2026-12-30 — Barra própria no lugar da nativa: título, modo de visualização, atualizar e controles da janela; busca e filtros na linha de baixo, para caber em 900 px. Rolagem com o ScrollArea do shadcn.
- 2026-12-30 — Leitor de código na mesma janela, só leitura, um arquivo por vez: árvore à esquerda, busca por nome ou conteúdo, Voltar na barra superior. Cores com highlight.js, que usa classes; o shiki usa `style` embutido, que a CSP bloqueia.
- 2026-12-30 — Todo arquivo de texto sai colorido, sem limite além de 1 MB. JS e TS usam o Lezer, porque o highlight.js perdia a cor no meio de JSX. "Ver código" ocupa o lugar do botão do VS Code; o VS Code fica só no aviso de arquivo que não dá para mostrar.
- 2026-12-31 — Tema global (interface e código), escolhido na barra superior com busca: Padrão, Sistema e todos os temas do Termo, inclusive a galeria TerminalSplash. A tabela acima vale para o Padrão. Substitui "só tema escuro". Cor com pouco contraste é ajustada até passar em AA.
- 2026-12-31 — Scripts do package.json num menu por projeto; clicar roda numa aba nova do Termo. O app continua sem alterar arquivos por conta própria.
- 2026-12-31 — Ligaduras da JetBrains Mono ligadas no leitor de código (`=>`, `!==`, `<=`); copiar continua dando o texto original.
- 2026-12-31 — Clicar nas pendências abre o leitor na aba Alterações, com o diff e os commits sem push. Só leitura: commit e push ficam no Termo.
- 2026-12-31 — Verde (`--code-string`) marca linha nova e script rodando; vermelho, linha apagada. Sempre com sinal ou texto junto.
- 2026-12-31 — Script que pode mexer em banco, servidor ou publicação pede confirmação; os outros rodam no clique.
- 2026-12-31 — Fixar e ocultar ficam no menu ⋮ de cada projeto; pastas e ocultos, no menu de opções da barra.
- 2026-12-31 — Teclado na lista: setas andam, Enter abre o código, T o Termo, A as alterações e S os scripts.
- 2026-12-31 — Projeto novo só gera o prompt, montado ao vivo ao lado das escolhas; o app não cria pastas. As opções vêm das stacks mais usadas em `D:\estudos`.

## Open questions

- Tudo marcado "(assumed)" acima.
- Pastas sem git (`mouse`, `rotas`, `kitesurf-teste`) aparecem na lista, com o estado "sem git"? (assumed: sim)
