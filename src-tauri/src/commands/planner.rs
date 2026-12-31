use crate::domain::{PlannerEvent, PlannerEventInput};
use crate::error::AppResult;
use crate::services::planner_service;
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub async fn list_planner_events(
    state: State<'_, AppState>,
    include_deleted: Option<bool>,
) -> AppResult<Vec<PlannerEvent>> {
    let include_trash = include_deleted.unwrap_or(false);
    if include_trash {
        state.with_editor(|conn, _| planner_service::list_planner_events(conn, true))
    } else {
        state.with_session(|conn, _| planner_service::list_planner_events(conn, false))
    }
}

#[tauri::command]
pub async fn save_planner_event(
    state: State<'_, AppState>,
    input: PlannerEventInput,
) -> AppResult<PlannerEvent> {
    state.with_editor(|conn, actor| planner_service::save_planner_event(conn, actor, input))
}

#[tauri::command]
pub async fn delete_planner_event(
    state: State<'_, AppState>,
    event_uuid: String,
) -> AppResult<()> {
    state.with_editor(|conn, actor| {
        planner_service::delete_planner_event(conn, actor, &event_uuid)
    })
}

#[tauri::command]
pub async fn restore_planner_event(
    state: State<'_, AppState>,
    event_uuid: String,
) -> AppResult<PlannerEvent> {
    state.with_editor(|conn, actor| {
        planner_service::restore_planner_event(conn, actor, &event_uuid)
    })
}
