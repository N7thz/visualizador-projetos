import { invoke } from "@tauri-apps/api/core";
import { Code, ExternalLink, Folder, RefreshCw, Search, SquareTerminal, TriangleAlert, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ago, FILTERS, type Filter, gitError, gitOf, matches, pendingText, type Project, select } from "./projects";

const TARGETS = [
  { id: "vscode", label: "Abrir no VS Code", Icon: Code },
  { id: "termo", label: "Abrir no Termo", Icon: SquareTerminal },
  { id: "explorer", label: "Abrir a pasta", Icon: Folder },
  { id: "remote", label: "Abrir o repositório no navegador", Icon: ExternalLink },
];

export function App() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [openError, setOpenError] = useState("");
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const search = useRef<HTMLInputElement>(null);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      setProjects(await invoke<Project[]>("list_projects"));
      setLoadError("");
    } catch (e) {
      setLoadError(String(e));
    }
    busy.current = false;
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const onKey = (e: KeyboardEvent) => {
      const find = e.ctrlKey && ["f", "k"].includes(e.key.toLowerCase());
      if (!find && e.key !== "F5") return;
      e.preventDefault();
      if (find) search.current?.select();
      else load();
    };
    window.addEventListener("focus", load);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("focus", load);
      window.removeEventListener("keydown", onKey);
    };
  }, [load]);

  const open = (name: string, target: string) => {
    setOpenError("");
    invoke("open_project", { name, target }).catch((e) => setOpenError(`${name}: ${e}`));
  };
  const openRoot = () => {
    setOpenError("");
    invoke("open_root").catch((e) => setOpenError(String(e)));
  };
  const clear = () => {
    setQuery("");
    setFilter("all");
    search.current?.focus();
  };

  const shown = projects && select(projects, query, filter);

  return (
    <>
      <header className="bar">
        <h1>Projetos</h1>
        <label className="search">
          <Search size={16} aria-hidden />
          <input
            ref={search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            placeholder="Buscar por nome, stack ou branch"
            aria-label="Buscar projetos"
            spellCheck={false}
          />
          <kbd>Ctrl K</kbd>
        </label>
        <div className="filters" role="group" aria-label="Filtrar projetos">
          {(Object.keys(FILTERS) as Filter[]).map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {FILTERS[f]} <span className="count">{projects ? projects.filter((p) => matches(p, f)).length : "–"}</span>
            </button>
          ))}
        </div>
        <button type="button" className="icon" onClick={load} aria-label="Atualizar" title="Atualizar (F5)" aria-busy={loading}>
          <RefreshCw size={16} className={loading ? "spin" : ""} />
        </button>
      </header>

      {loadError && projects && (
        <div className="banner" role="alert">
          <TriangleAlert size={16} aria-hidden />
          <span>Não deu para atualizar; a lista pode estar antiga. {loadError}</span>
          <button type="button" className="button" onClick={load}>Tentar de novo</button>
        </div>
      )}

      <main>
        {shown?.length ? (
          <table>
            <thead>
              <tr>
                <th className="c-name">Projeto</th>
                <th className="c-stack">Stack</th>
                <th className="c-branch">Branch</th>
                <th className="c-state">Pendências</th>
                <th>Último commit</th>
                <th className="c-open">Abrir</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <Row key={p.name} project={p} onOpen={open} />
              ))}
            </tbody>
          </table>
        ) : shown ? (
          projects!.length ? (
            <Empty title="Nada encontrado" text="Nenhum projeto combina com a busca e o filtro." action="Limpar busca e filtro" onAction={clear} />
          ) : (
            <Empty title="Nenhum projeto" text="A pasta D:\estudos está vazia." action="Abrir pasta" onAction={openRoot} />
          )
        ) : loadError ? (
          <Empty title="Não deu para ler os projetos" text={loadError} action="Tentar de novo" onAction={load} />
        ) : (
          <div className="skeleton" role="status" aria-label="Carregando projetos">
            {Array.from({ length: 12 }, (_, i) => <div key={i}><span /></div>)}
          </div>
        )}
      </main>

      {openError && (
        <div className="toast" role="alert">
          <TriangleAlert size={16} aria-hidden />
          <span>{openError}</span>
          <button type="button" className="icon" aria-label="Fechar aviso" onClick={() => setOpenError("")}><X size={16} /></button>
        </div>
      )}
    </>
  );
}

function Row({ project: p, onOpen }: { project: Project; onOpen: (name: string, target: string) => void }) {
  const git = gitOf(p);
  const error = gitError(p);
  const commit = git?.last_commit;
  const state = git ? pendingText(git) : error ? "Erro no git" : "Sem git";
  return (
    <tr>
      <th scope="row" title={p.path}>{p.name}</th>
      <td className="muted" title={p.stack.join(", ")}>{p.stack.join(", ") || "–"}</td>
      <td className="mono" title={git?.branch ?? undefined}>{git ? (git.branch ?? "HEAD solto") : "–"}</td>
      <td className={error ? "error" : matches(p, "pending") ? "warn" : "muted"} title={error ?? state}>{state}</td>
      <td className="commit">
        {commit ? (
          <div>
            <time dateTime={new Date(commit.time * 1000).toISOString()} title={new Date(commit.time * 1000).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}>
              {ago(commit.time)}
            </time>
            <span title={commit.subject}>{commit.subject}</span>
          </div>
        ) : (
          <span className="muted" title={error ?? undefined}>{git ? "Nenhum commit" : (error ?? "–")}</span>
        )}
      </td>
      <td className="open">
        {TARGETS.map(({ id, label, Icon }) => {
          const off = id === "remote" && !git?.url;
          const title = off ? "Sem repositório remoto" : label;
          return (
            <button key={id} type="button" className="icon" disabled={off} title={title} aria-label={`${title}: ${p.name}`} onClick={() => onOpen(p.name, id)}>
              <Icon size={16} />
            </button>
          );
        })}
      </td>
    </tr>
  );
}

function Empty({ title, text, action, onAction }: { title: string; text: string; action: string; onAction: () => void }) {
  return (
    <div className="empty">
      <Folder size={24} aria-hidden />
      <h2>{title}</h2>
      <p>{text}</p>
      <button type="button" className="button primary" onClick={onAction}>{action}</button>
    </div>
  );
}
