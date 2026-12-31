use crate::files::MAX_BYTES;
use crate::projects::{Commit, git, git_command};
use serde::Serialize;
use std::io::Read;
use std::path::{Component, Path};
use std::process::Stdio;

const MAX_FILES: usize = 2000;
/// Compara com nada quando o repositório ainda não tem commit.
const EMPTY_TREE: &str = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
/// Formato fixo, sem rodar programas que a configuração do git da pessoa ou do projeto peça.
const PLAIN: [&str; 8] = [
    "--no-ext-diff", "--no-textconv", "--no-color", "--submodule=short", "--src-prefix=a/", "--dst-prefix=b/", "--unified=3", "-M",
];

#[derive(Serialize, Debug, PartialEq)]
pub struct Changes {
    files: Vec<Change>,
    truncated: bool,
    /// ainda não enviados a nenhum remoto, do mais novo para o mais antigo (até 100)
    commits: Vec<Unpushed>,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Change {
    path: String,
    kind: Kind,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    /// fora do git ainda: não tem diff, abre como arquivo
    Untracked,
    Added,
    Modified,
    Deleted,
    Renamed,
    Conflict,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Unpushed {
    hash: String,
    #[serde(flatten)]
    commit: Commit,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Diff {
    Text { text: String },
    Large,
}

pub fn list(project: &Path) -> Result<Changes, String> {
    let mut files = parse_status(&git(project, &["status", "--porcelain=v1", "-z", "--untracked-files=all"])?);
    let truncated = files.len() > MAX_FILES;
    files.truncate(MAX_FILES);
    let log = ["log", "-n", "100", "--no-show-signature", "--format=%H %ct %s", "HEAD", "--not", "--remotes"];
    let commits = if has_head(project) { git(project, &log)?.lines().filter_map(parse_unpushed).collect() } else { Vec::new() };
    Ok(Changes { files, truncated, commits })
}

/// O que mudou num arquivo desde o último commit.
pub fn file(project: &Path, path: &str) -> Result<Diff, String> {
    if path.is_empty() || !Path::new(path).components().all(|c| matches!(c, Component::Normal(_))) {
        return Err(format!("O caminho {path} não é permitido."));
    }
    let base = if has_head(project) { "HEAD" } else { EMPTY_TREE };
    run(project, &["diff"], &[base, "--", path])
}

pub fn commit(project: &Path, hash: &str) -> Result<Diff, String> {
    if hash.len() < 7 || !hash.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err(format!("O commit {hash} não é válido."));
    }
    run(project, &["show", "--no-show-signature", "--format=", "--diff-merges=first-parent"], &[hash, "--"])
}

fn has_head(project: &Path) -> bool {
    git(project, &["rev-parse", "--verify", "--quiet", "HEAD"]).is_ok()
}

fn run(project: &Path, command: &[&str], what: &[&str]) -> Result<Diff, String> {
    let failed = |e: std::io::Error| format!("Não deu para rodar o git: {e}");
    let mut child = git_command(project)
        .args(["--literal-pathspecs", "-c", "core.quotepath=false"])
        .args(command)
        .args(PLAIN)
        .args(what)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(failed)?;
    let mut out = Vec::new();
    let read = child.stdout.take().expect("stdout do git").take(MAX_BYTES + 1).read_to_end(&mut out);
    // a leitura já fechou a saída, e o git termina sozinho; matar o git.exe deixaria vivo o git que ele abre
    let status = child.wait().map_err(failed)?;
    if out.len() as u64 > MAX_BYTES {
        return Ok(Diff::Large);
    }
    read.map_err(failed)?;
    if !status.success() {
        return Err("O git não conseguiu mostrar esta alteração.".into());
    }
    Ok(Diff::Text { text: String::from_utf8_lossy(&out).into_owned() })
}

fn parse_status(out: &str) -> Vec<Change> {
    let mut parts = out.split('\0');
    let mut files = Vec::new();
    while let Some(entry) = parts.next() {
        let (Some(state), Some(path)) = (entry.get(..2), entry.get(3..)) else { continue };
        let has = |c| state.contains(c);
        let kind = match state {
            "??" => Kind::Untracked,
            "AA" | "DD" => Kind::Conflict,
            _ if has('U') => Kind::Conflict,
            _ if has('R') || has('C') => Kind::Renamed,
            _ if has('D') => Kind::Deleted,
            _ if has('A') => Kind::Added,
            _ => Kind::Modified,
        };
        // o nome antigo vem logo depois do novo
        if has('R') || has('C') {
            parts.next();
        }
        files.push(Change { path: path.to_string(), kind });
    }
    files
}

fn parse_unpushed(line: &str) -> Option<Unpushed> {
    let (hash, rest) = line.split_once(' ')?;
    Some(Unpushed { hash: hash.to_string(), commit: Commit::parse(rest)? })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn status_separa_os_tipos_e_pula_o_nome_antigo() {
        let out = " M a b.ts\0?? novo/é.ts\0R  depois.ts\0antes.ts\0 D fora.ts\0UU x\0AM y\0";
        let got: Vec<_> = parse_status(out).into_iter().map(|c| (c.path, c.kind)).collect();
        let want = [
            ("a b.ts", Kind::Modified),
            ("novo/é.ts", Kind::Untracked),
            ("depois.ts", Kind::Renamed),
            ("fora.ts", Kind::Deleted),
            ("x", Kind::Conflict),
            ("y", Kind::Added),
        ];
        assert_eq!(got, want.map(|(p, k)| (p.to_string(), k)));
    }

    #[test]
    fn alteracoes_de_verdade() {
        let dir = std::env::temp_dir().join(format!("visualizador-diff-{}", std::process::id()));
        fs::create_dir_all(dir.join("s")).unwrap();
        let text = |d: Result<Diff, String>| match d {
            Ok(Diff::Text { text }) => text,
            other => panic!("{other:?}"),
        };
        git(&dir, &["init", "-b", "main"]).unwrap();
        fs::write(dir.join("s/[a].txt"), "um\n").unwrap();
        git(&dir, &["add", "."]).unwrap();
        let first = list(&dir).unwrap();
        let before_commit = text(file(&dir, "s/[a].txt"));
        let save = ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-m", "um: dois"];
        git(&dir, &save).unwrap();
        fs::write(dir.join("s/[a].txt"), "dois\n").unwrap();
        fs::write(dir.join("s/b.txt"), "x").unwrap();
        // um diff externo configurado não pode rodar
        git(&dir, &["config", "diff.external", "nao-existe"]).unwrap();
        let after = list(&dir).unwrap();
        let changed = text(file(&dir, "s/[a].txt"));
        let shown = text(commit(&dir, &after.commits[0].hash));
        let refused = [file(&dir, "../x"), file(&dir, ""), commit(&dir, "--output=x"), commit(&dir, "HEAD")].map(|r| r.is_err());
        fs::write(dir.join("s/[a].txt"), "x\n".repeat(MAX_BYTES as usize)).unwrap();
        let large = file(&dir, "s/[a].txt");
        fs::remove_dir_all(&dir).unwrap();

        assert_eq!((first.files[0].kind == Kind::Added, first.commits.len()), (true, 0));
        assert!(before_commit.contains("+um"));
        let kinds: Vec<_> = after.files.iter().map(|c| (c.path.as_str(), &c.kind)).collect();
        assert_eq!(kinds, [("s/[a].txt", &Kind::Modified), ("s/b.txt", &Kind::Untracked)]);
        assert!(changed.contains("-um\n+dois"), "{changed}");
        assert!(shown.contains("+++ b/s/[a].txt"), "{shown}");
        assert_eq!(refused, [true; 4]);
        assert_eq!(large, Ok(Diff::Large));
    }
}
