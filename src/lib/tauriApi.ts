import { invoke } from "@tauri-apps/api/core";
import { emit, listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  Alert,
  AlertInput,
  AudioOutputInfo,
  AutoBackupStatus,
  BackgroundAsset,
  BootProgress,
  ContentPackageExportOptions,
  ContentPackageExportResult,
  ContentPackageImportResult,
  Author,
  BibleBook,
  BibleFavorite,
  BibleVerse,
  BibleVersion,
  CcliReport,
  ChurchConfig,
  ChurchMinistry,
  ChurchMinistryInput,
  ChurchRole,
  ChurchSchedule,
  ChurchScheduleInput,
  ChurchSpace,
  ChurchSpaceInput,
  MissionDonation,
  MissionDonationInput,
  DashboardStats,
  FactoryDefaultsManifest,
  FactoryResetResult,
  KeyboardShortcut,
  Language,
  LiveProjectionPayload,
  LyricsApiSource,
  LyricsApiTestResult,
  MonitorDescriptor,
  MusicGenre,
  Person,
  PersonInput,
  PlannerEvent,
  PlannerEventInput,
  ProjectorPreferences,
  ProjectorStyleInput,
  ProjectorStylePreset,
  SaveLyricsApiSourceInput,
  Setlist,
  SetlistItemInput,
  SetupInitialResult,
  SetupStatus,
  Song,
  SongFilter,
  SongInput,
  SongLocalMedia,
  SongSlideInput,
  SongSource,
  SongSourceInput,
  SongSummary,
  SongType,
  SyncStatusSummary,
  SystemParameter,
  Tag,
  Tone,
  User,
  UserRole,
  WebLyricsResult,
  WebLyricsSearchQuery,
} from "@/types/models";

export const api = {
  // Boot & Setup / Auth
  getBootProgress: () => invoke<BootProgress>("get_boot_progress"),
  getSetupStatus: () => invoke<SetupStatus>("get_setup_status"),
  runInitialSetup: (input: {
    churchName: string;
    address?: string;
    pastor?: string;
    ccliNumber?: string;
    adminUsername: string;
    adminDisplayName: string;
    adminPassword: string;
    adminPerson?: PersonInput;
    additionalUsers: {
      username: string;
      displayName: string;
      password: string;
      role: UserRole;
      linkToAdminPerson?: boolean;
      person?: PersonInput;
    }[];
  }) => invoke<SetupInitialResult>("run_initial_setup", { input }),
  loginUser: (userUuid: string, password?: string, role?: UserRole | null) =>
    invoke<User>("login_user", { userUuid, password: password || null, role: role || null }),
  switchActiveRole: (role: UserRole) => invoke<User>("switch_active_role", { role }),
  logoutUser: () => invoke<void>("logout_user"),
  getActiveUser: () => invoke<User | null>("get_active_user"),
  createLocalUser: (
    username: string,
    displayName: string,
    password: string,
    role: UserRole,
    personUuid?: string | null,
    newPerson?: PersonInput | null,
    roles?: UserRole[] | null
  ) =>
    invoke<User>("create_local_user", {
      username,
      displayName,
      password,
      role,
      personUuid: personUuid || null,
      newPerson: newPerson || null,
      roles: roles && roles.length > 0 ? roles : null,
    }),
  listAllUsers: (includeDeleted = false) =>
    invoke<User[]>("list_all_users", { includeDeleted }),
  deleteLocalUser: (userUuid: string) => invoke<void>("delete_local_user", { userUuid }),
  restoreLocalUser: (userUuid: string) => invoke<User>("restore_local_user", { userUuid }),
  listChurchRoles: () => invoke<ChurchRole[]>("list_church_roles"),
  listPeople: (includeDeleted = false) =>
    invoke<Person[]>("list_people", { includeDeleted }),
  createPerson: (input: PersonInput) => invoke<Person>("create_person", { input }),
  updatePerson: (personUuid: string, input: PersonInput, active: boolean) =>
    invoke<Person>("update_person", { personUuid, input, active }),
  deletePerson: (personUuid: string) => invoke<void>("delete_person", { personUuid }),
  restorePerson: (personUuid: string) => invoke<Person>("restore_person", { personUuid }),
  listPlannerEvents: (includeDeleted = false) =>
    invoke<PlannerEvent[]>("list_planner_events", { includeDeleted }),
  savePlannerEvent: (input: PlannerEventInput) =>
    invoke<PlannerEvent>("save_planner_event", { input }),
  deletePlannerEvent: (eventUuid: string) =>
    invoke<void>("delete_planner_event", { eventUuid }),
  restorePlannerEvent: (eventUuid: string) =>
    invoke<PlannerEvent>("restore_planner_event", { eventUuid }),
  updateLocalUser: (
    userUuid: string,
    displayName: string,
    role: UserRole,
    activeFlag: boolean,
    currentPassword?: string | null,
    newPassword?: string | null,
    personUuid?: string | null,
    roles?: UserRole[] | null
  ) =>
    invoke<User>("update_local_user", {
      userUuid,
      displayName,
      role,
      activeFlag,
      currentPassword: currentPassword || null,
      newPassword: newPassword || null,
      personUuid: personUuid || null,
      roles: roles && roles.length > 0 ? roles : null,
    }),
  setChurchAccountPassword: (adminPassword: string, newPassword?: string | null) =>
    invoke<User>("set_church_account_password", {
      adminPassword,
      newPassword: newPassword || null,
    }),
  resetAdminPassword: (adminUsername: string, recoveryCode: string, newPassword: string) =>
    invoke<User>("reset_admin_password", { adminUsername, recoveryCode, newPassword }),
  regenerateRecoveryCode: (adminPassword: string) =>
    invoke<string>("regenerate_recovery_code", { adminPassword }),
  updateChurchConfig: (
    name: string,
    address?: string,
    pastor?: string,
    ccliNumber?: string,
    denomination?: string,
    denominationOther?: string
  ) =>
    invoke<ChurchConfig>("update_church_config", {
      name,
      address,
      pastor,
      ccliNumber,
      denomination,
      denominationOther,
    }),
  listChurchSchedules: (includeDeleted = false) =>
    invoke<ChurchSchedule[]>("list_church_schedules", { includeDeleted }),
  saveChurchSchedule: (input: ChurchScheduleInput) =>
    invoke<ChurchSchedule>("save_church_schedule", { input }),
  deleteChurchSchedule: (uuid: string) => invoke<void>("delete_church_schedule", { uuid }),
  restoreChurchSchedule: (uuid: string) =>
    invoke<ChurchSchedule>("restore_church_schedule", { uuid }),
  listChurchMinistries: (includeDeleted = false) =>
    invoke<ChurchMinistry[]>("list_church_ministries", { includeDeleted }),
  saveChurchMinistry: (input: ChurchMinistryInput) =>
    invoke<ChurchMinistry>("save_church_ministry", { input }),
  deleteChurchMinistry: (uuid: string) => invoke<void>("delete_church_ministry", { uuid }),
  restoreChurchMinistry: (uuid: string) =>
    invoke<ChurchMinistry>("restore_church_ministry", { uuid }),
  listMissionDonations: (includeDeleted = false) =>
    invoke<MissionDonation[]>("list_mission_donations", { includeDeleted }),
  saveMissionDonation: (input: MissionDonationInput) =>
    invoke<MissionDonation>("save_mission_donation", { input }),
  toggleMissionDonationSent: (uuid: string, sent: boolean) =>
    invoke<MissionDonation>("toggle_mission_donation_sent", { uuid, sent }),
  deleteMissionDonation: (uuid: string) => invoke<void>("delete_mission_donation", { uuid }),
  restoreMissionDonation: (uuid: string) =>
    invoke<MissionDonation>("restore_mission_donation", { uuid }),
  listChurchSpaces: (includeDeleted = false) =>
    invoke<ChurchSpace[]>("list_church_spaces", { includeDeleted }),
  saveChurchSpace: (input: ChurchSpaceInput) =>
    invoke<ChurchSpace>("save_church_space", { input }),
  deleteChurchSpace: (uuid: string) => invoke<void>("delete_church_space", { uuid }),
  restoreChurchSpace: (uuid: string) =>
    invoke<ChurchSpace>("restore_church_space", { uuid }),
  updateMyAccount: (displayName: string, currentPassword?: string, newPassword?: string) =>
    invoke<User>("update_my_account", {
      displayName,
      currentPassword: currentPassword || null,
      newPassword: newPassword || null,
    }),

  // Songs
  searchSongs: (filter: SongFilter) => invoke<SongSummary[]>("search_songs", { filter }),
  getSong: (songUuid: string) => invoke<Song>("get_song", { songUuid }),
  saveSong: (input: SongInput) => invoke<Song>("save_song", { input }),
  deleteSong: (songUuid: string) => invoke<void>("delete_song", { songUuid }),
  restoreSong: (songUuid: string) => invoke<void>("restore_song", { songUuid }),
  listSongVersions: (songUuid: string) =>
    invoke<
      {
        uuid: string;
        songUuid: string;
        version: number;
        title: string;
        code?: string | null;
        summary?: string | null;
        userUuid?: string | null;
        userDisplayName: string;
        createdAt: string;
      }[]
    >("list_song_versions", { songUuid }),
  getSongVersionSnapshot: (songUuid: string, versionUuid: string) =>
    invoke<Song>("get_song_version_snapshot", { songUuid, versionUuid }),
  restoreSongVersion: (songUuid: string, versionUuid: string) =>
    invoke<Song>("restore_song_version", { songUuid, versionUuid }),
  hardDeleteSongForLicense: (songUuid: string, adminPassword: string, reason: string) =>
    invoke<void>("hard_delete_song_for_license", { songUuid, adminPassword, reason }),
  listAuditEvents: (entity?: string | null, userUuid?: string | null, limit = 100) =>
    invoke<
      {
        id: number;
        userUuid: string;
        userDisplayName: string;
        action: string;
        entity: string;
        entityId: string;
        label: string;
        detail?: string | null;
        createdAt: string;
      }[]
    >("list_audit_events", { entity: entity ?? null, userUuid: userUuid ?? null, limit }),
  toggleSongFavorite: (songUuid: string) => invoke<boolean>("toggle_song_favorite", { songUuid }),
  recordSongView: (songUuid: string) => invoke<void>("record_song_view", { songUuid }),
  saveSlideTimings: (songUuid: string, timings: [string, number][]) =>
    invoke<void>("save_slide_timings", { songUuid, timings }),
  parseRawLyrics: (rawText: string) => invoke<SongSlideInput[]>("parse_raw_lyrics", { rawText }),
  importMigrationPackage: (rawJson: string) => invoke<number>("import_migration_package", { rawJson }),

  // Local Media Library
  attachSongMedia: (
    songUuid: string,
    mediaType: "audio" | "video",
    sourcePath: string,
    displayName: string | null,
    syncToCloud: boolean
  ) =>
    invoke<SongLocalMedia>("attach_song_media", {
      songUuid,
      mediaType,
      sourcePath,
      displayName,
      syncToCloud,
    }),
  removeSongMedia: (songUuid: string, mediaType: "audio" | "video") =>
    invoke<void>("remove_song_media", { songUuid, mediaType }),
  getMediaLibraryUsage: () => invoke<[string, number]>("get_media_library_usage"),
  openMediaLibraryFolder: () => invoke<string>("open_media_library_folder"),
  resolveSongMediaPath: (relativePath: string) =>
    invoke<string>("resolve_song_media_path", { relativePath }),
  getDefaultAudioOutput: () => invoke<AudioOutputInfo>("get_default_audio_output"),
  setSongVideoUrl: (songUuid: string, videoUrl: string | null) =>
    invoke<Song>("set_song_video_url", { songUuid, videoUrl }),
  fetchYoutubeTitle: (videoId: string) =>
    invoke<string | null>("fetch_youtube_title", { videoId }),
  getOrCacheYoutubeThumbnail: (videoId: string, allowNetwork: boolean) =>
    invoke<string | null>("get_or_cache_youtube_thumbnail", { videoId, allowNetwork }),

  // Bible
  listBibles: (includeInactive = false) => invoke<BibleVersion[]>("list_bibles", { includeInactive }),
  listBibleBooks: (bibleCode: string) => invoke<BibleBook[]>("list_bible_books", { bibleCode }),
  getBibleChapter: (bibleCode: string, bookIndex: number, chapter: number) =>
    invoke<BibleVerse[]>("get_bible_chapter", { bibleCode, bookIndex, chapter }),
  searchBible: (bibleCode: string, query: string, limit = 50) =>
    invoke<BibleVerse[]>("search_bible", { bibleCode, query, limit }),
  importBibleJson: (
    filePath: string,
    name: string | undefined,
    code: string | undefined,
    isPublicDomain: boolean,
    certificationAccepted: boolean,
    languageName?: string,
    color?: string | null,
    isDefault = false
  ) =>
    invoke<string>("import_bible_json", {
      filePath,
      name: name || null,
      code: code || null,
      languageName: languageName || null,
      isPublicDomain,
      certificationAccepted,
      color: color || null,
      isDefault,
    }),
  updateBible: (
    originalCode: string,
    code: string,
    name: string,
    languageName?: string,
    attribution?: string,
    copyrightNotice?: string,
    activeFlag = true,
    color?: string | null,
    isDefault = false
  ) =>
    invoke<BibleVersion>("update_bible", {
      originalCode,
      code,
      name,
      languageName: languageName || null,
      attribution: attribution || null,
      copyrightNotice: copyrightNotice || null,
      color: color || null,
      isDefault,
      activeFlag,
    }),
  setBibleActive: (bibleCode: string, activeFlag: boolean) =>
    invoke<void>("set_bible_active", { bibleCode, activeFlag }),
  deleteBible: (bibleCode: string, adminPassword?: string | null) =>
    invoke<void>("delete_bible", { bibleCode, adminPassword: adminPassword ?? null }),
  listBibleFavorites: () => invoke<BibleFavorite[]>("list_bible_favorites"),
  addBibleFavorite: (
    bibleCode: string,
    bookIndex: number,
    bookName: string,
    chapter: number,
    verse: number,
    excerpt: string
  ) =>
    invoke<BibleFavorite>("add_bible_favorite", {
      bibleCode,
      bookIndex,
      bookName,
      chapter,
      verse,
      excerpt,
    }),
  removeBibleFavorite: (favoriteUuid: string) =>
    invoke<void>("remove_bible_favorite", { favoriteUuid }),

  // Setlists
  listSetlists: (includeDeleted = false) =>
    invoke<Setlist[]>("list_setlists", { includeDeleted }),
  saveSetlist: (input: {
    uuid?: string;
    name: string;
    serviceDate?: string | null;
    items: SetlistItemInput[];
  }) => invoke<Setlist>("save_setlist", { input }),
  duplicateSetlist: (setlistUuid: string, newName?: string | null, newDate?: string | null) =>
    invoke<Setlist>("duplicate_setlist", {
      setlistUuid,
      newName: newName || null,
      newDate: newDate || null,
    }),
  deleteSetlist: (setlistUuid: string) => invoke<void>("delete_setlist", { setlistUuid }),
  restoreSetlist: (setlistUuid: string) => invoke<Setlist>("restore_setlist", { setlistUuid }),
  exportSetlistWhatsapp: (setlistUuid: string) =>
    invoke<string>("export_setlist_whatsapp", { setlistUuid }),
  exportSetlistPdf: (setlistUuid: string, outputPath: string) =>
    invoke<void>("export_setlist_pdf", { setlistUuid, outputPath }),
  exportSongsPdf: (songUuids: string[], outputPath: string) =>
    invoke<void>("export_songs_pdf", { songUuids, outputPath }),
  printCurrentWindow: () => invoke<void>("print_current_window"),

  // Catalogs & Preferences
  listSongTypes: (includeInactive = false, deletedOnly = false) =>
    invoke<SongType[]>("list_song_types", { includeInactive, deletedOnly }),
  saveSongType: (uuid: string | null, name: string, color?: string | null, active = true) =>
    invoke<SongType>("save_song_type", { uuid, name, color: color ?? null, active }),
  deleteSongType: (uuid: string) => invoke<void>("delete_song_type", { uuid }),
  restoreSongType: (uuid: string) => invoke<void>("restore_song_type", { uuid }),
  listMusicGenres: (includeInactive = false, deletedOnly = false) =>
    invoke<MusicGenre[]>("list_music_genres", { includeInactive, deletedOnly }),
  saveMusicGenre: (uuid: string | null, name: string, active = true) =>
    invoke<MusicGenre>("save_music_genre", { uuid, name, active }),
  deleteMusicGenre: (uuid: string) => invoke<void>("delete_music_genre", { uuid }),
  restoreMusicGenre: (uuid: string) => invoke<void>("restore_music_genre", { uuid }),
  listLanguages: (includeInactive = false, deletedOnly = false) =>
    invoke<Language[]>("list_languages", { includeInactive, deletedOnly }),
  saveLanguage: (uuid: string | null, name: string, active = true) =>
    invoke<Language>("save_language", { uuid, name, active }),
  deleteLanguage: (uuid: string) => invoke<void>("delete_language", { uuid }),
  restoreLanguage: (uuid: string) => invoke<void>("restore_language", { uuid }),
  listTones: () => invoke<Tone[]>("list_tones"),
  listAuthors: (includeInactive = false, deletedOnly = false) =>
    invoke<Author[]>("list_authors", { includeInactive, deletedOnly }),
  saveAuthor: (uuid: string | null, name: string, active = true) =>
    invoke<Author>("save_author", { uuid, name, active }),
  deleteAuthor: (uuid: string) => invoke<void>("delete_author", { uuid }),
  restoreAuthor: (uuid: string) => invoke<void>("restore_author", { uuid }),
  listTags: (includeInactive = false, deletedOnly = false) =>
    invoke<Tag[]>("list_tags", { includeInactive, deletedOnly }),
  saveTag: (uuid: string | null, name: string, color: string, active = true) =>
    invoke<Tag>("save_tag", { uuid, name, color, active }),
  deleteTag: (uuid: string) => invoke<void>("delete_tag", { uuid }),
  restoreTag: (uuid: string) => invoke<void>("restore_tag", { uuid }),
  listSongSources: (includeInactive = false, deletedOnly = false) =>
    invoke<SongSource[]>("list_song_sources", { includeInactive, deletedOnly }),
  saveSongSource: (input: SongSourceInput) =>
    invoke<SongSource>("save_song_source", { input }),
  deleteSongSource: (sourceUuid: string) =>
    invoke<void>("delete_song_source", { sourceUuid }),
  restoreSongSource: (sourceUuid: string) =>
    invoke<void>("restore_song_source", { sourceUuid }),
  getPreferences: () => invoke<ProjectorPreferences>("get_preferences"),
  savePreferences: (prefs: ProjectorPreferences, asChurchDefault = false) =>
    invoke<ProjectorPreferences>("save_preferences", { prefs, asChurchDefault }),
  resetPreferencesToChurchDefault: () =>
    invoke<ProjectorPreferences>("reset_preferences_to_church_default"),
  listAlerts: (includeDeleted = false) => invoke<Alert[]>("list_alerts", { includeDeleted }),
  saveAlert: (input: AlertInput) => invoke<Alert>("save_alert", { input }),
  deleteAlert: (alertUuid: string) => invoke<void>("delete_alert", { alertUuid }),
  restoreAlert: (alertUuid: string) => invoke<Alert>("restore_alert", { alertUuid }),
  listProjectorStyles: () => invoke<ProjectorStylePreset[]>("list_projector_styles"),
  saveProjectorStyle: (input: ProjectorStyleInput) =>
    invoke<ProjectorStylePreset>("save_projector_style", { input }),
  deleteProjectorStyle: (styleUuid: string) =>
    invoke<void>("delete_projector_style", { styleUuid }),
  listBackgroundAssets: () => invoke<BackgroundAsset[]>("list_background_assets"),
  createBackgroundAsset: (name: string, kind: "image" | "video", sourcePath: string) =>
    invoke<BackgroundAsset>("create_background_asset", { name, kind, sourcePath }),
  deleteBackgroundAsset: (assetUuid: string) =>
    invoke<void>("delete_background_asset", { assetUuid }),
  listKeyboardShortcuts: () => invoke<KeyboardShortcut[]>("list_keyboard_shortcuts"),
  saveKeyboardShortcuts: (shortcuts: KeyboardShortcut[]) =>
    invoke<void>("save_keyboard_shortcuts", { shortcuts }),
  listSystemParameters: () => invoke<SystemParameter[]>("list_system_parameters"),
  saveSystemParameters: (updates: { key: string; value: string }[]) =>
    invoke<SystemParameter[]>("save_system_parameters", { updates }),
  resetSystemParameters: () => invoke<SystemParameter[]>("reset_system_parameters"),
  getDashboardStats: () => invoke<DashboardStats>("get_dashboard_stats"),
  generateCcliReport: (
    startDate?: string | null,
    endDate?: string | null,
    excludePublicDomain = true
  ) =>
    invoke<CcliReport>("generate_ccli_report", {
      startDate: startDate || null,
      endDate: endDate || null,
      excludePublicDomain,
    }),
  recordUserActivity: (kind: "song" | "verse" | "alert", referenceId: string, label: string) =>
    invoke<void>("record_user_activity", { kind, referenceId, label }).catch(() => {}),
  getServiceEmittedActivity: (
    eventDate: string,
    startTime?: string | null,
    endTime?: string | null
  ) =>
    invoke<import("@/types/models").ServiceEmittedActivity>("get_service_emitted_activity", {
      eventDate,
      startTime: startTime || null,
      endTime: endTime || null,
    }),
  getUserDailyActivity: (userUuid?: string | null, days = 14) =>
    invoke<{
      userUuid: string;
      userDisplayName: string;
      totalSongsOpened: number;
      totalVersesOpened: number;
      days: { date: string; songsOpened: number; versesOpened: number }[];
    }>("get_user_daily_activity", { userUuid: userUuid || null, days }),
  getUserDailyActivityDetail: (date: string, userUuid?: string | null) =>
    invoke<{
      date: string;
      userUuid: string;
      songs: {
        referenceId: string;
        label: string;
        count: number;
        lastOpenedAt: string;
        extra?: string | null;
      }[];
      chapters: {
        referenceId: string;
        label: string;
        count: number;
        lastOpenedAt: string;
        extra?: string | null;
      }[];
    }>("get_user_daily_activity_detail", { date, userUuid: userUuid || null }),

  // Backups, Integrity & Logs
  exportBackup: (outputPath: string, includeMedia: boolean) =>
    invoke<number>("export_backup", { outputPath, includeMedia }),
  importBackup: (inputPath: string) => invoke<void>("import_backup", { inputPath }),
  exportContentPackage: (outputPath: string, options?: ContentPackageExportOptions) =>
    invoke<ContentPackageExportResult>("export_content_package", { outputPath, options }),
  importContentPackage: (inputPath: string) =>
    invoke<ContentPackageImportResult>("import_content_package", { inputPath }),
  checkAndRunAutoBackup: () => invoke<AutoBackupStatus>("check_and_run_auto_backup"),
  getAutoBackupStatus: () => invoke<AutoBackupStatus>("get_auto_backup_status"),
  runAutoBackupNow: () => invoke<AutoBackupStatus>("run_auto_backup_now"),
  openAutoBackupsFolder: () => invoke<void>("open_auto_backups_folder"),
  getFactoryDefaultsManifest: () =>
    invoke<FactoryDefaultsManifest>("get_factory_defaults_manifest"),
  factoryResetSystem: (adminPassword: string, recoveryCode: string) =>
    invoke<FactoryResetResult>("factory_reset_system", { adminPassword, recoveryCode }),
  checkDatabaseIntegrity: () => invoke<string>("check_database_integrity"),
  optimizeDatabase: () =>
    invoke<{
      sizeBeforeBytes: number;
      sizeAfterBytes: number;
      freedBytes: number;
      ftsRebuilt: boolean;
    }>("optimize_database"),
  scanOrphanMedia: () =>
    invoke<{
      orphanCount: number;
      totalBytes: number;
      sampleFiles: string[];
    }>("scan_orphan_media"),
  cleanOrphanMedia: () =>
    invoke<{
      removedCount: number;
      freedBytes: number;
    }>("clean_orphan_media"),
  writeAppLog: (level: "INFO" | "WARN" | "ERROR" | "AUDIT", module: string, message: string) =>
    invoke<void>("write_app_log", { level, module, message }).catch(() => {}),
  getLogsInfo: (maxLines = 120) =>
    invoke<{
      logsDir: string;
      currentLogFile: string;
      totalFiles: number;
      recentLines: string[];
    }>("get_logs_info", { maxLines }),
  setLogsDirectory: (directory: string | null) =>
    invoke<{
      logsDir: string;
      currentLogFile: string;
      totalFiles: number;
      recentLines: string[];
    }>("set_logs_directory", { directory }),
  openLogsFolder: () => invoke<void>("open_logs_folder"),
  clearOldLogs: () => invoke<number>("clear_old_logs"),

  // Offline LAN Remote Control Server
  startRemoteServer: (port?: number, pin?: string | null) =>
    invoke<{
      running: boolean;
      port: number;
      url: string | null;
      stageUrl: string | null;
      pinEnabled: boolean;
    }>("start_remote_server", {
      port: port ?? null,
      pin: pin?.trim() ? pin.trim() : null,
    }),
  stopRemoteServer: () =>
    invoke<{
      running: boolean;
      port: number;
      url: string | null;
      stageUrl: string | null;
      pinEnabled: boolean;
    }>("stop_remote_server"),
  getRemoteServerStatus: () =>
    invoke<{
      running: boolean;
      port: number;
      url: string | null;
      stageUrl: string | null;
      pinEnabled: boolean;
    }>("get_remote_server_status"),
  listenRemoteControlAction: (handler: (action: string) => void): Promise<UnlistenFn> =>
    listen<string>("remote:control-action", (event) => handler(event.payload)),

  // Multi-Window & Events
  listMonitors: () => invoke<MonitorDescriptor[]>("list_monitors"),
  openProjectorWindow: (preferredMonitor?: string | null, fullscreen = true) =>
    invoke<void>("open_projector_window", { preferredMonitor: preferredMonitor || null, fullscreen }),
  closeProjectorWindow: () => invoke<void>("close_projector_window"),
  openStageWindow: (preferredMonitor?: string | null, fullscreen = false) =>
    invoke<void>("open_stage_window", { preferredMonitor: preferredMonitor || null, fullscreen }),
  closeStageWindow: () => invoke<void>("close_stage_window"),
  getDisplayWindowsStatus: () => invoke<[boolean, boolean]>("get_display_windows_status"),
  exitCurrentWindowFullscreen: () => invoke<void>("exit_current_window_fullscreen"),
  broadcastProjectionState: (payload: LiveProjectionPayload) =>
    invoke<void>("broadcast_projection_state", { payload }).catch(() => {
      // Fallback when running in pure web preview
      return emit("projection:state-updated", payload).catch(() => {});
    }),
  broadcastScrollSync: (scrollRatio: number) =>
    invoke<void>("broadcast_scroll_sync", { scrollRatio }).catch(() => {}),
  listenProjectionState: (handler: (payload: LiveProjectionPayload) => void): Promise<UnlistenFn> =>
    listen<LiveProjectionPayload>("projection:state-updated", (event) => handler(event.payload)),
  listenScrollSync: (handler: (ratio: number) => void): Promise<UnlistenFn> =>
    listen<number>("projection:scroll-sync", (event) => handler(event.payload)),
  requestProjectionSync: () => emit("projection:request-sync", {}).catch(() => {}),
  listenProjectionSyncRequest: (handler: () => void): Promise<UnlistenFn> =>
    listen("projection:request-sync", () => handler()),
  listenDisplayWindowsChanged: (handler: (status: [boolean, boolean]) => void): Promise<UnlistenFn> =>
    listen<[boolean, boolean]>("display:windows-changed", (event) => handler(event.payload)),

  // Cloud Sync (Feature Flag)
  getSyncStatus: () => invoke<SyncStatusSummary>("get_sync_status"),

  // Web Lyrics API Sources (Admin only)
  listLyricsApiSources: () => invoke<LyricsApiSource[]>("list_lyrics_api_sources"),
  saveLyricsApiSource: (input: SaveLyricsApiSourceInput) =>
    invoke<LyricsApiSource>("save_lyrics_api_source", { input }),
  toggleLyricsApiSource: (sourceUuid: string, active: boolean) =>
    invoke<LyricsApiSource>("toggle_lyrics_api_source", { sourceUuid, active }),
  deleteLyricsApiSource: (sourceUuid: string) =>
    invoke<void>("delete_lyrics_api_source", { sourceUuid }),
  testLyricsApiSource: (sourceUuid: string) =>
    invoke<LyricsApiTestResult>("test_lyrics_api_source", { sourceUuid }),
  searchWebLyrics: (input: WebLyricsSearchQuery) =>
    invoke<WebLyricsResult[]>("search_web_lyrics", { input }),

  exitApp: () => invoke<void>("exit_app"),
};
