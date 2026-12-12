use std::{
    fs::{self, File, OpenOptions},
    io::{self, BufWriter, Write},
    path::{Path, PathBuf},
    sync::atomic::{AtomicU64, Ordering},
};

const BUFFER_BYTES: usize = 1024 * 1024;
static TEMPORARY_FILE_COUNTER: AtomicU64 = AtomicU64::new(1);

#[derive(Debug)]
pub(crate) enum OutputStage {
    Create,
    Write,
    Flush,
    Backup,
    Commit,
}

#[derive(Debug)]
pub(crate) enum ExportError {
    Validation(String),
    Cancelled,
    Io {
        stage: OutputStage,
        source: io::Error,
    },
    Restored {
        commit: io::Error,
    },
    RestoreFailed {
        commit: io::Error,
        restore: io::Error,
        backup: PathBuf,
    },
}

impl From<String> for ExportError {
    fn from(message: String) -> Self {
        Self::Validation(message)
    }
}

impl From<&str> for ExportError {
    fn from(message: &str) -> Self {
        Self::Validation(message.into())
    }
}

impl ExportError {
    pub(super) fn write(source: io::Error) -> Self {
        Self::Io {
            stage: OutputStage::Write,
            source,
        }
    }
}

pub(super) fn write_zeroes(
    writer: &mut impl Write,
    mut count: usize,
    should_continue: &impl Fn() -> bool,
) -> Result<(), ExportError> {
    const ZEROES: [u8; 8192] = [0; 8192];
    while count > 0 {
        if !should_continue() {
            return Err(ExportError::Cancelled);
        }
        let length = count.min(ZEROES.len());
        writer
            .write_all(&ZEROES[..length])
            .map_err(ExportError::write)?;
        count -= length;
    }
    Ok(())
}

fn sibling_path(target: &Path, purpose: &str) -> PathBuf {
    let parent = target
        .parent()
        .filter(|path| !path.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    let name = target
        .file_name()
        .map(|value| value.to_string_lossy())
        .unwrap_or_else(|| "output.raw".into());
    let sequence = TEMPORARY_FILE_COUNTER.fetch_add(1, Ordering::Relaxed);
    parent.join(format!(
        ".{name}.eraw-{}-{sequence}.{purpose}",
        std::process::id()
    ))
}

fn create_temporary_output(target: &Path) -> io::Result<(PathBuf, File)> {
    for _ in 0..100 {
        let path = sibling_path(target, "tmp");
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(file) => return Ok((path, file)),
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(error),
        }
    }
    Err(io::ErrorKind::AlreadyExists.into())
}

fn commit_temporary_output(
    temporary: &Path,
    target: &Path,
    mut rename: impl FnMut(&Path, &Path) -> io::Result<()>,
) -> Result<(), ExportError> {
    let commit_error = |source| ExportError::Io {
        stage: OutputStage::Commit,
        source,
    };
    if !target.try_exists().map_err(commit_error)? {
        return rename(temporary, target).map_err(commit_error);
    }
    if target.is_dir() {
        return Err(commit_error(io::ErrorKind::IsADirectory.into()));
    }
    let backup_error = |source| ExportError::Io {
        stage: OutputStage::Backup,
        source,
    };
    let backup = loop {
        let candidate = sibling_path(target, "backup");
        if !candidate.try_exists().map_err(backup_error)? {
            break candidate;
        }
    };
    rename(target, &backup).map_err(backup_error)?;
    if let Err(commit) = rename(temporary, target) {
        return Err(match rename(&backup, target) {
            Ok(()) => ExportError::Restored { commit },
            Err(restore) => ExportError::RestoreFailed {
                commit,
                restore,
                backup,
            },
        });
    }
    let _ = fs::remove_file(backup);
    Ok(())
}

/// RAW and PNG share one same-directory write, flush, and replacement sequence.
/// Cancellation is honored until replacement starts; recovery must then finish.
pub(super) fn write_output<T>(
    target: &Path,
    should_continue: &impl Fn() -> bool,
    write: impl FnOnce(&mut BufWriter<File>) -> Result<T, ExportError>,
) -> Result<T, ExportError> {
    let (temporary, file) = create_temporary_output(target).map_err(|source| ExportError::Io {
        stage: OutputStage::Create,
        source,
    })?;
    let mut writer = BufWriter::with_capacity(BUFFER_BYTES, file);
    let written = write(&mut writer).and_then(|value| {
        if !should_continue() {
            return Err(ExportError::Cancelled);
        }
        writer.flush().map_err(|source| ExportError::Io {
            stage: OutputStage::Flush,
            source,
        })?;
        Ok(value)
    });
    // Close the file before rename/removal, without retrying failed or cancelled writes.
    drop(writer.into_parts());
    let result = written.and_then(|value| {
        if !should_continue() {
            return Err(ExportError::Cancelled);
        }
        commit_temporary_output(&temporary, target, |from, to| fs::rename(from, to))?;
        Ok(value)
    });
    if result.is_err() {
        let _ = fs::remove_file(temporary);
    }
    result
}

pub(crate) fn write_output_bytes(path: &Path, bytes: &[u8]) -> Result<(), ExportError> {
    write_output(path, &|| true, |writer| {
        writer.write_all(bytes).map_err(ExportError::write)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn replacement_failure_reports_whether_the_existing_file_was_restored() {
        let directory = sibling_path(&std::env::temp_dir().join("replace"), "test");
        fs::create_dir(&directory).unwrap();
        let target = directory.join("image.raw");
        let temporary = directory.join("temporary");
        fs::write(&target, b"original").unwrap();
        fs::write(&temporary, b"new").unwrap();

        for fail_restore in [false, true] {
            let error = commit_temporary_output(&temporary, &target, |from, to| {
                if from == temporary {
                    return Err(io::ErrorKind::PermissionDenied.into());
                }
                if fail_restore && to == target {
                    return Err(io::ErrorKind::AlreadyExists.into());
                }
                fs::rename(from, to)
            })
            .unwrap_err();

            let original = match error {
                ExportError::Restored { commit } => {
                    assert!(!fail_restore);
                    assert_eq!(commit.kind(), io::ErrorKind::PermissionDenied);
                    target.clone()
                }
                ExportError::RestoreFailed {
                    commit,
                    restore,
                    backup,
                } => {
                    assert!(fail_restore);
                    assert_eq!(commit.kind(), io::ErrorKind::PermissionDenied);
                    assert_eq!(restore.kind(), io::ErrorKind::AlreadyExists);
                    assert!(!target.exists());
                    assert_eq!(backup.parent(), Some(directory.as_path()));
                    backup
                }
                other => panic!("Unexpected replacement error: {other:?}"),
            };
            assert_eq!(fs::read(&original).unwrap(), b"original");
            assert_eq!(fs::read(&temporary).unwrap(), b"new");
            if fail_restore {
                fs::remove_file(original).unwrap();
            }
        }
        fs::remove_file(temporary).unwrap();
        fs::remove_dir(directory).unwrap();
    }

    #[test]
    fn output_failures_retain_the_failing_stage_and_clean_up_uncommitted_data() {
        let directory = sibling_path(&std::env::temp_dir().join("failure"), "test");
        let target = directory.join("image.raw");
        let error = write_output_bytes(&target, b"data").unwrap_err();
        assert!(
            matches!(error, ExportError::Io { stage: OutputStage::Create, source }
            if source.kind() == io::ErrorKind::NotFound)
        );

        fs::create_dir(&directory).unwrap();
        fs::write(&target, b"old").unwrap();
        let result = write_output(&target, &|| true, |writer| {
            writer.write_all(b"partial").map_err(ExportError::write)?;
            Err::<(), _>(ExportError::write(io::ErrorKind::StorageFull.into()))
        });
        assert!(
            matches!(result, Err(ExportError::Io { stage: OutputStage::Write, source })
            if source.kind() == io::ErrorKind::StorageFull)
        );
        assert_eq!(fs::read_dir(&directory).unwrap().count(), 1);
        assert_eq!(fs::read(&target).unwrap(), b"old");
        fs::remove_file(target).unwrap();
        fs::remove_dir(directory).unwrap();
    }
}
