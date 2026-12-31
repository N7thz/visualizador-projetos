#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod projects;

use projects::{Project, ROOT};
use std::path::{Path, PathBuf};
use std::process::Command;

#[tauri::command(async)]
fn list_projects() -> Result<Vec<Project>, String> {
    projects::list(Path::new(ROOT))
}

#[tauri::command(async)]
fn open_project(name: String, target: String) -> Result<(), String> {
    let path = projects::resolve(Path::new(ROOT), &name)?;
    match target.as_str() {
        "vscode" => launch(
            &[("LOCALAPPDATA", r"Programs\Microsoft VS Code\Code.exe"), ("ProgramFiles", r"Microsoft VS Code\Code.exe")],
            &[],
            &path,
            "VS Code",
        ),
        "termo" => launch(&[("LOCALAPPDATA", r"Termo\bin\termo.exe")], &["open"], &path, "Termo"),
        "explorer" => tauri_plugin_opener::open_path(&path, None::<&str>).map_err(|e| e.to_string()),
        "remote" => {
            let url = projects::remote_url(&path).ok_or("Este projeto não tem um remoto que abra no navegador.")?;
            tauri_plugin_opener::open_url(url, None::<&str>).map_err(|e| e.to_string())
        }
        _ => Err(format!("Destino desconhecido: {target}")),
    }
}

#[tauri::command(async)]
fn open_root() -> Result<(), String> {
    tauri_plugin_opener::open_path(ROOT, None::<&str>).map_err(|e| e.to_string())
}

fn launch(places: &[(&str, &str)], args: &[&str], path: &Path, app: &str) -> Result<(), String> {
    let exe = places
        .iter()
        .filter_map(|(var, rest)| Some(PathBuf::from(std::env::var_os(var)?).join(rest)))
        .find(|p| p.exists())
        .ok_or_else(|| format!("{app} não foi encontrado neste computador."))?;
    let mut cmd = Command::new(exe);
    projects::hide_console(&mut cmd);
    cmd.args(args).arg(path).spawn().map(|_| ()).map_err(|e| format!("Não deu para abrir o {app}: {e}"))
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![list_projects, open_project, open_root])
        .run(tauri::generate_context!())
        .expect("falha ao iniciar o app");
}
