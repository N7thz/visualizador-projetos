#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod files;
mod images;
mod projects;

use projects::{Project, ROOT};
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Manager, ipc::Response};
use tauri_plugin_dialog::DialogExt;

/// Variável de ambiente e caminho do `termo.exe` dentro dela.
const TERMO: (&str, &str) = ("LOCALAPPDATA", r"Termo\bin\termo.exe");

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
        "termo" => launch(&[TERMO], &["open"], &path, "Termo"),
        "explorer" => tauri_plugin_opener::open_path(&path, None::<&str>).map_err(|e| e.to_string()),
        "remote" => {
            let url = projects::remote_url(&path).ok_or("Este projeto não tem um remoto que abra no navegador.")?;
            tauri_plugin_opener::open_url(url, None::<&str>).map_err(|e| e.to_string())
        }
        _ => Err(format!("Destino desconhecido: {target}")),
    }
}

/// Roda um script do package.json numa aba nova do Termo, no grupo com o nome do projeto.
#[tauri::command(async)]
fn run_script(name: String, script: String) -> Result<(), String> {
    let path = projects::resolve(Path::new(ROOT), &name)?;
    let command = projects::script_command(&path, &script)?;
    let mut cmd = Command::new(find_exe(&[TERMO], "Termo")?);
    projects::hide_console(&mut cmd);
    // espera a resposta do Termo, para avisar se ele recusar
    let out = cmd
        .args(["run", "--grupo", &name, "--cwd"])
        .arg(&path)
        .arg("--")
        .args(command)
        .output()
        .map_err(|e| format!("Não deu para abrir o Termo: {e}"))?;
    if out.status.success() { Ok(()) } else { Err(String::from_utf8_lossy(&out.stderr).trim().to_string()) }
}

#[tauri::command(async)]
fn open_root() -> Result<(), String> {
    tauri_plugin_opener::open_path(ROOT, None::<&str>).map_err(|e| e.to_string())
}

/// Bytes da imagem, ou vazio se o projeto não tiver.
#[tauri::command(async)]
fn project_image(app: AppHandle, name: String, kind: String) -> Result<Response, String> {
    let path = projects::resolve(Path::new(ROOT), &name)?;
    let bytes = match kind.as_str() {
        "icon" => images::icon(&path),
        "preview" => images::preview(&previews_dir(&app)?, &name),
        _ => return Err(format!("Imagem desconhecida: {kind}")),
    };
    Ok(Response::new(bytes.unwrap_or_default()))
}

/// Abre o seletor de arquivos; devolve false se a pessoa cancelar.
#[tauri::command(async)]
fn pick_preview(app: AppHandle, window: tauri::Window, name: String) -> Result<bool, String> {
    projects::resolve(Path::new(ROOT), &name)?;
    let picked = app
        .dialog()
        .file()
        .set_parent(&window)
        .set_title(format!("Imagem de {name}"))
        .add_filter("Imagens", images::PREVIEW_EXTENSIONS)
        .blocking_pick_file();
    let Some(file) = picked else { return Ok(false) };
    let source = file.into_path().map_err(|e| e.to_string())?;
    images::save_preview(&previews_dir(&app)?, &name, &source).map(|()| true)
}

#[tauri::command(async)]
fn remove_preview(app: AppHandle, name: String) -> Result<(), String> {
    projects::resolve(Path::new(ROOT), &name)?;
    images::remove_preview(&previews_dir(&app)?, &name)
}

#[tauri::command(async)]
fn project_files(name: String) -> Result<files::FileList, String> {
    files::list(&projects::resolve(Path::new(ROOT), &name)?)
}

#[tauri::command(async)]
fn read_file(name: String, path: String) -> Result<files::Content, String> {
    files::read(&projects::resolve(Path::new(ROOT), &name)?, &path)
}

#[tauri::command(async)]
fn search_code(name: String, query: String) -> Result<files::SearchResult, String> {
    files::search(&projects::resolve(Path::new(ROOT), &name)?, &query)
}

fn previews_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map(|d| d.join("previews")).map_err(|e| e.to_string())
}

fn find_exe(places: &[(&str, &str)], app: &str) -> Result<PathBuf, String> {
    places
        .iter()
        .filter_map(|(var, rest)| Some(PathBuf::from(std::env::var_os(var)?).join(rest)))
        .find(|p| p.exists())
        .ok_or_else(|| format!("{app} não foi encontrado neste computador."))
}

fn launch(places: &[(&str, &str)], args: &[&str], path: &Path, app: &str) -> Result<(), String> {
    let mut cmd = Command::new(find_exe(places, app)?);
    projects::hide_console(&mut cmd);
    cmd.args(args).arg(path).spawn().map(|_| ()).map_err(|e| format!("Não deu para abrir o {app}: {e}"))
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            list_projects,
            open_project,
            run_script,
            open_root,
            project_image,
            pick_preview,
            remove_preview,
            project_files,
            read_file,
            search_code
        ])
        .run(tauri::generate_context!())
        .expect("falha ao iniciar o app");
}
