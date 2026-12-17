use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum UserRole {
    Administrator,
    Editor,
    Viewer,
}

impl UserRole {
    pub fn to_db_str(self) -> &'static str {
        match self {
            UserRole::Administrator => "Administrador",
            UserRole::Editor => "Editor",
            UserRole::Viewer => "Visualizador",
        }
    }

    pub fn from_db_str(value: &str) -> Self {
        match value {
            "Administrador" => UserRole::Administrator,
            "Editor" => UserRole::Editor,
            _ => UserRole::Viewer,
        }
    }

    pub fn can_edit_songs(self) -> bool {
        matches!(self, UserRole::Administrator | UserRole::Editor)
    }

    pub fn can_manage_catalogs(self) -> bool {
        matches!(self, UserRole::Administrator | UserRole::Editor)
    }

    pub fn is_admin(self) -> bool {
        matches!(self, UserRole::Administrator)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChurchConfig {
    pub uuid: String,
    pub name: String,
    pub address: Option<String>,
    pub pastor: Option<String>,
    pub ccli_number: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct User {
    pub uuid: String,
    pub username: String,
    pub display_name: String,
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub mother_last_name: Option<String>,
    pub role: UserRole,
    pub is_church_account: bool,
    pub has_password: bool,
    pub active: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SetupStatus {
    pub initialized: bool,
    pub church: Option<ChurchConfig>,
    pub users: Vec<User>,
    pub cloud_sync_enabled: bool,
    pub default_ui_theme: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SetupInitialResult {
    pub church: ChurchConfig,
    pub church_account: User,
    pub admin_user: User,
    pub recovery_code: String,
}
