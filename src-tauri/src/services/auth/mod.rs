pub mod people;
pub mod security;
pub mod setup;
pub mod users;

pub use people::{
    create_person, delete_person, format_person_full_name, get_person_by_uuid, list_church_roles,
    list_people, restore_person, update_person,
};
pub use security::{
    generate_recovery_code, hash_secret, require_admin, require_editor_or_admin, require_session,
    validate_password_strength, verify_secret,
};
pub use setup::{
    get_church_config, get_setup_status, run_initial_setup, update_church_config,
    AdditionalUserInput, InitialSetupInput,
};
pub use users::{
    authenticate_user, authenticate_user_with_role, create_user_internal, create_user_with_person,
    create_user_with_person_and_roles, delete_local_user, get_user_by_uuid, list_active_users,
    list_all_users, map_user_row, regenerate_recovery_code,
    reset_admin_password_with_recovery_code, restore_local_user, set_church_account_password,
    switch_active_role, update_local_user, update_local_user_with_roles, update_own_account,
};
