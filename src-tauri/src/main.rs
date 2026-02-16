// Prevents additional console window on Windows in release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use pdfium_render::prelude::*;
use std::sync::Mutex;
use tauri::{AppHandle, State};
use base64::{Engine as _, engine::general_purpose};
use thiserror::Error;

/// Application-wide error types
#[derive(Debug, Error)]
enum AppError {
    #[error("Failed to initialize Pdfium library: {0}")]
    PdfiumInit(String),
    
    #[error("Failed to load PDF file: {0}")]
    PdfLoad(String),
    
    #[error("Failed to access page: {0}")]
    PageAccess(String),
    
    #[error("Failed to render page: {0}")]
    Render(String),
    
    #[error("Failed to encode image: {0}")]
    ImageEncode(String),
    
    #[error("No PDF file is currently loaded")]
    NoPdfLoaded,
    
    #[error("State lock error: {0}")]
    StateLock(String),
}

// Implement Serialize for AppError to work with Tauri commands
impl serde::Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::ser::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

/// Application state holding the current PDF path
struct PdfState {
    current_path: Mutex<Option<String>>,
}

/// Initialize Pdfium library
fn get_pdfium(app: &AppHandle) -> Result<Pdfium, AppError> {
    // Determine the correct library name based on the platform
    let lib_filename = if cfg!(target_os = "macos") {
        "libpdfium.dylib"
    } else if cfg!(target_os = "windows") {
        "pdfium.dll"
    } else {
        "libpdfium.so"
    };

    // Try to resolve the absolute path to the bundled library using resolve_resource
    if let Some(lib_path) = app.path_resolver().resolve_resource(lib_filename) {
        if lib_path.exists() {
             // pdfium_platform_library_name_at_path expects a DIRECTORY, not a file path.
             // It appends the library name automatically.
             let lib_dir = lib_path.parent().unwrap_or(&lib_path);
             
             let bindings = Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path(lib_dir.to_string_lossy().as_ref()))
                .map_err(|e| AppError::PdfiumInit(format!("Failed to load from resources: {:?} (path: {:?})", e, lib_path)))?;
             return Ok(Pdfium::new(bindings));
        }
    }

    // Fallback for development (current directory)
    let bindings = Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path("./"))
        .or_else(|_| Pdfium::bind_to_system_library())
        .map_err(|e| AppError::PdfiumInit(format!("{:?}", e)))?;
    
    Ok(Pdfium::new(bindings))
}

/// Load a PDF file and return the page count
#[tauri::command]
fn load_pdf(path: String, state: State<PdfState>, app: AppHandle) -> Result<u16, AppError> {
    let pdfium = get_pdfium(&app)?;
    
    let document = pdfium
        .load_pdf_from_file(&path, None)
        .map_err(|e| AppError::PdfLoad(format!("{:?}", e)))?;
    
    let page_count = document.pages().len();
    
    // Update state
    let mut current_path = state.current_path.lock()
        .map_err(|e| AppError::StateLock(e.to_string()))?;
    *current_path = Some(path);
    
    Ok(page_count)
}

/// Render a specific page as a base64-encoded JPEG image
#[tauri::command]
fn render_page(page_num: u32, width: u32, state: State<PdfState>, app: AppHandle) -> Result<String, AppError> {
    let path_lock = state.current_path.lock()
        .map_err(|e| AppError::StateLock(e.to_string()))?;
    let path = path_lock.as_ref().ok_or(AppError::NoPdfLoaded)?;
    
    let pdfium = get_pdfium(&app)?;
    let document = pdfium
        .load_pdf_from_file(path, None)
        .map_err(|e| AppError::PdfLoad(format!("{:?}", e)))?;
    
    let page_index = page_num as u16;
    let page = document
        .pages()
        .get(page_index)
        .map_err(|e| AppError::PageAccess(format!("page {}: {:?}", page_num, e)))?;
    
    // Use requested width (clamped to reasonable limits)
    let target_width = width.clamp(100, 4000) as u16;
    
    let render_config = PdfRenderConfig::new()
        .set_target_width(target_width.into())
        .set_maximum_width(target_width.into())
        .rotate_if_landscape(PdfPageRenderRotation::None, true);
    
    let bitmap = page
        .render_with_config(&render_config)
        .map_err(|e| AppError::Render(format!("{:?}", e)))?;
    
    let image = bitmap.as_image();
    let mut buffer = Vec::new();
    // Use JPEG for much faster encoding than PNG
    image
        .write_to(&mut std::io::Cursor::new(&mut buffer), image::ImageFormat::Jpeg)
        .map_err(|e| AppError::ImageEncode(format!("{:?}", e)))?;
    
    let base64_data = general_purpose::STANDARD.encode(&buffer);
    Ok(format!("data:image/jpeg;base64,{}", base64_data))
}

/// Get page dimensions
#[tauri::command]
fn get_page_info(page_num: u32, state: State<PdfState>, app: AppHandle) -> Result<serde_json::Value, AppError> {
    let path_lock = state.current_path.lock()
        .map_err(|e| AppError::StateLock(e.to_string()))?;
    let path = path_lock.as_ref().ok_or(AppError::NoPdfLoaded)?;
    
    let pdfium = get_pdfium(&app)?;
    let document = pdfium
        .load_pdf_from_file(path, None)
        .map_err(|e| AppError::PdfLoad(format!("{:?}", e)))?;
    
    let page_index = page_num as u16;
    let page = document
        .pages()
        .get(page_index)
        .map_err(|e| AppError::PageAccess(format!("page {}: {:?}", page_num, e)))?;
    
    let width = page.width().value as u32;
    let height = page.height().value as u32;
    
    Ok(serde_json::json!({
        "width": width,
        "height": height
    }))
}

#[derive(serde::Serialize)]
struct PageInfo {
    width: f32,
    height: f32,
}

fn main() {
    tauri::Builder::default()
        .manage(PdfState {
            current_path: Mutex::new(None),
        })
        .invoke_handler(tauri::generate_handler![load_pdf, render_page, get_page_info])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
