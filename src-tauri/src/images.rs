use std::fs;
use std::path::{Path, PathBuf};

const MAX_ICON: u64 = 2 * 1024 * 1024;
// shortcut: a imagem é guardada no tamanho original, reduzir se a grade pesar com muitas fotos grandes
const MAX_PREVIEW: u64 = 10 * 1024 * 1024;

pub const PREVIEW_EXTENSIONS: &[&str] = &["png", "jpg", "jpeg", "webp", "gif", "avif"];

const ICON_DIRS: &[&str] = &["src/app", "app", "src-tauri/icons", "public", "public/icons", "src/assets", "."];
/// Do melhor para o pior: o favicon.ico costuma ser o padrão do Next.js.
const ICON_NAMES: &[&str] = &[
    "icon.svg", "icon.png", "icon.jpg", "logo.svg", "logo.png", "icon-192.png", "icone-192.png", "icon128.png", "favicon.svg",
    "favicon.png", "favicon.ico",
];

pub fn icon(project: &Path) -> Option<Vec<u8>> {
    ICON_NAMES
        .iter()
        .flat_map(|name| ICON_DIRS.iter().map(move |dir| project.join(dir).join(name)))
        .find(|p| fs::metadata(p).is_ok_and(|m| m.is_file() && m.len() <= MAX_ICON))
        .and_then(|p| fs::read(p).ok())
}

/// Copia a imagem para a pasta do app; a anterior só sai quando a nova já está inteira no disco.
pub fn save_preview(dir: &Path, name: &str, source: &Path) -> Result<(), String> {
    let fail = |e: std::io::Error| format!("Não deu para guardar a imagem: {e}");
    let extension = source.extension().unwrap_or_default().to_string_lossy().to_lowercase();
    if !PREVIEW_EXTENSIONS.contains(&extension.as_str()) {
        return Err(format!("Escolha uma imagem {}.", PREVIEW_EXTENSIONS.join(", ")));
    }
    if fs::metadata(source).map_err(fail)?.len() > MAX_PREVIEW {
        return Err("A imagem passa de 10 MB. Escolha uma menor.".into());
    }
    fs::create_dir_all(dir).map_err(fail)?;
    let temp = preview_path(dir, &format!("{name}.novo"));
    fs::copy(source, &temp).map_err(fail)?;
    fs::rename(&temp, preview_path(dir, name)).map_err(fail)
}

pub fn preview(dir: &Path, name: &str) -> Option<Vec<u8>> {
    fs::read(preview_path(dir, name)).ok()
}

pub fn remove_preview(dir: &Path, name: &str) -> Result<(), String> {
    fs::remove_file(preview_path(dir, name)).map_err(|e| format!("Não deu para remover a imagem: {e}"))
}

fn preview_path(dir: &Path, name: &str) -> PathBuf {
    dir.join(format!("{name}.img"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("visualizador-{label}-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn icone_prefere_o_proprio_ao_favicon() {
        let dir = temp("icone");
        assert_eq!(icon(&dir), None);
        fs::create_dir_all(dir.join("src/app")).unwrap();
        fs::write(dir.join("src/app/favicon.ico"), "ico").unwrap();
        assert_eq!(icon(&dir), Some(b"ico".to_vec()));
        fs::create_dir_all(dir.join("public")).unwrap();
        fs::write(dir.join("public/icon.svg"), "svg").unwrap();
        assert_eq!(icon(&dir), Some(b"svg".to_vec()));
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn preview_guarda_troca_recusa_e_remove() {
        let dir = temp("preview");
        let store = dir.join("previews");
        let source = |name: &str, content: &str| {
            fs::write(dir.join(name), content).unwrap();
            dir.join(name)
        };
        assert_eq!(preview(&store, "app"), None);
        save_preview(&store, "app", &source("a.PNG", "um")).unwrap();
        save_preview(&store, "app", &source("b.jpg", "dois")).unwrap();
        assert_eq!(preview(&store, "app"), Some(b"dois".to_vec()));

        assert!(save_preview(&store, "app", &source("c.txt", "x")).is_err());
        let big = source("d.png", "");
        fs::File::options().write(true).open(&big).unwrap().set_len(MAX_PREVIEW + 1).unwrap();
        assert!(save_preview(&store, "app", &big).is_err());
        assert_eq!(preview(&store, "app"), Some(b"dois".to_vec()));

        remove_preview(&store, "app").unwrap();
        assert_eq!(preview(&store, "app"), None);
        fs::remove_dir_all(&dir).unwrap();
    }
}
