#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod changes;
mod files;
mod images;
mod projects;
mod roots;
mod running;
mod updater;

use projects::ProjectList;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Manager, ipc::Response};
use tauri_plugin_dialog::DialogExt;

/// Variável de ambiente e caminho do `termo.exe` dentro dela.
const TERMO: (&str, &str) = ("LOCALAPPDATA", r"Termo\bin\termo.exe");

#[tauri::command(async)]
fn list_projects(app: AppHandle) -> Result<ProjectList, String> {
    Ok(projects::list(&roots(&app)?))
}

fn roots(app: &AppHandle) -> Result<Vec<PathBuf>, String> {
    Ok(roots::load(&config_dir(app)?))
}

fn config_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_config_dir().map_err(|e| e.to_string())
}

/// Pasta do projeto pedido pela tela, conferida contra as pastas da lista.
fn resolve(app: &AppHandle, project: &str) -> Result<PathBuf, String> {
    projects::resolve(&roots(app)?, project)
}

#[tauri::command(async)]
fn open_project(app: AppHandle, project: String, target: String) -> Result<(), String> {
    let path = resolve(&app, &project)?;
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
fn run_script(app: AppHandle, project: String, script: String) -> Result<(), String> {
    let path = resolve(&app, &project)?;
    let command = projects::script_command(&path, &script)?;
    let mut cmd = Command::new(find_exe(&[TERMO], "Termo")?);
    projects::hide_console(&mut cmd);
    // espera a resposta do Termo, para avisar se ele recusar
    let out = cmd
        .args(["run", "--grupo", &projects::name(&path), "--cwd"])
        .arg(&path)
        .arg("--")
        .args(command)
        .output()
        .map_err(|e| format!("Não deu para abrir o Termo: {e}"))?;
    if out.status.success() { Ok(()) } else { Err(String::from_utf8_lossy(&out.stderr).trim().to_string()) }
}

#[tauri::command(async)]
fn running_scripts(app: AppHandle) -> Result<Vec<running::Running>, String> {
    running::list(&roots(&app)?)
}

/// Traz o Termo para a frente, na aba onde o script roda.
#[tauri::command(async)]
fn focus_script(app: AppHandle, project: String, pty: u32) -> Result<(), String> {
    let path = resolve(&app, &project)?;
    let termo = |args: &[&str]| {
        let mut cmd = Command::new(find_exe(&[TERMO], "Termo")?);
        projects::hide_console(&mut cmd);
        cmd.args(args).output().map_err(|e| format!("Não deu para falar com o Termo: {e}"))
    };
    let tabs: Vec<Tab> = serde_json::from_slice(&termo(&["tabs", "--json"])?.stdout).unwrap_or_default();
    // o número do terminal costuma ser o da aba; a pasta confirma
    let here: Vec<_> = tabs.iter().filter(|t| t.cwd.as_ref().is_some_and(|c| c.as_os_str().eq_ignore_ascii_case(&path))).collect();
    let tab = here.iter().find(|t| t.key == pty).or(if here.len() == 1 { here.first() } else { None });
    let key = tab.map(|t| t.key.to_string());
    termo(&[&["focus"], key.as_deref().as_slice()].concat()).map(|_| ())
}

#[derive(serde::Deserialize)]
struct Tab {
    key: u32,
    cwd: Option<PathBuf>,
}

#[tauri::command(async)]
fn list_roots(app: AppHandle) -> Result<Vec<PathBuf>, String> {
    roots(&app)
}

#[tauri::command(async)]
fn open_root(app: AppHandle, root: PathBuf) -> Result<(), String> {
    if !roots(&app)?.contains(&root) {
        return Err(format!("{} não está na lista.", root.display()));
    }
    tauri_plugin_opener::open_path(root, None::<&str>).map_err(|e| e.to_string())
}

/// Abre o seletor de pastas; devolve false se a pessoa cancelar.
#[tauri::command(async)]
fn add_root(app: AppHandle, window: tauri::Window) -> Result<bool, String> {
    let picked = app.dialog().file().set_parent(&window).set_title("Pasta com projetos").blocking_pick_folder();
    let Some(folder) = picked else { return Ok(false) };
    roots::add(&config_dir(&app)?, folder.into_path().map_err(|e| e.to_string())?).map(|()| true)
}

#[tauri::command(async)]
fn remove_root(app: AppHandle, root: PathBuf) -> Result<(), String> {
    roots::remove(&config_dir(&app)?, &root)
}

/// Abre no navegador um link de um arquivo do projeto.
#[tauri::command(async)]
fn open_link(url: String) -> Result<(), String> {
    let parsed = tauri::Url::parse(&url).map_err(|_| format!("O endereço {url} não é válido."))?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("Só dá para abrir endereços http e https.".into());
    }
    tauri_plugin_opener::open_url(parsed.as_str(), None::<&str>).map_err(|e| e.to_string())
}

/// Bytes da imagem, ou vazio se o projeto não tiver.
#[tauri::command(async)]
fn project_image(app: AppHandle, project: String, kind: String) -> Result<Response, String> {
    let path = resolve(&app, &project)?;
    let bytes = match kind.as_str() {
        "icon" => images::icon(&path),
        "preview" => images::preview(&previews_dir(&app)?, &preview_name(&path)),
        _ => return Err(format!("Imagem desconhecida: {kind}")),
    };
    Ok(Response::new(bytes.unwrap_or_default()))
}

/// Abre o seletor de arquivos; devolve false se a pessoa cancelar.
#[tauri::command(async)]
fn pick_preview(app: AppHandle, window: tauri::Window, project: String) -> Result<bool, String> {
    let path = resolve(&app, &project)?;
    let picked = app
        .dialog()
        .file()
        .set_parent(&window)
        .set_title(format!("Imagem de {}", projects::name(&path)))
        .add_filter("Imagens", images::PREVIEW_EXTENSIONS)
        .blocking_pick_file();
    let Some(file) = picked else { return Ok(false) };
    let source = file.into_path().map_err(|e| e.to_string())?;
    images::save_preview(&previews_dir(&app)?, &preview_name(&path), &source).map(|()| true)
}

#[tauri::command(async)]
fn remove_preview(app: AppHandle, project: String) -> Result<(), String> {
    images::remove_preview(&previews_dir(&app)?, &preview_name(&resolve(&app, &project)?))
}

#[tauri::command(async)]
fn project_files(app: AppHandle, project: String) -> Result<files::FileList, String> {
    files::list(&resolve(&app, &project)?)
}

#[tauri::command(async)]
fn read_file(app: AppHandle, project: String, path: String) -> Result<files::Content, String> {
    files::read(&resolve(&app, &project)?, &path)
}

#[tauri::command(async)]
fn search_code(app: AppHandle, project: String, query: String) -> Result<files::SearchResult, String> {
    files::search(&resolve(&app, &project)?, &query, files::MAX_MATCHES)
}

#[derive(Serialize)]
struct ProjectMatches {
    path: PathBuf,
    result: Result<files::SearchResult, String>,
}

/// Busca em todos os projetos ao mesmo tempo; só devolve os que têm resultado ou erro.
#[tauri::command(async)]
fn search_all(app: AppHandle, query: String) -> Result<Vec<ProjectMatches>, String> {
    // pasta que não abre já aparece como aviso na lista
    let dirs: Vec<PathBuf> = roots(&app)?.iter().filter_map(|r| projects::folders(r).ok()).flatten().collect();
    let mut all = projects::each(&dirs, |d| ProjectMatches { path: d.to_path_buf(), result: files::search(d, &query, 50) });
    all.retain(|p| p.result.as_ref().map_or(true, |r| !r.is_empty()));
    Ok(all)
}

#[tauri::command(async)]
fn project_file_image(app: AppHandle, project: String, path: String) -> Result<Response, String> {
    files::image(&resolve(&app, &project)?, &path).map(Response::new)
}

#[tauri::command(async)]
fn project_changes(app: AppHandle, project: String) -> Result<changes::Changes, String> {
    changes::list(&resolve(&app, &project)?)
}

#[tauri::command(async)]
fn file_diff(app: AppHandle, project: String, path: String) -> Result<changes::Diff, String> {
    changes::file(&resolve(&app, &project)?, &path)
}

#[tauri::command(async)]
fn commit_diff(app: AppHandle, project: String, hash: String) -> Result<changes::Diff, String> {
    changes::commit(&resolve(&app, &project)?, &hash)
}

/// Nome da imagem guardada; fora da pasta original leva o caminho, porque os nomes podem se repetir.
fn preview_name(project: &Path) -> String {
    if project.parent() == Some(Path::new(roots::DEFAULT)) {
        return projects::name(project);
    }
    project.to_string_lossy().replace(['\\', '/', ':'], "_")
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
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            list_projects,
            open_project,
            run_script,
            running_scripts,
            focus_script,
            list_roots,
            open_root,
            add_root,
            remove_root,
            open_link,
            project_image,
            pick_preview,
            remove_preview,
            project_files,
            read_file,
            search_code,
            search_all,
            project_file_image,
            project_changes,
            file_diff,
            commit_diff,
            updater::check_update,
            updater::install_update
        ])
        .run(tauri::generate_context!())
        .expect("falha ao iniciar o app");
}
