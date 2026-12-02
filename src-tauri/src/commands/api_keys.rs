//! API keys in the operating system's credential store (PRODUCT_DESIGN.md >
//! API keys).
//!
//! All keys are one entry, a JSON object from key name to key, so an update
//! of an unsigned app asks for access once rather than once per key. Only the
//! names Nodus uses are accepted, so no other credential is reachable here.

use std::collections::BTreeMap;
use std::sync::Mutex;

const SERVICE: &str = "nodus";
const ACCOUNT: &str = "api-keys";

/// One read-modify-write at a time, so two settings changes cannot drop each other
static ENTRY_LOCK: Mutex<()> = Mutex::new(());

type Keys = BTreeMap<String, String>;

/// `llm-<provider>`, `web-search` or `zotero`
pub(crate) fn is_key_name(name: &str) -> bool {
    if name == "web-search" || name == "zotero" {
        return true;
    }
    name.strip_prefix("llm-").is_some_and(|provider| {
        !provider.is_empty()
            && provider.len() <= 40
            && provider
                .chars()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
    })
}

/// The stored keys with any name Nodus does not use left out
pub(crate) fn parse_keys(stored: Option<&str>) -> Keys {
    let Some(text) = stored else {
        return Keys::new();
    };
    serde_json::from_str::<Keys>(text)
        .unwrap_or_default()
        .into_iter()
        .filter(|(name, value)| is_key_name(name) && !value.is_empty())
        .collect()
}

/// The keys after setting `name` to `value`; an empty value removes it
pub(crate) fn with_key(mut keys: Keys, name: &str, value: &str) -> Keys {
    if value.is_empty() {
        keys.remove(name);
    } else {
        keys.insert(name.to_string(), value.to_string());
    }
    keys
}

fn entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new(SERVICE, ACCOUNT).map_err(|e| format!("Credential store unavailable: {e}"))
}

fn read_entry() -> Result<Option<String>, String> {
    match entry()?.get_password() {
        Ok(text) => Ok(Some(text)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("Credential store unavailable: {e}")),
    }
}

fn write_entry(keys: &Keys) -> Result<(), String> {
    let entry = entry()?;
    if keys.is_empty() {
        return match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(format!("Credential store unavailable: {e}")),
        };
    }
    let text = serde_json::to_string(keys).map_err(|e| e.to_string())?;
    entry
        .set_password(&text)
        .map_err(|e| format!("Credential store unavailable: {e}"))
}

/// Every stored key, read once at startup
#[tauri::command]
pub async fn get_api_keys() -> Result<Keys, String> {
    tokio::task::spawn_blocking(|| {
        let _guard = ENTRY_LOCK.lock().map_err(|e| e.to_string())?;
        Ok(parse_keys(read_entry()?.as_deref()))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Store one key; an empty value removes it
#[tauri::command]
pub async fn set_api_key(name: String, value: String) -> Result<(), String> {
    if !is_key_name(&name) {
        return Err(format!("Not an API key name: {name}"));
    }
    tokio::task::spawn_blocking(move || {
        let _guard = ENTRY_LOCK.lock().map_err(|e| e.to_string())?;
        let keys = with_key(parse_keys(read_entry()?.as_deref()), &name, &value);
        write_entry(&keys)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_only_the_key_names_nodus_uses() {
        for name in [
            "llm-openai",
            "llm-openai-compatible",
            "web-search",
            "zotero",
        ] {
            assert!(is_key_name(name), "{name}");
        }
        for name in [
            "",
            "llm-",
            "llm-Open",
            "llm-a/b",
            "ssh",
            "zotero ",
            "web_search",
        ] {
            assert!(!is_key_name(name), "{name}");
        }
        assert!(!is_key_name(&format!("llm-{}", "a".repeat(41))));
    }

    #[test]
    fn leaves_out_unknown_names_and_empty_values() {
        let keys = parse_keys(Some(r#"{"zotero":"z","other":"x","llm-openai":""}"#));
        assert_eq!(keys.len(), 1);
        assert_eq!(keys["zotero"], "z");
    }

    #[test]
    fn treats_a_missing_or_damaged_entry_as_no_keys() {
        assert!(parse_keys(None).is_empty());
        assert!(parse_keys(Some("not json")).is_empty());
    }

    #[test]
    fn sets_and_removes_one_key_without_touching_the_others() {
        let keys = with_key(Keys::new(), "zotero", "z");
        let keys = with_key(keys, "web-search", "w");
        let keys = with_key(keys, "zotero", "");
        assert_eq!(keys.len(), 1);
        assert_eq!(keys["web-search"], "w");
    }
}
