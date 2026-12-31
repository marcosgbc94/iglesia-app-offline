use crate::domain::PersonReference;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlannerPersonRef {
    pub uuid: String,
    pub first_name: String,
    pub last_name: String,
    pub mother_last_name: Option<String>,
    pub reference: PersonReference,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlannerRoleBlock {
    pub uuid: String,
    pub role_type: String,
    pub label: Option<String>,
    pub sort_order: i64,
    pub notes: Option<String>,
    pub people: Vec<PlannerPersonRef>,
    pub external_people: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlannerEvent {
    pub uuid: String,
    pub title: String,
    pub event_type: String,
    pub event_date: Option<String>,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub space_uuid: Option<String>,
    pub space_name: Option<String>,
    pub address: Option<String>,
    pub coordinator_person_uuid: Option<String>,
    pub coordinator: Option<PlannerPersonRef>,
    pub setlist_uuid: Option<String>,
    pub setlist_name: Option<String>,
    pub notes: Option<String>,
    pub active: bool,
    pub vigencia: bool,
    pub created_at: String,
    pub updated_at: String,
    pub blocks: Vec<PlannerRoleBlock>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlannerRoleBlockInput {
    pub role_type: String,
    pub label: Option<String>,
    pub notes: Option<String>,
    #[serde(default)]
    pub person_uuids: Vec<String>,
    #[serde(default)]
    pub external_people: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlannerEventInput {
    pub uuid: Option<String>,
    pub title: String,
    pub event_type: String,
    pub event_date: Option<String>,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub space_uuid: Option<String>,
    pub address: Option<String>,
    pub coordinator_person_uuid: Option<String>,
    pub setlist_uuid: Option<String>,
    pub notes: Option<String>,
    #[serde(default)]
    pub blocks: Vec<PlannerRoleBlockInput>,
}
