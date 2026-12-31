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

    pub fn rank(self) -> u8 {
        match self {
            UserRole::Administrator => 1,
            UserRole::Editor => 2,
            UserRole::Viewer => 3,
        }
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
    pub denomination: Option<String>,
    pub denomination_other: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChurchSchedule {
    pub uuid: String,
    /// 0 = Monday .. 6 = Sunday
    pub day_of_week: i64,
    pub start_time: String,
    pub end_time: Option<String>,
    pub event_type: String,
    pub title: String,
    pub space_uuid: Option<String>,
    pub space_name: Option<String>,
    pub location: Option<String>,
    pub description: Option<String>,
    pub sort_order: i64,
    pub active: bool,
    pub vigencia: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChurchScheduleInput {
    pub uuid: Option<String>,
    pub day_of_week: i64,
    pub start_time: String,
    pub end_time: Option<String>,
    pub event_type: String,
    pub title: String,
    pub space_uuid: Option<String>,
    pub location: Option<String>,
    pub description: Option<String>,
    #[serde(default)]
    pub sort_order: i64,
    #[serde(default = "default_true")]
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChurchSpace {
    pub uuid: String,
    pub name: String,
    pub description: Option<String>,
    pub capacity: Option<i64>,
    pub location_note: Option<String>,
    /// "projector" | "sound" | "piano" | "ac" | "kitchen" | "restroom" | "streaming" | "whiteboard"
    pub equipment: Vec<String>,
    pub sort_order: i64,
    pub active: bool,
    pub vigencia: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChurchSpaceInput {
    pub uuid: Option<String>,
    pub name: String,
    pub description: Option<String>,
    pub capacity: Option<i64>,
    pub location_note: Option<String>,
    #[serde(default)]
    pub equipment: Vec<String>,
    #[serde(default)]
    pub sort_order: i64,
    #[serde(default = "default_true")]
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MinistryPersonRef {
    pub uuid: String,
    pub first_name: String,
    pub last_name: String,
    pub mother_last_name: Option<String>,
    pub reference: PersonReference,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MinistryScheduleSlot {
    pub uuid: String,
    /// 0 = Monday .. 6 = Sunday (optional)
    pub day_of_week: Option<i64>,
    pub date: Option<String>,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub note: Option<String>,
    pub sort_order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MinistryScheduleSlotInput {
    pub day_of_week: Option<i64>,
    pub date: Option<String>,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChurchMinistry {
    pub uuid: String,
    pub name: String,
    /// "ministry" | "group"
    pub kind: String,
    /// "church" | "external"
    pub scope: String,
    pub is_missionary: bool,
    pub description: Option<String>,
    pub leaders: Vec<MinistryPersonRef>,
    pub members: Vec<MinistryPersonRef>,
    pub schedules: Vec<MinistryScheduleSlot>,
    pub sort_order: i64,
    pub active: bool,
    pub vigencia: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChurchMinistryInput {
    pub uuid: Option<String>,
    pub name: String,
    /// "ministry" | "group"
    #[serde(default = "default_ministry_kind")]
    pub kind: String,
    /// "church" | "external"
    #[serde(default = "default_ministry_scope")]
    pub scope: String,
    #[serde(default)]
    pub is_missionary: bool,
    pub description: Option<String>,
    #[serde(default)]
    pub leader_person_uuids: Vec<String>,
    #[serde(default)]
    pub member_person_uuids: Vec<String>,
    #[serde(default)]
    pub schedules: Vec<MinistryScheduleSlotInput>,
    #[serde(default)]
    pub sort_order: i64,
    #[serde(default = "default_true")]
    pub active: bool,
}

fn default_ministry_kind() -> String {
    "ministry".to_string()
}

fn default_ministry_scope() -> String {
    "church".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MissionDonation {
    pub uuid: String,
    pub donation_date: String,
    /// "person" | "ministry"
    pub recipient_type: String,
    pub recipient_person_uuid: Option<String>,
    pub recipient_ministry_uuid: Option<String>,
    pub recipient_name: String,
    pub recipient_ministry_kind: Option<String>,
    /// "church" | "person" | "ministry"
    pub donor_type: String,
    pub donor_person_uuid: Option<String>,
    pub donor_ministry_uuid: Option<String>,
    pub donor_name: Option<String>,
    pub includes_money: bool,
    pub amount: Option<f64>,
    pub currency: Option<String>,
    /// "cash" | "transfer"
    pub payment_method: Option<String>,
    pub transfer_reference: Option<String>,
    /// "groceries" | "household" | "clothing" | "other"
    pub goods_categories: Vec<String>,
    pub goods_detail: Option<String>,
    pub notes: Option<String>,
    pub sent: bool,
    pub sent_at: Option<String>,
    pub active: bool,
    pub vigencia: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MissionDonationInput {
    pub uuid: Option<String>,
    pub donation_date: Option<String>,
    pub recipient_type: String,
    pub recipient_person_uuid: Option<String>,
    pub recipient_ministry_uuid: Option<String>,
    #[serde(default = "default_donor_type")]
    pub donor_type: String,
    pub donor_person_uuid: Option<String>,
    pub donor_ministry_uuid: Option<String>,
    #[serde(default)]
    pub includes_money: bool,
    pub amount: Option<f64>,
    pub currency: Option<String>,
    pub payment_method: Option<String>,
    pub transfer_reference: Option<String>,
    #[serde(default)]
    pub goods_categories: Vec<String>,
    pub goods_detail: Option<String>,
    pub notes: Option<String>,
    #[serde(default)]
    pub sent: bool,
}

fn default_donor_type() -> String {
    "church".to_string()
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PersonReference {
    Hno,
    Hna,
    Visita,
}

impl Default for PersonReference {
    fn default() -> Self {
        PersonReference::Hno
    }
}

impl PersonReference {
    pub fn to_db_str(self) -> &'static str {
        match self {
            PersonReference::Hno => "hno",
            PersonReference::Hna => "hna",
            PersonReference::Visita => "visita",
        }
    }

    pub fn from_db_str(value: &str) -> Self {
        match value.trim().to_ascii_lowercase().as_str() {
            "hna" => PersonReference::Hna,
            "visita" => PersonReference::Visita,
            _ => PersonReference::Hno,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChurchRole {
    pub id: i64,
    pub key: String,
    pub label_m: String,
    pub label_f: String,
    pub sort_order: i64,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersonLinkedUser {
    pub uuid: String,
    pub username: String,
    pub display_name: String,
    pub role: UserRole,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Person {
    pub uuid: String,
    pub first_name: String,
    pub last_name: String,
    pub mother_last_name: Option<String>,
    pub reference: PersonReference,
    pub notes: Option<String>,
    pub active: bool,
    pub vigencia: bool,
    pub created_by: Option<String>,
    pub created_at: String,
    pub updated_by: Option<String>,
    pub updated_at: String,
    pub deleted_at: Option<String>,
    pub deleted_by: Option<String>,
    pub roles: Vec<ChurchRole>,
    pub linked_users: Vec<PersonLinkedUser>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersonInput {
    pub first_name: String,
    pub last_name: String,
    pub mother_last_name: Option<String>,
    #[serde(default)]
    pub reference: PersonReference,
    #[serde(default)]
    pub notes: Option<String>,
    #[serde(default)]
    pub role_ids: Vec<i64>,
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
    pub person_uuid: Option<String>,
    pub person_reference: Option<PersonReference>,
    pub role: UserRole,
    #[serde(default)]
    pub roles: Vec<UserRole>,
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
