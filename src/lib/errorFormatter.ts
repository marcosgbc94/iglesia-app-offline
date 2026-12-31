import { tCurrent } from "@/i18n";

export interface UserFacingError {
  code: string;
  message: string;
}

const TECHNICAL_PREFIXES = [
  /^Database error:\s*/i,
  /^Validation error:\s*/i,
  /^Forbidden:\s*/i,
  /^Unauthorized:\s*/i,
  /^Not found:\s*/i,
  /^Security error:\s*/i,
  /^IO error:\s*/i,
  /^Internal error:\s*/i,
  /^Error:\s*/i,
];

function stripTechnicalPrefix(raw: string): string {
  let msg = raw.trim();
  for (const re of TECHNICAL_PREFIXES) {
    msg = msg.replace(re, "");
  }
  return msg.trim();
}

/**
 * Converts raw Rust / SQLite / OS / Tauri error strings into a clear, localized
 * user-facing message paired with a short support error code (`HD-<AREA>-<NNN>`).
 */
export function formatUserFacingErrorDetail(err: unknown): UserFacingError {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  const cleaned = stripTechnicalPrefix(raw);
  if (!cleaned) {
    return { code: "HD-GEN-001", message: tCurrent("errors.genericUnexpected") };
  }

  // 1. Structured domain error codes
  const usernameTakenMatch = cleaned.match(/^ERR_USERNAME_TAKEN:(.+)$/i);
  if (usernameTakenMatch) {
    return {
      code: "HD-USR-001",
      message: tCurrent("errors.usernameTaken", { username: usernameTakenMatch[1].trim() }),
    };
  }
  if (/^ERR_ROLE_NOT_ASSIGNED$/i.test(cleaned)) {
    return { code: "HD-USR-002", message: tCurrent("errors.roleNotAssigned") };
  }
  if (/^ERR_CHURCH_SINGLE_ROLE$/i.test(cleaned)) {
    return { code: "HD-USR-003", message: tCurrent("errors.churchSingleRole") };
  }
  if (/^ERR_PERSON_ALREADY_HAS_USER$/i.test(cleaned)) {
    return { code: "HD-USR-004", message: tCurrent("errors.personAlreadyHasUser") };
  }
  if (/^ERR_PERSON_IN_TRASH$/i.test(cleaned)) {
    return { code: "HD-USR-005", message: tCurrent("errors.personInTrash") };
  }
  const spaceNameTakenMatch = cleaned.match(/^ERR_SPACE_NAME_TAKEN:(.+)$/i);
  if (spaceNameTakenMatch) {
    return {
      code: "HD-SPC-001",
      message: tCurrent("errors.spaceNameTaken", { name: spaceNameTakenMatch[1].trim() }),
    };
  }

  // 2. SQLite constraint, lock, and schema errors
  if (/UNIQUE constraint failed:\s*usuarios\.usuario/i.test(cleaned)) {
    return { code: "HD-USR-001", message: tCurrent("errors.usernameTakenGeneric") };
  }
  if (/UNIQUE constraint failed/i.test(cleaned)) {
    return { code: "HD-DB-001", message: tCurrent("errors.duplicateRecord") };
  }
  if (/FOREIGN KEY constraint failed/i.test(cleaned)) {
    return { code: "HD-DB-002", message: tCurrent("errors.foreignKeyConstraint") };
  }
  if (/CHECK constraint failed/i.test(cleaned)) {
    return { code: "HD-DB-003", message: tCurrent("errors.invalidFieldValue") };
  }
  if (/NOT NULL constraint failed/i.test(cleaned)) {
    return { code: "HD-DB-004", message: tCurrent("errors.requiredFieldMissing") };
  }
  if (/database is locked|SQLITE_BUSY/i.test(cleaned)) {
    return { code: "HD-DB-005", message: tCurrent("errors.databaseBusy") };
  }
  if (/has no column named|no such column|no such table|SQLITE_CORRUPT|SQLITE_ERROR/i.test(cleaned)) {
    return { code: "HD-DB-006", message: tCurrent("errors.databaseSchemaMismatch") };
  }

  // 3. Authentication & permission errors
  if (/^Incorrect password\.?$/i.test(cleaned)) {
    return { code: "HD-AUTH-001", message: tCurrent("errors.incorrectPassword") };
  }
  if (/^Invalid user account\.?$/i.test(cleaned)) {
    return { code: "HD-AUTH-002", message: tCurrent("errors.invalidUserAccount") };
  }
  if (/^This account requires a configured password\.?$/i.test(cleaned)) {
    return { code: "HD-AUTH-003", message: tCurrent("errors.passwordRequired") };
  }
  if (/^No active user session\.?$/i.test(cleaned)) {
    return { code: "HD-AUTH-004", message: tCurrent("errors.noActiveSession") };
  }
  if (/^Administrator privileges required\.?$/i.test(cleaned) || /^Only Administrators can/i.test(cleaned)) {
    return { code: "HD-AUTH-005", message: tCurrent("errors.adminRequired") };
  }
  if (/^Editor or Administrator privileges required\.?$/i.test(cleaned)) {
    return { code: "HD-AUTH-006", message: tCurrent("errors.editorRequired") };
  }
  if (/^User not found\.?$/i.test(cleaned)) {
    return { code: "HD-AUTH-007", message: tCurrent("errors.userNotFound") };
  }
  if (/^Username and display name are required\.?$/i.test(cleaned)) {
    return { code: "HD-VAL-002", message: tCurrent("errors.usernameAndDisplayRequired") };
  }
  if (/^Display name is required\.?$/i.test(cleaned)) {
    return { code: "HD-VAL-003", message: tCurrent("errors.displayNameRequired") };
  }

  // 4. Security, Filesystem, Network, and Parsing technical errors
  if (/path traversal|unsafe path/i.test(cleaned) || /^Security error:/i.test(raw)) {
    return { code: "HD-SEC-001", message: tCurrent("errors.securityBlocked") };
  }
  if (/os error 2\b|ENOENT|No such file or directory|cannot find the path|cannot find the file/i.test(cleaned)) {
    return { code: "HD-FS-001", message: tCurrent("errors.fileNotFound") };
  }
  if (
    /os error 5\b|os error 32\b|EACCES|EPERM|permission denied|being used by another process|Access is denied/i.test(
      cleaned
    )
  ) {
    return { code: "HD-FS-002", message: tCurrent("errors.fileAccessDenied") };
  }
  if (
    /failed to fetch|network error|ECONNREFUSED|connection refused|timed out|dns error|error sending request/i.test(
      cleaned
    )
  ) {
    return { code: "HD-NET-001", message: tCurrent("errors.networkUnavailable") };
  }
  if (
    /invalid zip|EOF while parsing|unexpected token|JSON\.parse|expected value at line|missing field/i.test(
      cleaned
    )
  ) {
    return { code: "HD-FMT-001", message: tCurrent("errors.invalidFileFormat") };
  }

  // 5. Preserve already human-readable backend validation/business messages
  if (/^Validation error:/i.test(raw)) {
    return { code: "HD-VAL-001", message: cleaned };
  }
  if (/^Not found:/i.test(raw)) {
    return { code: "HD-NF-001", message: cleaned };
  }
  if (/^Forbidden:/i.test(raw)) {
    return { code: "HD-AUTH-005", message: cleaned };
  }

  return { code: "HD-GEN-001", message: cleaned };
}

/**
 * Convenience wrapper returning only the localized human-readable message.
 */
export function formatUserFacingError(err: unknown): string {
  return formatUserFacingErrorDetail(err).message;
}
