use crate::projects::{git, git_command};
use serde::Serialize;
use std::fs;
use std::io::{BufRead, BufReader, Read};
use std::path::{Component, Path, PathBuf};
use std::process::Stdio;

const MAX_FILES: usize = 20_000;
pub const MAX_MATCHES: usize = 500;
const MAX_LINE: usize = 300;
pub const MAX_BYTES: u64 = 1024 * 1024;
const MAX_IMAGE: u64 = 20 * 1024 * 1024;
const IMAGES: [&str; 8] = ["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "ico"];
/// Pastas puladas quando não há git para dizer o que ignorar.
const SKIP: [&str; 8] = [".git", "node_modules", "target", "dist", "build", ".next", ".venv", "__pycache__"];

#[derive(Serialize)]
pub struct FileList {
    files: Vec<String>,
    truncated: bool,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Content {
    Text { text: String },
    /// os bytes vêm por `image`
    Image,
    Binary,
    Large,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Match {
    path: String,
    line: usize,
    text: String,
}

#[derive(Serialize)]
pub struct SearchResult {
    matches: Vec<Match>,
    truncated: bool,
}

impl SearchResult {
    pub fn is_empty(&self) -> bool {
        self.matches.is_empty()
    }
}

/// Arquivos do projeto, sem os ignorados pelo git; caminhos relativos com "/".
pub fn list(project: &Path) -> Result<FileList, String> {
    let mut files = Vec::new();
    if project.join(".git").exists() {
        let out = git(project, &["ls-files", "-z", "--cached", "--others", "--exclude-standard"])?;
        files.extend(out.split('\0').filter(|f| !f.is_empty()).map(str::to_string));
        files.sort_unstable();
        files.dedup();
        // o índice ainda cita arquivos já apagados do disco
        files.retain(|f| project.join(f).is_file());
    } else {
        walk(project, "", &mut files)?;
        files.sort_unstable();
    }
    let truncated = files.len() > MAX_FILES;
    files.truncate(MAX_FILES);
    Ok(FileList { files, truncated })
}

fn walk(dir: &Path, prefix: &str, files: &mut Vec<String>) -> Result<(), String> {
    let entries = fs::read_dir(dir).map_err(|e| format!("Não deu para ler {}: {e}", dir.display()))?;
    for entry in entries.flatten() {
        if files.len() > MAX_FILES {
            break;
        }
        let name = entry.file_name().to_string_lossy().into_owned();
        let path = format!("{prefix}{name}");
        // o tipo vem sem seguir links nem junções, que ficam de fora
        match entry.file_type() {
            Ok(t) if t.is_file() => files.push(path),
            // pasta sem permissão não impede de listar o resto
            Ok(t) if t.is_dir() && !SKIP.contains(&name.as_str()) => _ = walk(&entry.path(), &format!("{path}/"), files),
            _ => {}
        }
    }
    Ok(())
}

/// Arquivo de dentro do projeto; o caminho vem da tela e não é confiável.
fn locate(project: &Path, path: &str) -> Result<PathBuf, String> {
    let refused = || format!("O caminho {path} não é permitido.");
    let relative = Path::new(path);
    if path.is_empty() || !relative.components().all(|c| matches!(c, Component::Normal(_))) {
        return Err(refused());
    }
    let failed = |e: std::io::Error| format!("Não deu para ler {path}: {e}");
    let root = project.canonicalize().map_err(failed)?;
    let file = root.join(relative).canonicalize().map_err(failed)?;
    // conferido no caminho final, depois de seguir links
    let inside = file.strip_prefix(&root).map_err(|_| refused())?;
    if inside.components().any(|c| c.as_os_str().eq_ignore_ascii_case(".git")) {
        return Err(refused());
    }
    if file.is_file() { Ok(file) } else { Err(refused()) }
}

fn has_extension(path: &Path, list: &[&str]) -> bool {
    path.extension().is_some_and(|e| list.iter().any(|x| e.eq_ignore_ascii_case(x)))
}

/// Bytes de uma imagem do projeto.
pub fn image(project: &Path, path: &str) -> Result<Vec<u8>, String> {
    let file = locate(project, path)?;
    let failed = |e: std::io::Error| format!("Não deu para ler {path}: {e}");
    if !has_extension(&file, &IMAGES) && !has_extension(&file, &["svg"]) {
        return Err(format!("{path} não é uma imagem."));
    }
    if file.metadata().map_err(failed)?.len() > MAX_IMAGE {
        return Err(format!("{path} passa de 20 MB."));
    }
    fs::read(&file).map_err(failed)
}

pub fn read(project: &Path, path: &str) -> Result<Content, String> {
    let file = locate(project, path)?;
    let failed = |e: std::io::Error| format!("Não deu para ler {path}: {e}");
    let size = file.metadata().map_err(failed)?.len();
    if has_extension(&file, &IMAGES) && size <= MAX_IMAGE {
        return Ok(Content::Image);
    }
    if size > MAX_BYTES {
        return Ok(Content::Large);
    }
    let bytes = fs::read(&file).map_err(failed)?;
    if bytes.iter().take(8192).any(|b| *b == 0) {
        return Ok(Content::Binary);
    }
    let text = String::from_utf8_lossy(&bytes);
    Ok(Content::Text { text: text.strip_prefix('\u{feff}').unwrap_or(&text).to_string() })
}

/// Busca texto puro no conteúdo, sem diferenciar maiúsculas; para em `max` resultados.
pub fn search(project: &Path, query: &str, max: usize) -> Result<SearchResult, String> {
    let mut result = SearchResult { matches: Vec::new(), truncated: false };
    if query.trim().is_empty() {
        return Ok(result);
    }
    let mut cmd = git_command(project);
    cmd.args(["grep", "-z", "-n", "-I", "-i", "-F", "--no-column", "--color=never"]);
    if project.join(".git").exists() {
        cmd.args(["--untracked", "-e", query]);
    } else {
        cmd.args(["--no-index", "-e", query, "--", "."]);
        cmd.args(SKIP.map(|dir| format!(":(exclude,glob)**/{dir}/**")));
    }
    let failed = |e: std::io::Error| format!("Não deu para rodar o git: {e}");
    let mut child = cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(failed)?;
    let mut stderr = child.stderr.take().expect("stderr do git");
    let errors = std::thread::spawn(move || {
        let mut out = Vec::new();
        _ = stderr.read_to_end(&mut out);
        String::from_utf8_lossy(&out).trim().to_string()
    });

    let mut stdout = BufReader::new(child.stdout.take().expect("stdout do git"));
    let mut row = Vec::new();
    while stdout.read_until(b'\n', &mut row).map_err(failed)? > 0 {
        if result.matches.len() == max {
            result.truncated = true;
            _ = child.kill();
            break;
        }
        result.matches.extend(parse_match(&row));
        row.clear();
    }
    let status = child.wait().map_err(failed)?;
    // 1 é "nada encontrado"
    if !result.truncated && !matches!(status.code(), Some(0 | 1)) {
        return Err(errors.join().unwrap_or_default());
    }
    Ok(result)
}

/// Uma linha do `git grep -z -n`: caminho, número e texto separados por NUL.
fn parse_match(row: &[u8]) -> Option<Match> {
    let mut parts = row.splitn(3, |b| *b == 0).map(String::from_utf8_lossy);
    let (path, line, text) = (parts.next()?, parts.next()?, parts.next()?);
    Some(Match { path: path.into_owned(), line: line.parse().ok()?, text: text.trim().chars().take(MAX_LINE).collect() })
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Temp(PathBuf);
    impl Temp {
        fn new(name: &str, files: &[(&str, &[u8])]) -> Self {
            let dir = std::env::temp_dir().join(format!("visualizador-{name}-{}", std::process::id()));
            for (path, bytes) in files {
                let file = dir.join(path);
                fs::create_dir_all(file.parent().unwrap()).unwrap();
                fs::write(file, bytes).unwrap();
            }
            Self(dir)
        }
    }
    impl Drop for Temp {
        fn drop(&mut self) {
            _ = fs::remove_dir_all(&self.0);
        }
    }

    fn found(dir: &Path, query: &str) -> Vec<(String, usize)> {
        search(dir, query, MAX_MATCHES).unwrap().matches.into_iter().map(|m| (m.path, m.line)).collect()
    }

    const FILES: &[(&str, &[u8])] = &[
        ("src/ação.ts", "um\n  const Botão = '--flag'\n".as_bytes()),
        ("node_modules/x/i.js", "botão".as_bytes()),
        (".gitignore", b"node_modules\n"),
        ("a.txt", b"nada"),
    ];

    #[test]
    fn lista_e_busca_com_git() {
        let t = Temp::new("git", FILES);
        git(&t.0, &["init"]).unwrap();
        git(&t.0, &["add", "a.txt"]).unwrap();
        fs::remove_file(t.0.join("a.txt")).unwrap();
        assert_eq!(list(&t.0).unwrap().files, [".gitignore", "src/ação.ts"]);
        let want = vec![("src/ação.ts".to_string(), 2)];
        assert_eq!(found(&t.0, "botão"), want);
        assert_eq!(found(&t.0, "BOTÃO"), want);
        assert_eq!(found(&t.0, "--FLAG"), want);
        assert_eq!(found(&t.0, "não existe"), []);
        assert_eq!(found(&t.0, "  "), []);
    }

    #[test]
    fn lista_e_busca_sem_git() {
        let t = Temp::new("pasta", FILES);
        assert_eq!(list(&t.0).unwrap().files, [".gitignore", "a.txt", "src/ação.ts"]);
        assert_eq!(found(&t.0, "botão"), [("src/ação.ts".to_string(), 2)]);
    }

    #[test]
    fn busca_corta_no_limite() {
        let long = format!("{}\n", "é".repeat(MAX_LINE * 2)).repeat(MAX_MATCHES + 1);
        let t = Temp::new("limite", &[("a.txt", long.as_bytes())]);
        let r = search(&t.0, "é", MAX_MATCHES).unwrap();
        assert_eq!((r.matches.len(), r.truncated), (MAX_MATCHES, true));
        assert_eq!(r.matches[0].text.chars().count(), MAX_LINE);
    }

    #[test]
    fn le_texto_binario_e_grande() {
        let big = vec![b'a'; MAX_BYTES as usize + 1];
        let t = Temp::new("leitura", &[("a.txt", b"\xef\xbb\xbfoi \xff"), ("b.bin", b"a\0b"), ("c.txt", &big), ("d/e", b""), ("f.PNG", b"\x89PNG")]);
        assert_eq!(read(&t.0, "a.txt"), Ok(Content::Text { text: "oi \u{fffd}".into() }));
        assert_eq!(read(&t.0, "b.bin"), Ok(Content::Binary));
        assert_eq!(read(&t.0, "c.txt"), Ok(Content::Large));
        assert_eq!(read(&t.0, "d/e"), Ok(Content::Text { text: String::new() }));
        assert_eq!(read(&t.0, "f.PNG"), Ok(Content::Image));
        assert_eq!(image(&t.0, "f.PNG"), Ok(b"\x89PNG".to_vec()));
        assert!(image(&t.0, "a.txt").is_err() && image(&t.0, "../f.PNG").is_err());
    }

    #[test]
    fn leitura_nao_sai_do_projeto() {
        let t = Temp::new("fora", &[("p/a.txt", b"x"), ("p/.git/config", b"x"), ("segredo.txt", b"x")]);
        let project = t.0.join("p");
        let outside = t.0.join("segredo.txt");
        for bad in ["", "..", "../segredo.txt", "a/../../segredo.txt", outside.to_str().unwrap(), "/Windows/win.ini", ".git/config", ".GIT/config", ".git./config", "nao-existe"] {
            assert!(read(&project, bad).is_err(), "{bad}");
        }
        // junção para fora; criá-la não pede administrador
        let made = std::process::Command::new("cmd").args(["/C", "mklink", "/J"]).arg(project.join("sai")).arg(&t.0).output().unwrap();
        assert!(made.status.success());
        let through = read(&project, "sai/segredo.txt");
        // sem o .git falso, a listagem percorre a pasta
        fs::remove_dir_all(project.join(".git")).unwrap();
        let listed = list(&project).unwrap().files;
        fs::remove_dir(project.join("sai")).unwrap();
        assert!(through.is_err());
        assert_eq!(listed, ["a.txt"]);
    }
}
