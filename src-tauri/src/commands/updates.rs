//! Whether a newer release exists (PRODUCT_DESIGN.md > Updates).
//!
//! Asks this repository's GitHub releases list, a fixed address, and returns
//! the newest release above the installed version with a link to its page.
//! Nothing is downloaded: until updater signing exists the app does not
//! install in place.

use serde::{Deserialize, Serialize};

const RELEASES_URL: &str = "https://api.github.com/repos/sorenwacker/nodus/releases?per_page=30";
/// A release page link is shown only when it belongs to this repository
const RELEASE_PAGE_PREFIX: &str = "https://github.com/sorenwacker/nodus/releases/";

#[derive(Debug, Deserialize)]
pub(crate) struct GithubRelease {
    tag_name: String,
    #[serde(default)]
    prerelease: bool,
    #[serde(default)]
    draft: bool,
    html_url: String,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct NewerRelease {
    pub version: String,
    pub current_version: String,
    pub url: String,
}

/// The newest published release above `current`, or none. A release
/// candidate is offered only to someone running one.
pub(crate) fn newest_after(current: &str, releases: &[GithubRelease]) -> Option<NewerRelease> {
    let installed = rank(current)?;
    let running_candidate = installed.3 != u64::MAX;
    releases
        .iter()
        .filter(|r| !r.draft && r.html_url.starts_with(RELEASE_PAGE_PREFIX))
        .filter(|r| running_candidate || !r.prerelease)
        .filter_map(|r| {
            let version = r.tag_name.trim_start_matches('v').to_string();
            rank(&version).map(|key| (key, version, r))
        })
        .filter(|(key, _, _)| *key > installed)
        .max_by(|a, b| a.0.cmp(&b.0))
        .map(|(_, version, r)| NewerRelease {
            version,
            current_version: current.to_string(),
            url: r.html_url.clone(),
        })
}

/// A version as a sortable key: `X.Y.Z` above every `X.Y.Z-rc.N`
fn rank(version: &str) -> Option<(u64, u64, u64, u64)> {
    let (core, candidate) = match version.split_once("-rc.") {
        Some((core, n)) => (core, n.parse().ok()?),
        None => (version, u64::MAX),
    };
    let mut parts = core.split('.').map(|p| p.parse::<u64>().ok());
    let key = (parts.next()??, parts.next()??, parts.next()??, candidate);
    if parts.next().is_some() {
        return None;
    }
    Some(key)
}

/// Ask the releases list whether a newer version exists
#[tauri::command]
pub async fn check_for_newer_release() -> Result<Option<NewerRelease>, String> {
    let client = reqwest::Client::builder()
        .user_agent("Nodus update check")
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| e.to_string())?;
    let releases: Vec<GithubRelease> = client
        .get(RELEASES_URL)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| e.to_string())?
        .error_for_status()
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;
    Ok(newest_after(env!("CARGO_PKG_VERSION"), &releases))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(tag: &str, prerelease: bool) -> GithubRelease {
        GithubRelease {
            tag_name: tag.to_string(),
            prerelease,
            draft: false,
            html_url: format!("{}tag/{}", RELEASE_PAGE_PREFIX, tag),
        }
    }

    #[test]
    fn offers_the_newest_release_above_the_installed_one() {
        let releases = [
            release("v1.6.0", false),
            release("v1.8.0", false),
            release("v1.7.0", false),
        ];
        let newer = newest_after("1.6.0", &releases).expect("a newer release");
        assert_eq!(newer.version, "1.8.0");
        assert_eq!(newer.current_version, "1.6.0");
        assert_eq!(newer.url, format!("{}tag/v1.8.0", RELEASE_PAGE_PREFIX));
    }

    #[test]
    fn offers_nothing_when_the_installed_one_is_newest() {
        assert_eq!(
            newest_after(
                "1.8.0",
                &[release("v1.8.0", false), release("v1.7.0", false)]
            ),
            None
        );
    }

    #[test]
    fn offers_a_release_candidate_only_to_someone_running_one() {
        let releases = [release("v1.7.0-rc.5", true), release("v1.6.0", false)];
        assert_eq!(newest_after("1.6.0", &releases), None);
        let newer = newest_after("1.7.0-rc.4", &releases).expect("the next candidate");
        assert_eq!(newer.version, "1.7.0-rc.5");
    }

    #[test]
    fn ranks_a_release_above_its_candidates() {
        let releases = [release("v1.7.0", false), release("v1.7.0-rc.9", true)];
        assert_eq!(
            newest_after("1.7.0-rc.4", &releases).unwrap().version,
            "1.7.0"
        );
        assert_eq!(newest_after("1.7.0", &releases), None);
    }

    #[test]
    fn skips_drafts_and_links_outside_this_repository() {
        let mut draft = release("v2.0.0", false);
        draft.draft = true;
        let mut elsewhere = release("v3.0.0", false);
        elsewhere.html_url = "https://example.org/nodus/v3.0.0".to_string();
        assert_eq!(newest_after("1.0.0", &[draft, elsewhere]), None);
    }
}
