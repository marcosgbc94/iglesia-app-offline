use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Alert {
    pub uuid: String,
    pub title: String,
    pub text: String,
    pub is_default: bool,
    pub created_by: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AlertInput {
    pub uuid: Option<String>,
    pub title: String,
    pub text: String,
}
