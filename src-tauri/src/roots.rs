//! Pastas que têm os projetos, guardadas na configuração do app.
use std::fs;
use std::path::{Path, PathBuf};

pub const DEFAULT: &str = r"D:\estudos";
const FILE: &str = "pastas.json";

pub fn load(config: &Path) -> Vec<PathBuf> {
    let saved = fs::read(config.join(FILE)).ok().and_then(|b| serde_json::from_slice::<Vec<PathBuf>>(&b).ok());
    saved.filter(|r| !r.is_empty()).unwrap_or_else(|| vec![DEFAULT.into()])
}

pub fn add(config: &Path, root: PathBuf) -> Result<(), String> {
    let mut roots = load(config);
    if roots.iter().any(|r| r.as_os_str().eq_ignore_ascii_case(&root)) {
        return Err(format!("{} já está na lista.", root.display()));
    }
    roots.push(root);
    save(config, &roots)
}

/// Só tira da lista; a pasta continua no disco.
pub fn remove(config: &Path, root: &Path) -> Result<(), String> {
    let mut roots = load(config);
    roots.retain(|r| r != root);
    if roots.is_empty() {
        return Err("Deixe pelo menos uma pasta na lista.".into());
    }
    save(config, &roots)
}

fn save(config: &Path, roots: &[PathBuf]) -> Result<(), String> {
    let failed = |e: std::io::Error| format!("Não deu para guardar as pastas: {e}");
    let json = serde_json::to_vec_pretty(roots).map_err(|e| e.to_string())?;
    fs::create_dir_all(config).map_err(failed)?;
    fs::write(config.join(FILE), json).map_err(failed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn guarda_as_pastas_e_nunca_fica_sem_nenhuma() {
        let config = std::env::temp_dir().join(format!("visualizador-pastas-{}", std::process::id()));
        let (default, other) = (PathBuf::from(DEFAULT), PathBuf::from(r"E:\outros"));
        assert_eq!(load(&config), vec![default.clone()]);
        add(&config, other.clone()).unwrap();
        let both = load(&config);
        let repeated = add(&config, r"e:\OUTROS".into());
        remove(&config, &default).unwrap();
        let one = load(&config);
        let last = remove(&config, &other);
        fs::write(config.join(FILE), "{quebrado").unwrap();
        let broken = load(&config);
        fs::remove_dir_all(&config).unwrap();
        assert_eq!(both, [default.clone(), other.clone()]);
        assert_eq!(one, [other]);
        assert!(repeated.is_err() && last.is_err());
        assert_eq!(broken, [default]);
    }
}
