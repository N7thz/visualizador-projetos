use serde::Serialize;
use serde_json::Value;
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::{Component, Path, PathBuf};
use std::process::Command;

#[derive(Serialize)]
pub struct ProjectList {
    projects: Vec<Project>,
    /// pastas que não deu para ler, como um disco desconectado
    errors: Vec<String>,
}

#[derive(Serialize)]
pub struct Project {
    name: String,
    path: PathBuf,
    stack: Vec<&'static str>,
    scripts: Vec<Script>,
    /// None: a pasta não tem git
    git: Option<Result<Git, String>>,
}

/// Script do package.json.
#[derive(Serialize, Debug, PartialEq)]
pub struct Script {
    name: String,
    command: String,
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

pub fn list(roots: &[PathBuf]) -> ProjectList {
    let mut errors = Vec::new();
    let dirs: Vec<PathBuf> = roots.iter().flat_map(|r| folders(r).unwrap_or_else(|e| { errors.push(e); Vec::new() })).collect();
    ProjectList { projects: each(&dirs, read), errors }
}

/// Pastas de projeto dentro da raiz.
pub fn folders(root: &Path) -> Result<Vec<PathBuf>, String> {
    let entries = fs::read_dir(root).map_err(|e| format!("Não deu para ler {}: {e}", root.display()))?;
    let visible = |p: &PathBuf| p.is_dir() && !p.file_name().is_some_and(|n| n.to_string_lossy().starts_with(['.', '$']));
    Ok(entries.flatten().map(|e| e.path()).filter(visible).collect())
}

/// Uma thread por projeto: o tempo é quase todo espera pelo git.
pub fn each<T: Send>(dirs: &[PathBuf], work: impl Fn(&Path) -> T + Sync) -> Vec<T> {
    std::thread::scope(|s| {
        let jobs: Vec<_> = dirs.iter().map(|d| s.spawn(|| work(d))).collect();
        jobs.into_iter().map(|j| j.join().expect("leitura do projeto")).collect()
    })
}

/// Só aceita uma pasta que esteja direto numa das raízes; o caminho vem da tela e não é confiável.
pub fn resolve(roots: &[PathBuf], path: &str) -> Result<PathBuf, String> {
    let path = Path::new(path);
    let direct = matches!(path.components().next_back(), Some(Component::Normal(_)));
    let known = path.parent().is_some_and(|p| roots.iter().any(|r| r == p));
    if direct && known && path.is_dir() { Ok(path.to_path_buf()) } else { Err(format!("A pasta {} não existe mais.", path.display())) }
}

pub fn name(path: &Path) -> String {
    path.file_name().unwrap_or_default().to_string_lossy().into_owned()
}

fn read(path: &Path) -> Project {
    let package = package(path);
    Project {
        name: name(path),
        path: path.to_path_buf(),
        stack: stack(path, &package),
        scripts: scripts(&package),
        git: path.join(".git").exists().then(|| read_git(path)),
    }
}

/// Nulo se não houver package.json ou se ele estiver quebrado.
fn package(path: &Path) -> Value {
    fs::read(path.join("package.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

fn scripts(package: &Value) -> Vec<Script> {
    let all = package["scripts"].as_object().into_iter().flatten();
    all.filter_map(|(name, command)| Some(Script { name: name.clone(), command: command.as_str()?.to_string() })).collect()
}

pub fn has_script(path: &Path, script: &str) -> bool {
    scripts(&package(path)).iter().any(|s| s.name == script)
}

/// Comando que roda o script, como `bun run dev`. O Termo digita isso no shell da aba: só passa script que
/// existe no package.json e com nome que não tenha significado para o shell.
pub fn script_command(path: &Path, script: &str) -> Result<[String; 3], String> {
    if !has_script(path, script) {
        return Err(format!("O script {script} não existe mais no package.json."));
    }
    let safe = |c: char| c.is_ascii_alphanumeric() || "_-.:/".contains(c);
    if script.starts_with('-') || !script.chars().all(safe) {
        return Err(format!("O nome do script {script} tem caracteres que não dá para rodar por aqui."));
    }
    Ok([runner(path, &package(path)), "run", script].map(str::to_string))
}

fn runner(path: &Path, package: &Value) -> &'static str {
    let declared = package["packageManager"].as_str().and_then(|p| p.split('@').next());
    let by_name = ["bun", "pnpm", "yarn", "npm"].into_iter().find(|r| Some(*r) == declared);
    let locks = [("bun.lock", "bun"), ("bun.lockb", "bun"), ("pnpm-lock.yaml", "pnpm"), ("yarn.lock", "yarn")];
    let by_lock = || locks.into_iter().find(|(file, _)| path.join(file).exists()).map(|(_, r)| r);
    by_name.or_else(by_lock).unwrap_or("npm")
}

fn stack(path: &Path, package: &Value) -> Vec<&'static str> {
    let has = |f: &str| path.join(f).exists();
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
    let (branch, dirty) = parse_status(&git(path, &["status", "--porcelain=v2", "--branch", "--untracked-files=all"])?);
    let mut info = Git { branch, dirty, has_remote: !git(path, &["remote"])?.is_empty(), url: remote_url(path), ..Git::default() };
    // repositório sem nenhum commit: não há HEAD para consultar
    if git(path, &["rev-parse", "--verify", "--quiet", "HEAD"]).is_ok() {
        info.last_commit = Commit::parse(&git(path, &["log", "-1", "--format=%ct %s"])?);
        info.unpushed = git(path, &["rev-list", "--count", "HEAD", "--not", "--remotes"])?.parse().unwrap_or(0);
    }
    Ok(info)
}

fn parse_status(out: &str) -> (Option<String>, usize) {
    let branch = out.lines().find_map(|l| l.strip_prefix("# branch.head ")).filter(|b| *b != "(detached)");
    (branch.map(str::to_string), out.lines().filter(|l| !l.starts_with('#')).count())
}

impl Commit {
    /// De `%ct %s`.
    pub fn parse(out: &str) -> Option<Self> {
        let (time, subject) = out.split_once(' ').unwrap_or((out, ""));
        Some(Self { time: time.parse().ok()?, subject: subject.to_string() })
    }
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
        assert_eq!(Commit::parse("1700000000 fix: a b"), Some(Commit { time: 1700000000, subject: "fix: a b".into() }));
        assert_eq!(Commit::parse("1700000000"), Some(Commit { time: 1700000000, subject: String::new() }));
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
        let root = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        let ok = |path: &Path| resolve(std::slice::from_ref(&root), path.to_str().unwrap()).is_ok();
        assert!(ok(&root.join("src")));
        for bad in ["..", ".", "", r"..\src", r"src\..\src", r"C:\Windows", "nao-existe", "Cargo.toml"] {
            assert!(!ok(&root.join(bad)), "{bad}");
        }
        assert!(!ok(Path::new("src")) && !ok(Path::new("")));
    }

    #[test]
    fn scripts_na_ordem_e_so_nome_seguro_roda() {
        let dir = std::env::temp_dir().join(format!("visualizador-scripts-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let json = r#"{"scripts":{"dev":"vite","build:web":"vite build","a; calc":"x","-x":"x","ruim":1}}"#;
        fs::write(dir.join("package.json"), json).unwrap();
        let names: Vec<_> = scripts(&package(&dir)).into_iter().map(|s| s.name).collect();
        let npm = script_command(&dir, "build:web");
        fs::write(dir.join("bun.lock"), "").unwrap();
        let bun = script_command(&dir, "dev");
        let refused = ["a; calc", "-x", "ruim", "nao-existe", ""].map(|s| script_command(&dir, s).is_err());
        fs::write(dir.join("package.json"), "{quebrado").unwrap();
        let broken = scripts(&package(&dir));
        fs::remove_dir_all(&dir).unwrap();
        assert_eq!(names, ["dev", "build:web", "a; calc", "-x"]);
        assert_eq!(npm.unwrap(), ["npm", "run", "build:web"]);
        assert_eq!(bun.unwrap(), ["bun", "run", "dev"]);
        assert_eq!(refused, [true; 5]);
        assert_eq!(broken, []);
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
