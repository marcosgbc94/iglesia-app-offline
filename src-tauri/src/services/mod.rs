pub mod alert_service;
pub mod audit_service;
pub mod auth;
pub mod backup_service;
pub mod bible_service;
pub mod catalog;
pub mod church_service;
pub mod content_package_service;
pub mod log_service;
pub mod planner_service;
pub mod remote_server;
pub mod setlist_service;
pub mod songs;
pub mod source_service;

// Backward-compatible module aliases for existing callers and integration tests
pub use auth as auth_service;
pub use catalog as catalog_service;
pub use songs as song_service;
