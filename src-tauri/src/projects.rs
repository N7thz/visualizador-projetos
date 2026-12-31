use serde::Serialize;
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::{Component, Path, PathBuf};
use std::process::Command;

// shortcut: pasta fixa, virar configuração quando houver projetos em outro lugar
pub const ROOT: &str = r"D:\estudos";

#[derive(Serialize)]
pub struct Project {
    name: String,
    path: PathBuf,
    stack: Vec<&'static str>,
    /// None: a pasta não tem git
    git: Option<Result<Git, String>>,
}

#[derive(Serialize, Debug, PartialEq, Default)]
pub struct Git {
    /// None: HEAD solto
    branch: Option<String>,
    /// arquivos alterados ou novos
    dirty: usize,
    /// commits que não estão em nenhum remoto
    unpushed: usize,
    has_remote: bool,
    url: Option<String>,
    last_commit: Option<Commit>,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Commit {
    /// segundos desde 1970
    time: i64,
    subject: String,
}

pub fn list(root: &Path) -> Result<Vec<Project>, String> {
    let dirs: Vec<PathBuf> = fs::read_dir(root)
        .map_err(|e| format!("Não deu para ler {}: {e}", root.display()))?
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.is_dir() && !p.file_name().is_some_and(|n| n.to_string_lossy().starts_with(['.', '$'])))
        .collect();
    // o tempo é quase todo espera pelo git: uma thread por projeto
    Ok(std::thread::scope(|s| {
        let jobs: Vec<_> = dirs.iter().map(|d| s.spawn(|| read(d))).collect();
        jobs.into_iter().map(|j| j.join().expect("leitura do projeto")).collect()
    }))
}

/// Só aceita o nome de uma pasta que esteja direto na raiz.
pub fn resolve(root: &Path, name: &str) -> Result<PathBuf, String> {
    let mut parts = Path::new(name).components();
    let single = matches!((parts.next(), parts.next()), (Some(Component::Normal(_)), None));
    let path = root.join(name);
    if single && path.is_dir() { Ok(path) } else { Err(format!("A pasta {name} não existe mais.")) }
}

fn read(path: &Path) -> Project {
    Project {
        name: path.file_name().unwrap_or_default().to_string_lossy().into_owned(),
        path: path.to_path_buf(),
        stack: stack(path),
        git: path.join(".git").exists().then(|| read_git(path)),
    }
}

fn stack(path: &Path) -> Vec<&'static str> {
    let has = |f: &str| path.join(f).exists();
    let package: serde_json::Value =
        fs::read(path.join("package.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
    let dep = |n: &str| package["dependencies"].get(n).is_some() || package["devDependencies"].get(n).is_some();

    let mut out = Vec::new();
    let mut add = |yes: bool, label| if yes { out.push(label) };
    add(has("src-tauri"), "Tauri");
    add(dep("electron"), "Electron");
    add(dep("next"), "Next.js");
    add(dep("expo"), "Expo");
    add(dep("react") && !dep("next") && !dep("expo"), "React");
    add(dep("vue"), "Vue");
    add(dep("svelte"), "Svelte");
    add(has("Cargo.toml") && !has("src-tauri"), "Rust");
    add(has("pyproject.toml") || has("requirements.txt"), "Python");
    add(has("go.mod"), "Go");
    add(has("pom.xml") || has("build.gradle") || has("build.gradle.kts"), "Java");
    if out.is_empty() && has("package.json") {
        out.push("Node");
    }
    out
}

pub fn hide_console(cmd: &mut Command) {
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    cmd.creation_flags(CREATE_NO_WINDOW);
}

pub fn git_command(path: &Path) -> Command {
    let mut cmd = Command::new("git");
    hide_console(&mut cmd);
    // sem locks opcionais, o status não regrava o índice nem atrapalha um git em andamento
    cmd.args(["--no-optional-locks", "-c", "core.fsmonitor=false", "-C"]).arg(path);
    cmd
}

pub fn git(path: &Path, args: &[&str]) -> Result<String, String> {
    let out = git_command(path).args(args).output().map_err(|e| format!("Não deu para rodar o git: {e}"))?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).trim_end().to_string())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

fn read_git(path: &Path) -> Result<Git, String> {
    let (branch, dirty) = parse_status(&git(path, &["status", "--porcelain=v2", "--branch"])?);
    let mut info = Git { branch, dirty, has_remote: !git(path, &["remote"])?.is_empty(), url: remote_url(path), ..Git::default() };
    // repositório sem nenhum commit: não há HEAD para consultar
    if git(path, &["rev-parse", "--verify", "--quiet", "HEAD"]).is_ok() {
        info.last_commit = parse_commit(&git(path, &["log", "-1", "--format=%ct %s"])?);
        info.unpushed = git(path, &["rev-list", "--count", "HEAD", "--not", "--remotes"])?.parse().unwrap_or(0);
    }
    Ok(info)
}

fn parse_status(out: &str) -> (Option<String>, usize) {
    let branch = out.lines().find_map(|l| l.strip_prefix("# branch.head ")).filter(|b| *b != "(detached)");
    (branch.map(str::to_string), out.lines().filter(|l| !l.starts_with('#')).count())
}

fn parse_commit(out: &str) -> Option<Commit> {
    let (time, subject) = out.split_once(' ').unwrap_or((out, ""));
    Some(Commit { time: time.parse().ok()?, subject: subject.to_string() })
}

pub fn remote_url(path: &Path) -> Option<String> {
    let remotes = git(path, &["remote"]).ok()?;
    let name = remotes.lines().find(|r| *r == "origin").or(remotes.lines().next())?;
    web_url(&git(path, &["remote", "get-url", name]).ok()?)
}

/// Endereço do remoto no navegador, sem usuário nem token.
fn web_url(remote: &str) -> Option<String> {
    let rest = if let Some(r) = remote.strip_prefix("https://") {
        r.to_string()
    } else if let Some(r) = remote.strip_prefix("ssh://") {
        r.to_string()
    } else {
        // git@host:dono/repo; um caminho local (D:\repo) não tem o @
        remote.contains('@').then(|| remote.replacen(':', "/", 1))?
    };
    let (host, repo) = rest.split_once('/')?;
    let host = host.rsplit('@').next()?;
    Some(format!("https://{host}/{}", repo.trim_end_matches('/').trim_end_matches(".git")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn status_conta_arquivos_e_acha_a_branch() {
        let out = "# branch.oid abc\n# branch.head feat/x\n# branch.ab +1 -0\n1 .M N... a.ts\n? novo.ts";
        assert_eq!(parse_status(out), (Some("feat/x".into()), 2));
        assert_eq!(parse_status("# branch.oid abc\n# branch.head (detached)"), (None, 0));
    }

    #[test]
    fn commit_com_e_sem_assunto() {
        assert_eq!(parse_commit("1700000000 fix: a b"), Some(Commit { time: 1700000000, subject: "fix: a b".into() }));
        assert_eq!(parse_commit("1700000000"), Some(Commit { time: 1700000000, subject: String::new() }));
    }

    #[test]
    fn url_do_remoto_nunca_leva_credencial() {
        let want = Some("https://github.com/a/b".to_string());
        for r in ["https://github.com/a/b.git", "https://user:tok@github.com/a/b.git", "git@github.com:a/b.git", "ssh://git@github.com/a/b.git"] {
            assert_eq!(web_url(r), want, "{r}");
        }
        assert_eq!(web_url(r"D:\repos\b"), None);
    }

    #[test]
    fn resolve_so_aceita_pasta_direta() {
        let root = Path::new(env!("CARGO_MANIFEST_DIR"));
        assert!(resolve(root, "src").is_ok());
        for bad in ["..", ".", "", r"..\src", r"C:\Windows", "nao-existe"] {
            assert!(resolve(root, bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn repositorio_de_verdade() {
        let dir = std::env::temp_dir().join(format!("visualizador-teste-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        git(&dir, &["init", "-b", "main"]).unwrap();
        fs::write(dir.join("a.txt"), "x").unwrap();
        let empty = read_git(&dir).unwrap();
        git(&dir, &["add", "a.txt"]).unwrap();
        git(&dir, &["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-m", "um"]).unwrap();
        let done = read_git(&dir).unwrap();
        fs::remove_dir_all(&dir).unwrap();
        assert_eq!((empty.dirty, empty.last_commit), (1, None));
        assert_eq!((done.dirty, done.unpushed, done.has_remote), (0, 1, false));
        assert_eq!(done.last_commit.unwrap().subject, "um");
    }
}
