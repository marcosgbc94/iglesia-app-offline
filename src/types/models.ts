import type { TranslationTree } from "@/i18n";

export type UserRole = "Administrator" | "Editor" | "Viewer";

export interface ChurchConfig {
  uuid: string;
  name: string;
  address?: string | null;
  pastor?: string | null;
  ccliNumber?: string | null;
  updatedAt: string;
}

export interface User {
  uuid: string;
  username: string;
  displayName: string;
  firstName?: string | null;
  lastName?: string | null;
  motherLastName?: string | null;
  role: UserRole;
  isChurchAccount: boolean;
  hasPassword: boolean;
  active: boolean;
  updatedAt: string;
}

export interface SetupStatus {
  initialized: boolean;
  church: ChurchConfig | null;
  users: User[];
  cloudSyncEnabled: boolean;
  defaultUiTheme?: "light" | "dark" | "system";
}

export interface SetupInitialResult {
  church: ChurchConfig;
  churchAccount: User;
  adminUser: User;
  recoveryCode: string;
}

export interface SongType {
  uuid: string;
  name: string;
  color: string;
  active: boolean;
  songCount: number;
  deletedAt?: string | null;
  deletedByName?: string | null;
  updatedAt: string;
}

export interface Language {
  uuid: string;
  name: string;
  active: boolean;
  songCount: number;
  deletedAt?: string | null;
  deletedByName?: string | null;
  updatedAt: string;
}

export interface Tone {
  id: number;
  name: string;
  sortOrder: number;
  active: boolean;
}

export interface Author {
  uuid: string;
  name: string;
  active: boolean;
  songCount: number;
  deletedAt?: string | null;
  deletedByName?: string | null;
  updatedAt: string;
}

export interface Tag {
  uuid: string;
  name: string;
  color: string;
  active: boolean;
  songCount: number;
  deletedAt?: string | null;
  deletedByName?: string | null;
  updatedAt: string;
}

export interface MusicGenre {
  uuid: string;
  name: string;
  active: boolean;
  songCount: number;
  deletedAt?: string | null;
  deletedByName?: string | null;
  updatedAt: string;
}

export interface RelatedSongVersion {
  uuid: string;
  title: string;
  versionLabel?: string | null;
  toneName?: string | null;
  year?: number | null;
  album?: string | null;
}

export interface SongSlide {
  uuid: string;
  songUuid: string;
  sortOrder: number;
  section: string;
  text: string;
  chordText?: string | null;
  hasChords: boolean;
  durationSeconds?: number | null;
  mixTitle?: string | null;
  tone?: string | null;
}

export interface SongLocalMedia {
  id: number;
  songUuid: string;
  mediaType: "audio" | "video";
  displayName?: string | null;
  relativePath: string;
  originalFilename: string;
  sizeBytes: number;
  syncToCloud: boolean;
  updatedAt: string;
}

export interface SongSourceField {
  uuid: string;
  sourceUuid: string;
  name: string;
  abbreviation?: string | null;
  dataType: "text" | "number" | "url";
  sortOrder: number;
  searchable: boolean;
  showInList: boolean;
}

export interface SongSourceFieldInput {
  uuid?: string | null;
  name: string;
  abbreviation?: string | null;
  dataType: "text" | "number" | "url";
  sortOrder: number;
  searchable: boolean;
  showInList: boolean;
}

export interface SongSource {
  uuid: string;
  name: string;
  kind: "fisica" | "virtual";
  baseUrl?: string | null;
  active: boolean;
  deleted: boolean;
  songCount: number;
  updatedAt: string;
  fields: SongSourceField[];
}

export interface SongSourceInput {
  uuid?: string | null;
  name: string;
  kind: "fisica" | "virtual";
  baseUrl?: string | null;
  active: boolean;
  fields: SongSourceFieldInput[];
}

export interface SongSourceLink {
  uuid: string;
  sourceUuid: string;
  sourceName: string;
  sourceKind: "fisica" | "virtual";
  sourceBaseUrl?: string | null;
  isPrimary: boolean;
  values: Record<string, string>;
  displaySubtitle: string;
  fields: SongSourceField[];
}

export interface SongSourceLinkInput {
  sourceUuid: string;
  isPrimary: boolean;
  values: Record<string, string>;
}

export interface Song {
  uuid: string;
  code?: string | null;
  title: string;
  altTitle?: string | null;
  songTypeUuid?: string | null;
  songTypeName?: string | null;
  songTypeColor?: string | null;
  musicGenreUuid?: string | null;
  musicGenreName?: string | null;
  languageUuid?: string | null;
  languageName?: string | null;
  toneId?: number | null;
  toneName?: string | null;
  year?: number | null;
  album?: string | null;
  versionLabel?: string | null;
  versionGroupUuid?: string | null;
  relatedVersions?: RelatedSongVersion[];
  number?: string | null;
  page?: string | null;
  notes?: string | null;
  isMix: boolean;
  isNote: boolean;
  isDraft: boolean;
  visible: boolean;
  editable: boolean;
  deletable: boolean;
  active: boolean;
  publicDomain: boolean;
  copyright?: string | null;
  ccliSong?: string | null;
  videoUrl?: string | null;
  createdBy?: string | null;
  createdByName?: string | null;
  createdAt: string;
  modifiedBy?: string | null;
  modifiedByName?: string | null;
  modifiedAt: string;
  deletedByName?: string | null;
  deletedAt?: string | null;
  views: number;
  version: number;
  updatedAt: string;
  syncStatus: string;
  isFavorite: boolean;
  authors: Author[];
  tags: Tag[];
  slides: SongSlide[];
  localMedia: SongLocalMedia[];
  sourceSubtitle?: string | null;
  coverSourceSubtitle?: string | null;
  sources?: SongSourceLink[];
}

export interface SongSummary {
  uuid: string;
  code?: string | null;
  title: string;
  altTitle?: string | null;
  songTypeUuid?: string | null;
  songTypeName?: string | null;
  songTypeColor?: string | null;
  musicGenreUuid?: string | null;
  musicGenreName?: string | null;
  languageUuid?: string | null;
  toneId?: number | null;
  toneName?: string | null;
  year?: number | null;
  album?: string | null;
  versionLabel?: string | null;
  versionGroupUuid?: string | null;
  versionCount?: number;
  number?: string | null;
  page?: string | null;
  isMix: boolean;
  isNote: boolean;
  isDraft: boolean;
  visible: boolean;
  active: boolean;
  views: number;
  isFavorite: boolean;
  hasAudio?: boolean;
  hasVideo?: boolean;
  hasYoutube?: boolean;
  authorsLabel: string;
  sourceSubtitle?: string | null;
  tags: Tag[];
  deletedAt?: string | null;
  deletedByName?: string | null;
  updatedAt: string;
}

export type SongSearchField =
  | "general"
  | "title"
  | "content"
  | "type"
  | "author"
  | "reference"
  | "tag";

export interface SongFilter {
  query?: string;
  searchField?: SongSearchField;
  songTypeUuid?: string;
  musicGenreUuid?: string;
  languageUuid?: string;
  toneId?: number;
  tagUuid?: string;
  favoritesOnly?: boolean;
  includeDrafts?: boolean;
  includeDeleted?: boolean;
}

export interface SongSlideInput {
  uuid?: string;
  sortOrder: number;
  section: string;
  text: string;
  chordText?: string | null;
  durationSeconds?: number | null;
  mixTitle?: string | null;
  tone?: string | null;
}

export interface SongInput {
  uuid?: string;
  code?: string | null;
  title: string;
  altTitle?: string | null;
  songTypeUuid?: string | null;
  musicGenreUuid?: string | null;
  languageUuid?: string | null;
  toneId?: number | null;
  year?: number | null;
  album?: string | null;
  versionLabel?: string | null;
  versionGroupUuid?: string | null;
  linkedVersionSongUuid?: string | null;
  number?: string | null;
  page?: string | null;
  notes?: string | null;
  isMix: boolean;
  isNote: boolean;
  isDraft: boolean;
  visible: boolean;
  editable: boolean;
  deletable: boolean;
  publicDomain: boolean;
  copyright?: string | null;
  ccliSong?: string | null;
  videoUrl?: string | null;
  authorNames: string[];
  tagUuids: string[];
  slides: SongSlideInput[];
  sources?: SongSourceLinkInput[];
}

export interface BibleVersion {
  code: string;
  name: string;
  languageName: string;
  localJsonPath?: string | null;
  format: "legacy_books" | "only_bible_flat";
  hasTitles: boolean;
  isPublicDomain: boolean;
  licenseType: "dominio_publico" | "licenciada";
  certificationAccepted: boolean;
  certifiedAt?: string | null;
  certifiedByName?: string | null;
  attribution?: string | null;
  copyrightNotice?: string | null;
  color?: string | null;
  isDefault?: boolean;
  active: boolean;
  updatedAt: string;
}

export interface BibleBook {
  id: number;
  bibleCode: string;
  bookIndex: number;
  name: string;
  testament: "AT" | "NT";
  totalChapters: number;
}

export interface BibleVerse {
  id: number;
  bibleCode: string;
  bookIndex: number;
  bookName: string;
  chapter: number;
  verse: number;
  sectionTitle?: string | null;
  text: string;
}

export interface BibleFavorite {
  uuid: string;
  userUuid: string;
  bibleCode: string;
  bookIndex: number;
  bookName: string;
  chapterIndex: number;
  chapter: number;
  verseIndex: number;
  verse: number;
  excerpt: string;
  createdAt: string;
}

export type SetlistItemType = "song" | "bible" | "alert";

export interface SetlistItem {
  uuid: string;
  setlistUuid: string;
  sortOrder: number;
  itemType: SetlistItemType;
  songUuid?: string | null;
  songTitle: string;
  sourceSubtitle?: string | null;
  toneName?: string | null;
  transposeSemitones: number;
  bibleCode?: string | null;
  bibleBookIndex?: number | null;
  bibleBookName?: string | null;
  bibleChapter?: number | null;
  bibleVerseStart?: number | null;
  bibleVerseEnd?: number | null;
  alertUuid?: string | null;
  alertBody?: string | null;
  notes?: string | null;
}

export interface SetlistItemInput {
  itemType: SetlistItemType;
  songUuid?: string | null;
  transposeSemitones?: number;
  bibleCode?: string | null;
  bibleBookIndex?: number | null;
  bibleBookName?: string | null;
  bibleChapter?: number | null;
  bibleVerseStart?: number | null;
  bibleVerseEnd?: number | null;
  alertUuid?: string | null;
  titleSnapshot?: string | null;
  bodySnapshot?: string | null;
  notes?: string | null;
}

export interface Setlist {
  uuid: string;
  name: string;
  serviceDate?: string | null;
  publicToken?: string | null;
  createdBy?: string | null;
  updatedAt: string;
  syncStatus: string;
  items: SetlistItem[];
}

export type LiveBarStyleId =
  | "blue_glass"
  | "dark_glass"
  | "violet_glass"
  | "emerald_glass"
  | "amber_glass"
  | "accent_glass"
  | "aurora_gradient"
  | "sunset_gradient"
  | "ocean_gradient"
  | "royal_gradient"
  | "dawn_gradient"
  | "crimson_night_gradient";

export interface ProjectorPreferences {
  userUuid: string;
  isChurchDefault: boolean;
  uiTheme: "light" | "dark" | "system";
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  fontFamily: string;
  songBaseFontSize: number;
  bibleBaseFontSize: number;
  bold: boolean;
  shadowEnabled: boolean;
  shadowColor: string;
  strokeEnabled: boolean;
  strokeColor: string;
  strokeWidth: number;
  autoplaySeconds: number;
  loopEnabled: boolean;
  showSlideCounter: boolean;
  showCredits: boolean;
  hymnalOverflowMode: "auto_fit" | "auto_paginate" | "scroll_sync";
  bibleOverflowMode: "auto_paginate" | "scroll_sync";
  hymnalWordWrap: boolean;
  backgroundType: "solid" | "gradient" | "image" | "video";
  backgroundPath?: string | null;
  backgroundOverlayColor: string;
  backgroundOverlayOpacity: number;
  backgroundBlur: number;
  screensaverType: "solid" | "image" | "video";
  screensaverPath?: string | null;
  localMediaDir?: string | null;
  projectorMonitor?: string | null;
  stageMonitor?: string | null;
  autoLockMinutes: number;
  liveBarStyle: LiveBarStyleId;
  internalStyleJson?: string | null;
  stageStyleJson?: string | null;
  updatedAt: string;
}

export interface KeyboardShortcut {
  action: string;
  shortcut: string;
}

export interface ProjectorStylePreset {
  uuid: string;
  userUuid: string;
  name: string;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  fontFamily: string;
  songBaseFontSize: number;
  bibleBaseFontSize: number;
  bold: boolean;
  shadowEnabled: boolean;
  shadowColor: string;
  strokeEnabled: boolean;
  strokeColor: string;
  strokeWidth: number;
  backgroundType: "solid" | "gradient" | "image" | "video";
  backgroundPath?: string | null;
  backgroundOverlayOpacity: number;
  backgroundBlur: number;
  updatedAt: string;
}

export interface ProjectorStyleInput {
  uuid?: string | null;
  name: string;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  fontFamily: string;
  songBaseFontSize: number;
  bibleBaseFontSize: number;
  bold: boolean;
  shadowEnabled: boolean;
  shadowColor: string;
  strokeEnabled: boolean;
  strokeColor: string;
  strokeWidth: number;
  backgroundType: "solid" | "gradient" | "image" | "video";
  backgroundPath?: string | null;
  backgroundOverlayOpacity: number;
  backgroundBlur: number;
}

export interface BackgroundAsset {
  uuid: string;
  userUuid: string;
  name: string;
  kind: "image" | "video";
  filePath: string;
  relativePath: string;
  isSystem: boolean;
  updatedAt: string;
}

export interface DashboardStats {
  totalSongs: number;
  totalSongTypes: number;
  totalAuthors: number;
  totalTags: number;
  totalViews: number;
  totalSlides: number;
  songsWithChords: number;
  songsWithMedia: number;
  mixSongs: number;
  noteSongs: number;
  totalBibles: number;
  publicDomainBibles: number;
  licensedBibles: number;
  totalBibleFavorites: number;
  totalSongFavorites: number;
  totalAlerts: number;
  totalCustomStyles: number;
  totalLanguages: number;
  totalGenres: number;
  distributionByType: { label: string; count: number }[];
  distributionByLanguage: { label: string; count: number }[];
  distributionByGenre: { label: string; count: number }[];
  topSongs: { uuid: string; title: string; views: number }[];
  topTones: { label: string; count: number }[];
  recentSongs: { uuid: string; title: string; createdAt: string }[];
  draftSongs?: number | null;
  hiddenSongs?: number | null;
  deletedSongs?: number | null;
  totalSetlists?: number | null;
  totalLocalMediaBytes?: number | null;
  totalUsers?: number | null;
}

export interface MonitorDescriptor {
  name: string;
  width: number;
  height: number;
  x: number;
  y: number;
  scaleFactor: number;
  isPrimary: boolean;
}

export interface SystemParameter {
  key: string;
  category: string;
  name: string;
  description: string;
  valueType: "number" | "boolean" | "string" | "select";
  value: string;
  defaultValue: string;
  optionsJson?: string | null;
  updatedAt: string;
}

export interface SyncStatusSummary {
  enabled: boolean;
  state: string;
  pendingChanges: number;
  lastPulledAt?: string | null;
  lastError?: string | null;
}

export interface Alert {
  uuid: string;
  title: string;
  text: string;
  isDefault: boolean;
  createdBy?: string | null;
  updatedAt: string;
}

export interface AlertInput {
  uuid?: string | null;
  title: string;
  text: string;
}

export interface PresentationSlide {
  id: string;
  kind: "cover" | "lyric" | "end" | "bible" | "note" | "alert";
  section?: string;
  title?: string;
  subtitle?: string;
  bibleCode?: string | null;
  isSectionStart?: boolean;
  text: string;
  chordText?: string | null;
  tone?: string | null;
  durationSeconds?: number | null;
  subPageIndex?: number;
  subPageTotal?: number;
  footerCredits?: string | null;
  licenseRequired?: boolean;
}

export type ProjectionPanicMode = "normal" | "blackout" | "clear_text" | "screensaver";

export interface LiveMediaOverlay {
  songUuid: string;
  kind: "video" | "youtube" | "image";
  /** Resolved local asset URL (video/image) or original YouTube URL (youtube) */
  url: string;
  label: string;
  playing: boolean;
  muted: boolean;
  /** Volume from 0.0 to 1.0 */
  volume: number;
  currentTime: number;
  seekVersion: number;
  playOnAllVisors: boolean;
  externalProjectorOpen: boolean;
  fit?: "contain" | "cover";
  loop?: boolean;
  /** Zoom scale factor (1.0 = 100%, up to 3.0 = 300%) */
  zoom?: number;
  /** Pan offsets in percentage (-50..50) when zoomed in */
  panX?: number;
  panY?: number;
  /** Solid backdrop color behind contained or transparent PNG images (default #000000) */
  backgroundColor?: string;
}

export interface LiveLowerThird {
  text: string;
  active: boolean;
  /** Reference font size at 1280px canvas width (20–64, default 28). */
  fontSize?: number;
  /** Optional epoch ms when a timed/push lower-third automatically dismisses. */
  expiresAtEpochMs?: number | null;
  /** Total duration in ms for the push progress bar. */
  totalDurationMs?: number | null;
}

export interface LiveStageMessage {
  text: string;
  active: boolean;
  sentAtEpochMs?: number;
}

export type LiveReactionKind =
  | "fireworks"
  | "confetti"
  | "hearts"
  | "sparkles"
  | "amen"
  | "glory"
  | "hallelujah"
  | "christ_comes"
  | "birthday"
  | "applause";

export interface LiveReactionOverlay {
  id: number;
  kind: LiveReactionKind;
  durationMs: number;
}

export type CountdownFinishAction = "show_message" | "hide_to_screensaver" | "keep_zero";

export interface LiveCountdown {
  mode?: "countdown" | "clock";
  label: string;
  targetEpochMs: number;
  active: boolean;
  showSeconds?: boolean;
  use24Hour?: boolean;
  finishAction?: CountdownFinishAction;
  finishMessage?: string;
  totalDurationMs?: number;
  posX?: number;
  posY?: number;
  showBackground?: boolean;
  /** Opacity of the backdrop block behind the clock/countdown (0–1). Default 0.5. */
  backgroundOpacity?: number;
  textColor?: string;
  accentColor?: string;
}

export interface AudioOutputInfo {
  name: string;
  kind: "hdmi" | "bluetooth" | "headphones" | "usb" | "speaker" | string;
}

export interface BootProgress {
  stage: string;
  progress: number;
  ready: boolean;
  error?: string | null;
}

export interface AutoBackupStatus {
  enabled: boolean;
  interval: "diario" | "semanal" | "mensual" | string;
  retention: number;
  directory: string;
  lastBackupAt: string | null;
  backupCount: number;
  totalBytes: number;
  latestFile: string | null;
  ranNow?: boolean;
}

export interface ContentPackageExportOptions {
  includeAlerts: boolean;
  includeSetlists: boolean;
}

export interface ContentPackageExportResult {
  bytes: number;
  songs: number;
  authors: number;
  tags: number;
  songTypes: number;
  musicGenres: number;
  languages: number;
  sources: number;
  alerts: number;
  setlists: number;
}

export interface ContentPackageImportResult {
  songsImported: number;
  songsSkipped: number;
  authorsImported: number;
  tagsImported: number;
  songTypesImported: number;
  musicGenresImported: number;
  languagesImported: number;
  sourcesImported: number;
  alertsImported: number;
  alertsSkipped: number;
  setlistsImported: number;
  setlistsSkipped: number;
}

export interface LiveNextSetlistItem {
  title: string;
  tone?: string | null;
  itemType: "song" | "bible" | "alert";
}

export type ScreensaverLogoPosition =
  | "none"
  | "center"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

export type ChurchLogoVisibility = "screensaver" | "always";

export type SlideCounterPosition =
  | "auto"
  | "top-right"
  | "top-left"
  | "bottom-right"
  | "bottom-left";

export interface LiveScreensaverLogo {
  dataUrl: string;
  position: ScreensaverLogoPosition;
  visibility?: ChurchLogoVisibility;
  slideCounterPosition?: SlideCounterPosition;
  /** Size scale percentage on the external visor (40–200, default 100). */
  size?: number;
}

export type SlideTransitionStyle = "fade" | "slide-up" | "zoom" | "blur" | "none";

export interface LiveProjectionPayload {
  source: "song" | "bible" | "alert" | "none";
  panicMode: ProjectionPanicMode;
  currentSlide: PresentationSlide | null;
  nextSlide: PresentationSlide | null;
  slideIndex: number;
  totalSlides: number;
  transposeSemitones: number;
  songTitle?: string | null;
  songTone?: string | null;
  maxCharsPerLine?: number;
  maxLinesPerSlide?: number;
  autoplayActive?: boolean;
  autoplayRemainingSeconds?: number | null;
  mediaOverlay?: LiveMediaOverlay | null;
  lowerThird?: LiveLowerThird | null;
  stageMessage?: LiveStageMessage | null;
  countdown?: LiveCountdown | null;
  reaction?: LiveReactionOverlay | null;
  screensaverLogo?: LiveScreensaverLogo | null;
  nextSetlistItem?: LiveNextSetlistItem | null;
  slideTransition?: SlideTransitionStyle;
  locale?: string;
  customLocaleTree?: TranslationTree | null;
  preferences: ProjectorPreferences;
}

export type LyricsApiProviderType = "lrclib" | "lyrics_ovh" | "json_generico";

export interface LyricsApiSource {
  uuid: string;
  name: string;
  providerType: LyricsApiProviderType;
  baseUrl: string;
  searchPath: string;
  hasApiKey: boolean;
  apiKeyMasked?: string | null;
  authHeader?: string | null;
  authPrefix?: string | null;
  timeoutSeconds: number;
  supportsTimings: boolean;
  priority: number;
  active: boolean;
  isDefault: boolean;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SaveLyricsApiSourceInput {
  uuid?: string | null;
  name: string;
  providerType: LyricsApiProviderType;
  baseUrl: string;
  searchPath: string;
  apiKey?: string | null;
  clearApiKey?: boolean;
  authHeader?: string | null;
  authPrefix?: string | null;
  timeoutSeconds?: number;
  supportsTimings?: boolean;
  priority?: number;
  active?: boolean;
  notes?: string | null;
}

export interface WebLyricsSearchQuery {
  query: string;
  artist?: string | null;
  sourceUuid?: string | null;
}

export interface WebLyricsResult {
  sourceUuid: string;
  sourceName: string;
  providerType: string;
  externalId: string;
  title: string;
  artist: string;
  album?: string | null;
  durationSeconds?: number | null;
  plainLyrics: string;
  syncedLyrics?: string | null;
  hasSyncedTimings: boolean;
}

export interface LyricsApiTestResult {
  ok: boolean;
  statusCode?: number | null;
  latencyMs: number;
  sampleCount: number;
  message: string;
}

export interface CcliReportRow {
  songUuid: string;
  ccliSong?: string | null;
  title: string;
  altTitle?: string | null;
  authors: string;
  copyright?: string | null;
  publicDomain: boolean;
  album?: string | null;
  year?: number | null;
  usagesInPeriod: number;
  lastUsedDate?: string | null;
}

export interface CcliReport {
  churchName: string;
  churchCcliNumber?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  totalSongs: number;
  totalUsages: number;
  songsWithCcli: number;
  rows: CcliReportRow[];
  csvContent: string;
}

export interface FactoryDefaultItem {
  category: string;
  label: string;
  details: string;
}

export interface FactoryDefaultsManifest {
  items: FactoryDefaultItem[];
}

export interface FactoryResetResult {
  backupPath?: string | null;
  restoredItems: FactoryDefaultItem[];
}
