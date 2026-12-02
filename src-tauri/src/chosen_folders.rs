//! Folders the user chose in the backend's folder dialog, and may therefore
//! become a vault.
//!
//! The vault list is what every path check compares against, so a vault folder
//! cannot be checked against it; it has to come from the user. The dialog is
//! opened by the backend and its answer recorded here, never a path the
//! interface hands over - a caller able to name a folder could otherwise make
//! any folder a vault (PRODUCT_DESIGN.md > Validating caller-supplied paths).

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

fn chosen() -> &'static Mutex<HashSet<PathBuf>> {
    static CHOSEN: OnceLock<Mutex<HashSet<PathBuf>>> = OnceLock::new();
    CHOSEN.get_or_init(|| Mutex::new(HashSet::new()))
}

/// Record a folder the user chose in the dialog, canonicalised so the same
/// folder reached by another route still matches.
pub fn record(folder: &Path) {
    if let Ok(canonical) = folder.canonicalize() {
        let mut set = match chosen().lock() {
            Ok(set) => set,
            Err(poisoned) => poisoned.into_inner(),
        };
        set.insert(canonical);
    }
}

/// Whether the user chose this folder in the dialog during this session.
pub fn is_chosen(folder: &Path) -> bool {
    let Ok(canonical) = folder.canonicalize() else {
        return false;
    };
    let set = match chosen().lock() {
        Ok(set) => set,
        Err(poisoned) => poisoned.into_inner(),
    };
    set.contains(&canonical)
}
