//! Atualização pelas releases do GitHub; o plugin só instala o que a nossa chave assinou.
use tauri::AppHandle;
use tauri_plugin_updater::{Update, UpdaterExt};

async fn find(app: &AppHandle) -> Result<Option<Update>, String> {
    let updater = app.updater().map_err(|e| e.to_string())?;
    updater.check().await.map_err(|e| format!("Não deu para verificar: {e}"))
}

/// Versão nova publicada, se houver.
#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<Option<String>, String> {
    Ok(find(&app).await?.map(|u| u.version))
}

/// Baixa e instala; o instalador fecha o app e abre a versão nova.
#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), String> {
    let update = find(&app).await?.ok_or("Você já tem a versão mais recente.")?;
    update.download_and_install(|_, _| {}, || {}).await.map_err(|e| format!("Não deu para instalar: {e}"))?;
    app.restart()
}
