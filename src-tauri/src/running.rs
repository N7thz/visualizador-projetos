//! Scripts dos projetos que estão rodando agora, achados pelos processos do computador.
use crate::projects;
use serde::Serialize;
use std::path::{Path, PathBuf};
use sysinfo::{Pid, Process, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};

const RUNNERS: [&str; 4] = ["bun.exe", "node.exe", "pnpm.exe", "yarn.exe"];

#[derive(Serialize)]
pub struct Running {
    path: PathBuf,
    script: String,
    /// terminal do Termo onde está rodando; None fora dele
    pty: Option<u32>,
}

pub fn list(roots: &[PathBuf]) -> Result<Vec<Running>, String> {
    let mut system = System::new().map_err(|e| format!("Não deu para ver os processos: {e}"))?;
    system.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing());
    let named = |p: &Process| RUNNERS.iter().any(|r| p.name().eq_ignore_ascii_case(r));
    let pids: Vec<Pid> = system.processes().iter().filter(|(_, p)| named(p)).map(|(pid, _)| *pid).collect();
    let details = ProcessRefreshKind::nothing().with_cmd(UpdateKind::Always).with_cwd(UpdateKind::Always).with_environ(UpdateKind::Always);
    system.refresh_processes_specifics(ProcessesToUpdate::Some(&pids), false, details);

    let found: Vec<(Pid, Running)> = pids.iter().filter_map(|pid| Some((*pid, read(system.process(*pid)?, roots)?))).collect();
    let is_found = |pid: Pid| found.iter().any(|(p, _)| *p == pid);
    // um script que chama outro (`check` → `test`) aparece uma vez só, pelo de fora
    let inner: Vec<Pid> = found.iter().map(|(pid, _)| *pid).filter(|pid| ancestors(&system, *pid).any(is_found)).collect();
    Ok(found.into_iter().filter(|(pid, _)| !inner.contains(pid)).map(|(_, r)| r).collect())
}

/// Limitado porque o Windows reusa números de processo e a cadeia pode dar voltas.
fn ancestors(system: &System, pid: Pid) -> impl Iterator<Item = Pid> {
    std::iter::successors(system.process(pid).and_then(Process::parent), |p| system.process(*p)?.parent()).take(16)
}

fn read(process: &Process, roots: &[PathBuf]) -> Option<Running> {
    let cwd = process.cwd()?;
    let root = roots.iter().find(|r| cwd.parent().is_some_and(|p| p.as_os_str().eq_ignore_ascii_case(r)))?;
    let args: Vec<_> = process.cmd().iter().map(|a| a.to_string_lossy()).collect();
    let script = script_of(&args.iter().map(AsRef::as_ref).collect::<Vec<_>>())?.to_string();
    projects::has_script(cwd, &script).then_some(())?;
    let pty = process.environ().iter().find_map(|v| v.to_str()?.strip_prefix("TERMO_PTY=")?.parse().ok());
    Some(Running { path: root.join(cwd.file_name()?), script, pty })
}

/// Nome do script em `bun run dev`, `bun dev` ou `node npm-cli.js run dev`.
fn script_of<'a>(args: &[&'a str]) -> Option<&'a str> {
    let (exe, mut rest) = args.split_first()?;
    let name = |p: &str| Path::new(p).file_stem().unwrap_or_default().to_string_lossy().to_lowercase();
    if name(exe) == "node" {
        let (cli, after) = rest.split_first()?;
        ["npm-cli", "pnpm", "yarn"].contains(&name(cli).as_str()).then_some(())?;
        rest = after;
    }
    let mut words = rest.iter().filter(|a| !a.starts_with('-'));
    let first = *words.next()?;
    if matches!(first, "run" | "run-script") { words.next().copied() } else { Some(first) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn acha_o_script_na_linha_de_comando() {
        assert_eq!(script_of(&[r"C:\bun\bun.exe", "run", "dev"]), Some("dev"));
        assert_eq!(script_of(&["bun", "run", "--silent", "build:web", "--x"]), Some("build:web"));
        assert_eq!(script_of(&["bun", "dev"]), Some("dev"));
        assert_eq!(script_of(&[r"C:\nodejs\node.exe", r"C:\nodejs\npm-cli.js", "run", "dev"]), Some("dev"));
        assert_eq!(script_of(&["node", r"C:\x\vite.js", "dev"]), None);
        assert_eq!(script_of(&["bun", "run"]), None);
        assert_eq!(script_of(&[]), None);
    }
}
