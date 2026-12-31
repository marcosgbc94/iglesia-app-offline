use crate::domain::{
    ChurchMinistry, ChurchMinistryInput, ChurchSchedule, ChurchScheduleInput, ChurchSpace,
    ChurchSpaceInput, MissionDonation, MissionDonationInput,
};
use crate::error::AppResult;
use crate::services::church_service;
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub async fn list_church_schedules(
    state: State<'_, AppState>,
    include_deleted: Option<bool>,
) -> AppResult<Vec<ChurchSchedule>> {
    let trash = include_deleted.unwrap_or(false);
    state.with_session(|conn, _| church_service::list_church_schedules(conn, trash))
}

#[tauri::command]
pub async fn save_church_schedule(
    state: State<'_, AppState>,
    input: ChurchScheduleInput,
) -> AppResult<ChurchSchedule> {
    state.with_admin(|conn, admin| church_service::save_church_schedule(conn, admin, input))
}

#[tauri::command]
pub async fn delete_church_schedule(state: State<'_, AppState>, uuid: String) -> AppResult<()> {
    state.with_admin(|conn, admin| church_service::delete_church_schedule(conn, admin, &uuid))
}

#[tauri::command]
pub async fn restore_church_schedule(
    state: State<'_, AppState>,
    uuid: String,
) -> AppResult<ChurchSchedule> {
    state.with_admin(|conn, admin| church_service::restore_church_schedule(conn, admin, &uuid))
}

#[tauri::command]
pub async fn list_church_ministries(
    state: State<'_, AppState>,
    include_deleted: Option<bool>,
) -> AppResult<Vec<ChurchMinistry>> {
    let trash = include_deleted.unwrap_or(false);
    state.with_session(|conn, _| church_service::list_church_ministries(conn, trash))
}

#[tauri::command]
pub async fn save_church_ministry(
    state: State<'_, AppState>,
    input: ChurchMinistryInput,
) -> AppResult<ChurchMinistry> {
    state.with_admin(|conn, admin| church_service::save_church_ministry(conn, admin, input))
}

#[tauri::command]
pub async fn delete_church_ministry(state: State<'_, AppState>, uuid: String) -> AppResult<()> {
    state.with_admin(|conn, admin| church_service::delete_church_ministry(conn, admin, &uuid))
}

#[tauri::command]
pub async fn restore_church_ministry(
    state: State<'_, AppState>,
    uuid: String,
) -> AppResult<ChurchMinistry> {
    state.with_admin(|conn, admin| church_service::restore_church_ministry(conn, admin, &uuid))
}

#[tauri::command]
pub async fn list_mission_donations(
    state: State<'_, AppState>,
    include_deleted: Option<bool>,
) -> AppResult<Vec<MissionDonation>> {
    let trash = include_deleted.unwrap_or(false);
    state.with_session(|conn, _| church_service::list_mission_donations(conn, trash))
}

#[tauri::command]
pub async fn save_mission_donation(
    state: State<'_, AppState>,
    input: MissionDonationInput,
) -> AppResult<MissionDonation> {
    state.with_admin(|conn, admin| church_service::save_mission_donation(conn, admin, input))
}

#[tauri::command]
pub async fn toggle_mission_donation_sent(
    state: State<'_, AppState>,
    uuid: String,
    sent: bool,
) -> AppResult<MissionDonation> {
    state.with_admin(|conn, admin| {
        church_service::toggle_mission_donation_sent(conn, admin, &uuid, sent)
    })
}

#[tauri::command]
pub async fn delete_mission_donation(state: State<'_, AppState>, uuid: String) -> AppResult<()> {
    state.with_admin(|conn, admin| church_service::delete_mission_donation(conn, admin, &uuid))
}

#[tauri::command]
pub async fn restore_mission_donation(
    state: State<'_, AppState>,
    uuid: String,
) -> AppResult<MissionDonation> {
    state.with_admin(|conn, admin| church_service::restore_mission_donation(conn, admin, &uuid))
}

#[tauri::command]
pub async fn list_church_spaces(
    state: State<'_, AppState>,
    include_deleted: Option<bool>,
) -> AppResult<Vec<ChurchSpace>> {
    let trash = include_deleted.unwrap_or(false);
    state.with_session(|conn, _| church_service::list_church_spaces(conn, trash))
}

#[tauri::command]
pub async fn save_church_space(
    state: State<'_, AppState>,
    input: ChurchSpaceInput,
) -> AppResult<ChurchSpace> {
    state.with_admin(|conn, admin| church_service::save_church_space(conn, admin, input))
}

#[tauri::command]
pub async fn delete_church_space(state: State<'_, AppState>, uuid: String) -> AppResult<()> {
    state.with_admin(|conn, admin| church_service::delete_church_space(conn, admin, &uuid))
}

#[tauri::command]
pub async fn restore_church_space(
    state: State<'_, AppState>,
    uuid: String,
) -> AppResult<ChurchSpace> {
    state.with_admin(|conn, admin| church_service::restore_church_space(conn, admin, &uuid))
}
