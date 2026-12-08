use serde::Serialize;
use std::{fs, time::UNIX_EPOCH};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileListMetadata {
    path: String,
    is_file: Option<bool>,
    size: Option<u64>,
    modified: Option<u64>,
}

fn collect_metadata(paths: Vec<String>) -> Vec<FileListMetadata> {
    paths
        .into_iter()
        .map(|path| match fs::metadata(&path) {
            Ok(metadata) => FileListMetadata {
                path,
                is_file: Some(metadata.is_file()),
                size: Some(metadata.len().min(9_007_199_254_740_991)),
                modified: metadata
                    .modified()
                    .ok()
                    .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
                    .map(|value| value.as_millis().min(9_007_199_254_740_991) as u64),
            },
            Err(_) => FileListMetadata {
                path,
                is_file: None,
                size: None,
                modified: None,
            },
        })
        .collect()
}

#[tauri::command]
pub async fn get_file_list_metadata(
    paths: Vec<String>,
) -> Result<Vec<FileListMetadata>, &'static str> {
    tauri::async_runtime::spawn_blocking(move || collect_metadata(paths))
        .await
        .map_err(|_| "file_list_metadata_failed")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::SystemTime;

    #[test]
    fn metadata_distinguishes_files_directories_and_missing_paths() {
        let directory = std::env::temp_dir().join(format!(
            "eraw-file-list-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&directory).unwrap();
        let file = directory.join("无后缀");
        fs::write(&file, [1, 2, 3, 4]).unwrap();
        let records = collect_metadata(vec![
            file.to_string_lossy().into_owned(),
            directory.to_string_lossy().into_owned(),
            directory.join("missing").to_string_lossy().into_owned(),
        ]);
        assert_eq!(records[0].is_file, Some(true));
        assert_eq!(records[0].size, Some(4));
        assert!(records[0].modified.is_some());
        assert_eq!(records[1].is_file, Some(false));
        assert_eq!(records[2].is_file, None);
        fs::remove_file(file).unwrap();
        fs::remove_dir(directory).unwrap();
    }
}
