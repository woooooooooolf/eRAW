use crate::analysis::{
    AnalysisRequest, AnalysisResult, RawDisplayRangeRequest, RawDisplayRangeResult, analyze_image,
    calculate_raw_display_range as calculate_raw_display_range_impl,
};
use crate::raw::{
    ExportError, ExportRequest, ExportResult, OutputStage, PixelInspectionRequest, PixelSample,
    RawDescriptor, RawLayout, RawWarning, TileRequest, calculate_layout, cfa_name_at,
    export_raw_cancellable, inspect_pixels, read_pixel, render_tile_cancellable,
    write_output_bytes,
};
use crate::white_balance::{
    WhiteBalanceRequest, WhiteBalanceResult, estimate_white_balance as estimate_white_balance_impl,
};
use memmap2::{Mmap, MmapOptions};
use serde::Serialize;
use std::{
    collections::{BTreeMap, HashMap, VecDeque},
    fs::File,
    path::Path,
    sync::{
        Arc, Mutex,
        atomic::{AtomicU64, Ordering},
    },
};
use tauri::{
    State,
    ipc::{Channel, Response},
};
use tauri_plugin_opener::OpenerExt;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandError {
    pub(crate) code: &'static str,
    pub(crate) arguments: BTreeMap<String, serde_json::Value>,
    cause: Option<String>,
    field: Option<&'static str>,
}

impl CommandError {
    pub(crate) fn new(code: &'static str) -> Self {
        Self {
            code,
            arguments: BTreeMap::new(),
            cause: None,
            field: None,
        }
    }

    fn with_cause(mut self, cause: impl ToString) -> Self {
        self.cause = Some(cause.to_string());
        self
    }

    fn with_io_cause(mut self, error: std::io::Error) -> Self {
        self.arguments
            .insert("ioKind".into(), format!("{:?}", error.kind()).into());
        if let Some(code) = error.raw_os_error() {
            self.arguments.insert("osCode".into(), code.into());
        }
        self.with_cause(error)
    }
}

impl From<ExportError> for CommandError {
    fn from(error: ExportError) -> Self {
        let mut result = Self::new("output_io_failed");
        let (stage, source) = match error {
            ExportError::Validation(message) => return Self::from(message),
            ExportError::Cancelled => return Self::new("export_cancelled"),
            ExportError::Io { stage, source } => {
                let name = match stage {
                    OutputStage::Create => "create",
                    OutputStage::Write => "write",
                    OutputStage::Flush => "flush",
                    OutputStage::Backup => "backup",
                    OutputStage::Commit => "commit",
                };
                (name, source)
            }
            ExportError::Restored { commit } => {
                result.arguments.insert("restored".into(), true.into());
                ("commit", commit)
            }
            ExportError::RestoreFailed {
                commit,
                restore,
                backup,
            } => {
                result.arguments.insert("restored".into(), false.into());
                result.arguments.insert(
                    "backupPath".into(),
                    backup.to_string_lossy().into_owned().into(),
                );
                result.arguments.insert(
                    "restoreIoKind".into(),
                    format!("{:?}", restore.kind()).into(),
                );
                if let Some(code) = restore.raw_os_error() {
                    result.arguments.insert("restoreOsCode".into(), code.into());
                }
                ("restore", commit)
            }
        };
        result.arguments.insert("stage".into(), stage.into());
        result.with_io_cause(source)
    }
}

impl From<String> for CommandError {
    fn from(cause: String) -> Self {
        if let Some(edges) = cause.strip_prefix("export_reorder_boundary:") {
            let mut error = Self::new("export_reorder_boundary");
            for edge in edges
                .split(',')
                .filter(|edge| matches!(*edge, "left" | "right" | "top" | "bottom"))
            {
                error.arguments.insert(edge.into(), true.into());
            }
            return error;
        }
        let code = match cause.as_str() {
            "stale_generation" => "stale_generation",
            "stale_render" => "stale_render",
            "stale_analysis" => "stale_analysis",
            "stale_display_range" => "stale_display_range",
            "analysis_invalid_roi" => "analysis_invalid_roi",
            "analysis_invalid_frame" => "analysis_invalid_frame",
            "display_range_invalid_frame" => "display_range_invalid_frame",
            "display_invalid_window" => "display_invalid_window",
            "preview_offset_invalid" => "preview_offset_invalid",
            "stale_white_balance" => "stale_white_balance",
            "white_balance_invalid_gain" => "white_balance_invalid_gain",
            "white_balance_mono" => "white_balance_mono",
            "white_balance_invalid_frame" => "white_balance_invalid_frame",
            "white_balance_invalid_roi" => "white_balance_invalid_roi",
            "white_balance_invalid_black_point" => "white_balance_invalid_black_point",
            "white_balance_insufficient_samples" => "white_balance_insufficient_samples",
            "裁剪宽度和高度必须大于 0" => "export_invalid_crop",
            "裁剪区域超出有效图像范围" => "export_crop_outside",
            "输出位深必须在 8 到 16 bit 之间" => "export_invalid_depth",
            "只有 Quad CFA 来源可以导出 Remosaic Bayer" => "export_quad_required",
            "Mono 来源不支持 Demosaic RGB 导出" => "export_mono_demosaic",
            "输出行对齐和帧对齐必须大于 0" => "export_invalid_alignment",
            value
                if value.starts_with("Unpacked 8 输出固定")
                    || value.starts_with("MIPI RAW10 输出固定")
                    || value.starts_with("MIPI RAW12 输出固定")
                    || value.starts_with("MIPI RAW14 输出固定") =>
            {
                "export_packing_depth"
            }
            _ => "backend_operation_failed",
        };
        let error = Self::new(code);
        if code == "backend_operation_failed" {
            error.with_cause(cause)
        } else {
            error
        }
    }
}

struct RawDocument {
    path: String,
    name: String,
    file_size: u64,
    map: Option<Arc<Mmap>>,
    descriptor: RawDescriptor,
    layout: RawLayout,
    warnings: Vec<RawWarning>,
    generation: u64,
}

/// A worker keeps the mapping alive without holding the document lock.
struct DocumentSnapshot {
    map: Option<Arc<Mmap>>,
    descriptor: RawDescriptor,
    layout: RawLayout,
}

impl DocumentSnapshot {
    fn bytes(&self) -> &[u8] {
        self.map.as_deref().map_or(&[], |map| &map[..])
    }
}

/// A file mapped once, before committing it to a GUI session.
pub(crate) struct PreparedDocument(RawDocument);

impl PreparedDocument {
    pub(crate) fn info(&self) -> DocumentInfo {
        DocumentInfo::from(&self.0)
    }
}

const PREVIEW_CACHE_BYTES: usize = 128 * 256 * 256 * 4;

#[derive(Default)]
struct PreviewCache {
    entries: HashMap<String, Vec<u8>>,
    order: VecDeque<String>,
    bytes: usize,
}

impl PreviewCache {
    fn get(&mut self, key: &str) -> Option<Vec<u8>> {
        let value = self.entries.get(key)?.clone();
        self.order.retain(|existing| existing != key);
        self.order.push_back(key.to_owned());
        Some(value)
    }

    fn insert(&mut self, key: String, value: Vec<u8>) {
        self.bytes += value.len();
        if let Some(previous) = self.entries.insert(key.clone(), value) {
            self.bytes -= previous.len();
        }
        self.order.retain(|existing| existing != &key);
        self.order.push_back(key);
        while self.bytes > PREVIEW_CACHE_BYTES {
            if let Some(oldest) = self.order.pop_front() {
                if let Some(value) = self.entries.remove(&oldest) {
                    self.bytes -= value.len();
                }
            }
        }
    }

    fn clear(&mut self) {
        self.entries.clear();
        self.order.clear();
        self.bytes = 0;
    }
}

pub struct AppState {
    document: Mutex<Option<RawDocument>>,
    generation_clock: Arc<AtomicU64>,
    preview_revision: Arc<AtomicU64>,
    capture_revision: Arc<AtomicU64>,
    analysis_revision: Arc<AtomicU64>,
    display_range_revision: Arc<AtomicU64>,
    white_balance_revision: Arc<AtomicU64>,
    export_revision: Arc<AtomicU64>,
    preview_cache: Arc<Mutex<PreviewCache>>,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            document: Mutex::new(None),
            generation_clock: Arc::new(AtomicU64::new(0)),
            preview_revision: Arc::new(AtomicU64::new(0)),
            capture_revision: Arc::new(AtomicU64::new(0)),
            analysis_revision: Arc::new(AtomicU64::new(0)),
            display_range_revision: Arc::new(AtomicU64::new(0)),
            white_balance_revision: Arc::new(AtomicU64::new(0)),
            export_revision: Arc::new(AtomicU64::new(0)),
            preview_cache: Arc::new(Mutex::new(PreviewCache::default())),
        }
    }
}

impl AppState {
    pub(crate) fn install_prepared(
        &self,
        prepared: PreparedDocument,
    ) -> Result<DocumentInfo, CommandError> {
        let mut document = prepared.0;
        document.generation = self.next_generation();
        let info = DocumentInfo::from(&document);
        *self
            .document
            .lock()
            .map_err(|_| CommandError::new("document_session_poisoned"))? = Some(document);
        self.clear_preview_cache()?;
        Ok(info)
    }

    fn snapshot(&self, generation: u64) -> Result<DocumentSnapshot, CommandError> {
        let guard = lock_document(self)?;
        let document = guard
            .as_ref()
            .ok_or_else(|| CommandError::new("document_not_open"))?;
        if document.generation != generation {
            return Err(CommandError::new("stale_generation"));
        }
        Ok(DocumentSnapshot {
            map: document.map.clone(),
            descriptor: document.descriptor.clone(),
            layout: document.layout,
        })
    }

    fn next_generation(&self) -> u64 {
        self.generation_clock.fetch_add(1, Ordering::AcqRel) + 1
    }

    fn clear_preview_cache(&self) -> Result<(), CommandError> {
        self.preview_cache
            .lock()
            .map_err(|_| CommandError::new("preview_cache_poisoned"))?
            .clear();
        Ok(())
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentInfo {
    pub(crate) path: String,
    name: String,
    pub(crate) file_size: u64,
    pub(crate) descriptor: RawDescriptor,
    pub(crate) layout: RawLayout,
    pub(crate) warnings: Vec<RawWarning>,
    generation: u64,
}

impl From<&RawDocument> for DocumentInfo {
    fn from(document: &RawDocument) -> Self {
        Self {
            path: document.path.clone(),
            name: document.name.clone(),
            file_size: document.file_size,
            descriptor: document.descriptor.clone(),
            layout: document.layout,
            warnings: document.warnings.clone(),
            generation: document.generation,
        }
    }
}

fn lock_document(
    state: &AppState,
) -> Result<std::sync::MutexGuard<'_, Option<RawDocument>>, CommandError> {
    state
        .document
        .lock()
        .map_err(|_| CommandError::new("document_session_poisoned"))
}

/// The frontend cannot supply arbitrary URLs or executable paths.
#[tauri::command]
pub fn open_project_repository(app: tauri::AppHandle) -> Result<(), CommandError> {
    app.opener()
        .open_url(env!("CARGO_PKG_REPOSITORY"), None::<&str>)
        .map_err(|error| CommandError::new("repository_open_failed").with_cause(error))
}

#[tauri::command]
pub async fn open_update_target(
    target: crate::update_check::UpdateLink,
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    state: State<'_, crate::update_check::UpdateCheckState>,
) -> Result<(), CommandError> {
    if window.label() != "main" {
        return Err(CommandError::new("update_open_failed"));
    }
    let url = state
        .target_url(target)
        .ok_or_else(|| CommandError::new("update_open_failed"))?;
    tauri::async_runtime::spawn_blocking(move || app.opener().open_url(url, None::<&str>))
        .await
        .map_err(|error| CommandError::new("update_open_failed").with_cause(error))?
        .map_err(|error| CommandError::new("update_open_failed").with_cause(error))
}

#[tauri::command]
pub fn open_document(
    path: String,
    descriptor: RawDescriptor,
    state: State<'_, AppState>,
) -> Result<DocumentInfo, CommandError> {
    state.install_prepared(prepare_document(path, descriptor)?)
}

pub(crate) fn prepare_document(
    path: String,
    descriptor: RawDescriptor,
) -> Result<PreparedDocument, CommandError> {
    let file = File::open(&path)
        .map_err(|error| CommandError::new("file_open_failed").with_io_cause(error))?;
    let metadata = file
        .metadata()
        .map_err(|error| CommandError::new("file_metadata_failed").with_io_cause(error))?;
    if !metadata.is_file() {
        return Err(
            CommandError::new("file_open_failed").with_cause("The input must be a regular file.")
        );
    }
    let file_size = metadata.len();
    let map = if file_size == 0 {
        None
    } else {
        // SAFETY: 映射保持只读；Mmap 持有独立映射句柄，源文件不会通过 eRAW 修改。
        Some(Arc::new(unsafe { MmapOptions::new().map(&file) }.map_err(
            |error| CommandError::new("file_map_failed").with_io_cause(error),
        )?))
    };
    let (layout, warnings) = calculate_layout(&descriptor, file_size);
    let name = Path::new(&path)
        .file_name()
        .and_then(|v| v.to_str())
        .unwrap_or("未命名.raw")
        .to_owned();
    let document = RawDocument {
        path,
        name,
        file_size,
        map,
        descriptor,
        layout,
        warnings,
        generation: 0,
    };
    Ok(PreparedDocument(document))
}

#[tauri::command]
pub fn update_descriptor(
    descriptor: RawDescriptor,
    state: State<'_, AppState>,
) -> Result<DocumentInfo, CommandError> {
    let mut guard = lock_document(&state)?;
    let document = guard
        .as_mut()
        .ok_or_else(|| CommandError::new("document_not_open"))?;
    let (layout, warnings) = calculate_layout(&descriptor, document.file_size);
    document.descriptor = descriptor;
    document.layout = layout;
    document.warnings = warnings;
    document.generation = state.next_generation();
    let info = DocumentInfo::from(&*document);
    drop(guard);
    state.clear_preview_cache()?;
    Ok(info)
}

#[tauri::command]
pub fn close_document(state: State<'_, AppState>) -> Result<(), CommandError> {
    close_document_state(state.inner())
}

fn close_document_state(state: &AppState) -> Result<(), CommandError> {
    state.next_generation();
    *state
        .document
        .lock()
        .map_err(|_| CommandError::new("document_session_poisoned"))? = None;
    state.clear_preview_cache()?;
    Ok(())
}

#[tauri::command]
pub async fn render_raw_tile(
    request: TileRequest,
    capture_revision: Option<u64>,
    state: State<'_, AppState>,
) -> Result<Response, CommandError> {
    let task = claim_render_task(&state, request.render_revision, capture_revision)?;
    let snapshot = state.snapshot(request.generation)?;
    let cache_key = format!(
        "{}:{}:{:?}:{:?}:{}:{}:{}:{}:{}",
        request.generation,
        request.frame,
        request.mode,
        request.processing,
        request.preview_offset,
        request.level,
        request.tile_x,
        request.tile_y,
        request.tile_size,
    );
    if let Some(bytes) = state
        .preview_cache
        .lock()
        .map_err(|_| CommandError::new("preview_cache_poisoned"))?
        .get(&cache_key)
    {
        task.check()?;
        return Ok(Response::new(bytes));
    }
    let generation_clock = state.generation_clock.clone();
    let preview_cache = state.preview_cache.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let rendered = render_tile_cancellable(
            snapshot.bytes(),
            &snapshot.descriptor,
            &snapshot.layout,
            &request,
            || {
                generation_clock.load(Ordering::Acquire) == request.generation
                    && task.clock.load(Ordering::Acquire) == task.revision
            },
        )
        .map_err(CommandError::from)?;
        if generation_clock.load(Ordering::Acquire) != request.generation {
            return Err(CommandError::new("stale_generation"));
        }
        task.check()?;
        preview_cache
            .lock()
            .map_err(|_| CommandError::new("preview_cache_poisoned"))?
            .insert(cache_key, rendered.clone());
        Ok(Response::new(rendered))
    })
    .await
    .map_err(|error| CommandError::new("tile_task_failed").with_cause(error))?
}

struct RenderTask {
    clock: Arc<AtomicU64>,
    revision: u64,
    stale_code: &'static str,
}

#[cfg(test)]
mod render_task_tests {
    use super::*;
    #[test]
    fn preview_cache_accounts_replacements_and_evicts_by_payload_bytes() {
        let mut cache = PreviewCache::default();
        cache.insert("old".into(), vec![0; PREVIEW_CACHE_BYTES / 2]);
        cache.insert("new".into(), vec![1; PREVIEW_CACHE_BYTES / 2]);
        assert_eq!(cache.bytes, PREVIEW_CACHE_BYTES);
        cache.insert("new".into(), vec![2; PREVIEW_CACHE_BYTES / 2 + 1]);
        assert!(cache.get("old").is_none());
        assert_eq!(cache.bytes, PREVIEW_CACHE_BYTES / 2 + 1);
        assert_eq!(cache.entries.len(), 1);
        cache.clear();
        assert_eq!(cache.bytes, 0);
        assert!(cache.entries.is_empty());
        assert!(cache.order.is_empty());
    }

    #[test]
    fn capture_and_viewport_clocks_are_independent_and_old_cache_responses_are_rejected() {
        let state = AppState::default();
        let capture = claim_render_task(&state, 7, Some(1)).unwrap();
        let preview = claim_render_task(&state, 7, None).unwrap();
        let next_preview = claim_render_task(&state, 8, None).unwrap();
        assert!(preview.check().is_err());
        capture.check().unwrap();
        next_preview.check().unwrap();
        state.capture_revision.fetch_max(2, Ordering::AcqRel);
        assert_eq!(capture.check().unwrap_err().code, "stale_capture");
        assert!(claim_render_task(&state, 8, Some(1)).is_err());
        next_preview.check().unwrap();
        claim_render_task(&state, 8, Some(3))
            .unwrap()
            .check()
            .unwrap();
    }
}

impl RenderTask {
    fn check(&self) -> Result<(), CommandError> {
        if self.clock.load(Ordering::Acquire) != self.revision {
            Err(CommandError::new(self.stale_code))
        } else {
            Ok(())
        }
    }
}

fn claim_render_task(
    state: &AppState,
    render_revision: u64,
    capture_revision: Option<u64>,
) -> Result<RenderTask, CommandError> {
    let (clock, revision, stale_code) = match capture_revision {
        Some(revision) => (state.capture_revision.clone(), revision, "stale_capture"),
        None => (
            state.preview_revision.clone(),
            render_revision,
            "stale_render",
        ),
    };
    let previous = clock.fetch_max(revision, Ordering::AcqRel);
    if previous > revision {
        return Err(CommandError::new(stale_code));
    }
    Ok(RenderTask {
        clock,
        revision,
        stale_code,
    })
}

#[tauri::command]
pub fn cancel_raw_capture(capture_revision: u64, state: State<'_, AppState>) {
    state
        .capture_revision
        .fetch_max(capture_revision, Ordering::AcqRel);
}

#[tauri::command]
pub async fn inspect_raw_pixels(
    request: PixelInspectionRequest,
    state: State<'_, AppState>,
) -> Result<Response, CommandError> {
    let snapshot = state.snapshot(request.generation)?;
    tauri::async_runtime::spawn_blocking(move || {
        inspect_pixels(
            snapshot.bytes(),
            &snapshot.descriptor,
            &snapshot.layout,
            &request,
        )
        .map(Response::new)
        .map_err(CommandError::from)
    })
    .await
    .map_err(|error| CommandError::new("pixel_task_failed").with_cause(error))?
}

#[tauri::command]
pub async fn analyze_raw_image(
    request: AnalysisRequest,
    state: State<'_, AppState>,
) -> Result<AnalysisResult, CommandError> {
    let previous_revision = state
        .analysis_revision
        .fetch_max(request.analysis_revision, Ordering::AcqRel);
    if previous_revision > request.analysis_revision {
        return Err(CommandError::new("stale_analysis"));
    }
    let snapshot = state.snapshot(request.generation)?;
    let generation_clock = state.generation_clock.clone();
    let analysis_revision = state.analysis_revision.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let result = analyze_image(
            snapshot.bytes(),
            &snapshot.descriptor,
            &snapshot.layout,
            &request,
            || {
                generation_clock.load(Ordering::Acquire) == request.generation
                    && analysis_revision.load(Ordering::Acquire) == request.analysis_revision
            },
        )
        .map_err(CommandError::from)?;
        if generation_clock.load(Ordering::Acquire) != request.generation {
            return Err(CommandError::new("stale_generation"));
        }
        if analysis_revision.load(Ordering::Acquire) != request.analysis_revision {
            return Err(CommandError::new("stale_analysis"));
        }
        Ok(result)
    })
    .await
    .map_err(|error| CommandError::new("analysis_task_failed").with_cause(error))?
}

#[tauri::command]
pub fn cancel_raw_analysis(analysis_revision: u64, state: State<'_, AppState>) {
    state
        .analysis_revision
        .fetch_max(analysis_revision, Ordering::AcqRel);
}

#[tauri::command]
pub async fn calculate_raw_display_range(
    request: RawDisplayRangeRequest,
    state: State<'_, AppState>,
) -> Result<RawDisplayRangeResult, CommandError> {
    let previous_revision = state
        .display_range_revision
        .fetch_max(request.display_range_revision, Ordering::AcqRel);
    if previous_revision > request.display_range_revision {
        return Err(CommandError::new("stale_display_range"));
    }
    let snapshot = state.snapshot(request.generation)?;
    let generation_clock = state.generation_clock.clone();
    let display_range_revision = state.display_range_revision.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let result = calculate_raw_display_range_impl(
            snapshot.bytes(),
            &snapshot.descriptor,
            &snapshot.layout,
            &request,
            || {
                generation_clock.load(Ordering::Acquire) == request.generation
                    && display_range_revision.load(Ordering::Acquire)
                        == request.display_range_revision
            },
        )
        .map_err(CommandError::from)?;
        if generation_clock.load(Ordering::Acquire) != request.generation {
            return Err(CommandError::new("stale_generation"));
        }
        if display_range_revision.load(Ordering::Acquire) != request.display_range_revision {
            return Err(CommandError::new("stale_display_range"));
        }
        Ok(result)
    })
    .await
    .map_err(|error| CommandError::new("display_range_task_failed").with_cause(error))?
}

#[tauri::command]
pub fn cancel_raw_display_range(display_range_revision: u64, state: State<'_, AppState>) {
    state
        .display_range_revision
        .fetch_max(display_range_revision, Ordering::AcqRel);
}

#[tauri::command]
pub async fn estimate_raw_white_balance(
    request: WhiteBalanceRequest,
    state: State<'_, AppState>,
) -> Result<WhiteBalanceResult, CommandError> {
    let previous_revision = state
        .white_balance_revision
        .fetch_max(request.white_balance_revision, Ordering::AcqRel);
    if previous_revision > request.white_balance_revision {
        return Err(CommandError::new("stale_white_balance"));
    }
    let snapshot = state.snapshot(request.generation)?;
    let generation_clock = state.generation_clock.clone();
    let white_balance_revision = state.white_balance_revision.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let result = estimate_white_balance_impl(
            snapshot.bytes(),
            &snapshot.descriptor,
            &snapshot.layout,
            &request,
            || {
                generation_clock.load(Ordering::Acquire) == request.generation
                    && white_balance_revision.load(Ordering::Acquire)
                        == request.white_balance_revision
            },
        )
        .map_err(CommandError::from)?;
        if generation_clock.load(Ordering::Acquire) != request.generation {
            return Err(CommandError::new("stale_generation"));
        }
        if white_balance_revision.load(Ordering::Acquire) != request.white_balance_revision {
            return Err(CommandError::new("stale_white_balance"));
        }
        Ok(result)
    })
    .await
    .map_err(|error| CommandError::new("white_balance_task_failed").with_cause(error))?
}

#[tauri::command]
pub fn cancel_raw_white_balance(white_balance_revision: u64, state: State<'_, AppState>) {
    state
        .white_balance_revision
        .fetch_max(white_balance_revision, Ordering::AcqRel);
}

#[tauri::command]
pub fn sample_raw_pixel(
    x: u32,
    y: u32,
    frame: u64,
    state: State<'_, AppState>,
) -> Result<PixelSample, CommandError> {
    let (map, descriptor, layout) = {
        let guard = lock_document(&state)?;
        let document = guard
            .as_ref()
            .ok_or_else(|| CommandError::new("document_not_open"))?;
        (
            document.map.clone(),
            document.descriptor.clone(),
            document.layout,
        )
    };
    let bytes: &[u8] = match map.as_ref() {
        Some(value) => value.as_ref(),
        None => &[],
    };
    Ok(PixelSample {
        x,
        y,
        value: read_pixel(bytes, &descriptor, &layout, frame, x, y),
        channel: cfa_name_at(&descriptor, x, y),
    })
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportProgress {
    completed_rows: u32,
    total_rows: u32,
}

#[tauri::command]
pub async fn export_document(
    request: ExportRequest,
    export_revision: u64,
    on_progress: Channel<ExportProgress>,
    state: State<'_, AppState>,
) -> Result<ExportResult, CommandError> {
    let previous_revision = state
        .export_revision
        .fetch_max(export_revision, Ordering::AcqRel);
    if previous_revision > export_revision {
        return Err(CommandError::new("export_cancelled"));
    }
    let (map, file_size, source_path, generation) = {
        let guard = lock_document(&state)?;
        let document = guard
            .as_ref()
            .ok_or_else(|| CommandError::new("document_not_open"))?;
        (
            document.map.clone(),
            document.file_size,
            document.path.clone(),
            document.generation,
        )
    };
    if request.source_path != source_path || request.source_generation != generation {
        return Err(CommandError::new("export_snapshot_stale"));
    }
    if let (Ok(source), Ok(target)) = (
        std::fs::canonicalize(&source_path),
        std::fs::canonicalize(&request.path),
    ) {
        if source == target {
            return Err(CommandError::new("export_overwrites_source"));
        }
    }
    let descriptor = request.source_descriptor.clone();
    let layout = calculate_layout(&descriptor, file_size).0;
    let export_clock = state.export_revision.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let bytes: &[u8] = match map.as_ref() {
            Some(value) => value.as_ref(),
            None => &[],
        };
        export_raw_cancellable(
            bytes,
            &descriptor,
            &layout,
            &request,
            || export_clock.load(Ordering::Acquire) == export_revision,
            |completed_rows, total_rows| {
                let _ = on_progress.send(ExportProgress {
                    completed_rows,
                    total_rows,
                });
            },
        )
        .map_err(CommandError::from)
    })
    .await
    .map_err(|error| CommandError::new("export_task_failed").with_cause(error))?
}

#[tauri::command]
pub fn cancel_raw_export(export_revision: u64, state: State<'_, AppState>) {
    state
        .export_revision
        .fetch_max(export_revision, Ordering::AcqRel);
}

#[tauri::command]
pub async fn save_png(
    path: String,
    png: Vec<u8>,
    state: State<'_, AppState>,
) -> Result<(), CommandError> {
    const PNG_SIGNATURE: &[u8; 8] = b"\x89PNG\r\n\x1a\n";
    if !png.starts_with(PNG_SIGNATURE) {
        return Err(CommandError::new("capture_invalid_png"));
    }
    let source_path = {
        let guard = lock_document(&state)?;
        guard.as_ref().map(|document| document.path.clone())
    };
    if let Some(source_path) = source_path {
        if let (Ok(source), Ok(target)) = (
            std::fs::canonicalize(source_path),
            std::fs::canonicalize(&path),
        ) {
            if source == target {
                return Err(CommandError::new("capture_overwrites_source"));
            }
        }
    }
    tauri::async_runtime::spawn_blocking(move || write_output_bytes(Path::new(&path), &png))
        .await
        .map_err(|error| CommandError::new("capture_save_failed").with_cause(error))?
        .map_err(CommandError::from)
}

#[cfg(test)]
mod command_tests {
    use super::*;
    use std::io;

    #[test]
    fn snapshots_require_the_current_document_and_keep_the_original_layout() {
        let state = AppState::default();
        assert!(matches!(state.snapshot(0), Err(error) if error.code == "document_not_open"));
        let install = |width| {
            let descriptor = RawDescriptor {
                width,
                ..Default::default()
            };
            let (layout, warnings) = calculate_layout(&descriptor, 0);
            let document = RawDocument {
                path: "empty.raw".into(),
                name: "empty.raw".into(),
                file_size: 0,
                map: None,
                descriptor,
                layout,
                warnings,
                generation: 0,
            };
            state.install_prepared(PreparedDocument(document)).unwrap()
        };
        let first = install(100);
        let original = state.snapshot(first.generation).unwrap();
        let next = install(150);
        assert!(
            matches!(state.snapshot(first.generation), Err(error) if error.code == "stale_generation")
        );
        assert_eq!(original.descriptor.width, 100);
        assert_eq!(original.layout.row_bytes, first.layout.row_bytes);
        assert!(original.bytes().is_empty());
        assert_eq!(
            state.snapshot(next.generation).unwrap().descriptor.width,
            150
        );
    }

    #[test]
    fn output_errors_keep_io_codes_and_recovery_details_across_ipc() {
        for (stage, expected) in [
            (OutputStage::Create, "create"),
            (OutputStage::Write, "write"),
            (OutputStage::Flush, "flush"),
            (OutputStage::Backup, "backup"),
            (OutputStage::Commit, "commit"),
        ] {
            let error = CommandError::from(ExportError::Io {
                stage,
                source: io::ErrorKind::PermissionDenied.into(),
            });
            assert_eq!(error.code, "output_io_failed");
            assert_eq!(error.arguments["stage"], expected);
            assert_eq!(error.arguments["ioKind"], "PermissionDenied");
            assert!(!error.arguments.contains_key("restored"));
            assert!(!error.arguments.contains_key("osCode"));
        }

        let restored = CommandError::from(ExportError::Restored {
            commit: io::ErrorKind::StorageFull.into(),
        });
        assert_eq!(restored.arguments["stage"], "commit");
        assert_eq!(restored.arguments["restored"], true);
        assert!(!restored.arguments.contains_key("backupPath"));

        let commit = io::Error::from_raw_os_error(5);
        let restore = io::Error::from_raw_os_error(32);
        let expected_commit_kind = format!("{:?}", commit.kind());
        let expected_restore_kind = format!("{:?}", restore.kind());
        let error = CommandError::from(ExportError::RestoreFailed {
            commit,
            restore,
            backup: "原始图像.raw.backup".into(),
        });
        let serialized = serde_json::to_value(error).unwrap();
        assert_eq!(serialized["code"], "output_io_failed");
        let args = &serialized["arguments"];
        assert_eq!(args["stage"], "restore");
        assert_eq!(args["restored"], false);
        assert_eq!(args["ioKind"], expected_commit_kind);
        assert_eq!(args["osCode"], 5);
        assert_eq!(args["restoreIoKind"], expected_restore_kind);
        assert_eq!(args["restoreOsCode"], 32);
        assert_eq!(args["backupPath"], "原始图像.raw.backup");

        assert_eq!(
            CommandError::from(ExportError::Cancelled).code,
            "export_cancelled"
        );
        let invalid =
            CommandError::from(ExportError::Validation("裁剪区域超出有效图像范围".into()));
        assert_eq!(invalid.code, "export_crop_outside");
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    use std::{
        fs::{OpenOptions, remove_file, rename, write},
        os::windows::fs::OpenOptionsExt,
        time::{SystemTime, UNIX_EPOCH},
    };

    #[test]
    fn closing_document_releases_the_source_mapping() {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system time should follow the Unix epoch")
            .as_nanos();
        let path = std::env::temp_dir().join(format!(
            "eraw-close-document-{}-{unique}.raw",
            std::process::id()
        ));
        let renamed = path.with_extension("closed");
        write(&path, vec![0u8; 4096]).expect("temporary RAW should be created");

        let state = AppState::default();
        let prepared = prepare_document(
            path.to_string_lossy().into_owned(),
            RawDescriptor::default(),
        )
        .expect("temporary RAW should prepare through the shared open path");
        state
            .install_prepared(prepared)
            .expect("prepared document should install");

        let exclusive_while_open = OpenOptions::new()
            .read(true)
            .write(true)
            .share_mode(0)
            .open(&path);
        assert!(
            exclusive_while_open.is_err(),
            "the mapped source should reject exclusive access while open"
        );

        close_document_state(&state).expect("closing the document should succeed");

        let exclusive_after_close = OpenOptions::new()
            .read(true)
            .write(true)
            .share_mode(0)
            .open(&path)
            .expect("the source should allow exclusive access after close");
        drop(exclusive_after_close);
        rename(&path, &renamed).expect("the source should be renameable after close");
        remove_file(&renamed).expect("temporary RAW should be removed");
    }
}
