import React, { useEffect, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  Film,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Youtube,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { useT } from "@/i18n";
import { buildYoutubeThumbnailUrl, extractYoutubeVideoId, formatMediaTime } from "@/lib/mediaUrl";
import { useOnlineStatus } from "@/lib/useOnlineStatus";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { formatShortcutKeys, useShortcutsStore } from "@/stores/useShortcutsStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, notifyWarning, showErrorDialog } from "@/stores/useNotificationStore";
import { Button } from "@/components/ui/button";
import { ShortcutKbd } from "@/components/ui/kbd";
import { Popover } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Song } from "@/types/models";

const MAX_VIDEO_THUMB_CACHE = 40;
const videoThumbnailCache = new Map<string, string>();
const videoDurationCache = new Map<string, number>();

function setCachedVideoThumbnail(key: string, dataUrl: string): void {
  if (videoThumbnailCache.size >= MAX_VIDEO_THUMB_CACHE && !videoThumbnailCache.has(key)) {
    const oldest = videoThumbnailCache.keys().next().value;
    if (oldest !== undefined) videoThumbnailCache.delete(oldest);
  }
  videoThumbnailCache.set(key, dataUrl);
}

function getMediaCardToneClass(playing: boolean, active: boolean): string {
  if (playing) {
    return "border-emerald-500/75 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08] ring-1 ring-emerald-500/35 shadow-md";
  }
  if (active) {
    return "border-emerald-500/45 bg-emerald-500/[0.03] dark:bg-emerald-500/[0.05] shadow-sm";
  }
  return "border-transparent bg-card/65 dark:bg-white/[0.035] hover:bg-card/90 shadow-sm";
}

interface EmptyMediaSlotCardProps {
  icon: React.ReactNode;
  title: string;
  hint: string;
  onClick: () => void;
}

const EmptyMediaSlotCard: React.FC<EmptyMediaSlotCardProps> = ({
  icon,
  title,
  hint,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="group/empty rounded-2xl border border-dashed border-border/75 bg-card/35 dark:bg-white/[0.02] hover:bg-card/70 hover:border-primary/50 transition-all cursor-pointer flex flex-col items-center justify-center gap-2 min-h-[168px] p-4 text-center"
  >
    <span className="relative h-11 w-11 rounded-2xl bg-muted/80 group-hover/empty:bg-primary/15 text-muted-foreground group-hover/empty:text-primary transition-colors flex items-center justify-center">
      {icon}
      <span className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-sm">
        <Plus className="h-3 w-3" />
      </span>
    </span>
    <div className="space-y-0.5">
      <div className="text-xs font-semibold text-foreground/90 group-hover/empty:text-primary transition-colors">
        {title}
      </div>
      <div className="text-[10.5px] text-muted-foreground">{hint}</div>
    </div>
  </button>
);
const YT_TITLE_STORAGE_KEY = "himnario:yt-titles";
const youtubeTitleCache = new Map<string, string>();
const youtubeThumbSrcCache = new Map<string, string>();

function readCachedYoutubeTitle(videoId: string): string | null {
  const mem = youtubeTitleCache.get(videoId);
  if (mem) return mem;
  try {
    const raw = localStorage.getItem(YT_TITLE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, string>;
    const val = parsed[videoId];
    if (typeof val === "string" && val.trim()) {
      youtubeTitleCache.set(videoId, val.trim());
      return val.trim();
    }
  } catch {}
  return null;
}

function writeCachedYoutubeTitle(videoId: string, title: string): void {
  const clean = title.trim();
  if (!clean) return;
  youtubeTitleCache.set(videoId, clean);
  try {
    const raw = localStorage.getItem(YT_TITLE_STORAGE_KEY);
    const parsed: Record<string, string> = raw ? JSON.parse(raw) : {};
    parsed[videoId] = clean;
    const keys = Object.keys(parsed);
    if (keys.length > 200) {
      delete parsed[keys[0]];
    }
    localStorage.setItem(YT_TITLE_STORAGE_KEY, JSON.stringify(parsed));
  } catch {}
}

interface SongMediaBarProps {
  song: Song;
  canEdit: boolean;
  onSongUpdated: (updated: Song) => void;
  onRequestAttachLocalMedia?: (preferredType?: "audio" | "video") => void;
  onRequestLinkYoutube?: () => void;
  onMediaStartLive?: () => void;
}

export const SongMediaBar: React.FC<SongMediaBarProps> = ({
  song,
  canEdit,
  onSongUpdated,
  onRequestAttachLocalMedia,
  onRequestLinkYoutube,
  onMediaStartLive,
}) => {
  const onMediaStartLiveRef = useRef(onMediaStartLive);
  onMediaStartLiveRef.current = onMediaStartLive;
  const { t } = useT();
  const projectorOpen = useProjectionStore((s) => s.projectorOpen);
  const playMediaOnAllVisors = useProjectionStore((s) => s.playMediaOnAllVisors);
  const mediaOverlay = useProjectionStore((s) => s.mediaOverlay);
  const setAudioOutputInfo = useProjectionStore((s) => s.setAudioOutputInfo);
  const setMediaOverlay = useProjectionStore((s) => s.setMediaOverlay);
  const updateMediaOverlay = useProjectionStore((s) => s.updateMediaOverlay);
  const clearMediaOverlay = useProjectionStore((s) => s.clearMediaOverlay);
  const shortcuts = useShortcutsStore((s) => s.shortcuts);
  const isOnline = useOnlineStatus();

  const audioMedia = song.localMedia.find((m) => m.mediaType === "audio") ?? null;
  const videoMedia = song.localMedia.find((m) => m.mediaType === "video") ?? null;
  const audioDisplayName = audioMedia?.displayName?.trim() || audioMedia?.originalFilename || "";
  const videoDisplayName = videoMedia?.displayName?.trim() || videoMedia?.originalFilename || "";
  const youtubeUrl = song.videoUrl?.trim() || null;
  const youtubeVideoId = youtubeUrl ? extractYoutubeVideoId(youtubeUrl) : null;
  const youtubeThumbUrl = youtubeUrl ? buildYoutubeThumbnailUrl(youtubeUrl) : null;

  const refreshAudioOutput = () => {
    void api
      .getDefaultAudioOutput()
      .then((info) => setAudioOutputInfo(info))
      .catch(() => {});
  };

  // Local audio player state (plays ONLY once in Operator window while slides remain active)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioSrc, setAudioSrc] = useState<string | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioVolume, setAudioVolume] = useState(1);
  const [audioCurrent, setAudioCurrent] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioLoop, setAudioLoop] = useState(false);

  // Local video / YouTube volume & loop state
  const [videoVolume, setVideoVolume] = useState(1);
  const [videoLoop, setVideoLoop] = useState(false);
  const [youtubeVolume, setYoutubeVolume] = useState(1);
  const [openVolumeMenu, setOpenVolumeMenu] = useState<"audio" | "video" | "youtube" | null>(null);

  // Local video resolved asset URL, cover thumbnail & progress state
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [videoThumb, setVideoThumb] = useState<string | null>(null);
  const [videoCurrent, setVideoCurrent] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [videoPreviewFailed, setVideoPreviewFailed] = useState(false);
  const [ytThumbFailed, setYtThumbFailed] = useState(false);
  const [ytCachedThumbSrc, setYtCachedThumbSrc] = useState<string | null>(() =>
    youtubeVideoId ? youtubeThumbSrcCache.get(youtubeVideoId) ?? null : null
  );
  const [youtubeTitle, setYoutubeTitle] = useState<string | null>(() =>
    youtubeVideoId ? readCachedYoutubeTitle(youtubeVideoId) : null
  );
  const youtubeDisplayTitle = youtubeTitle || youtubeUrl || "";
  const resolvedYoutubeThumbSrc = ytCachedThumbSrc || (isOnline ? youtubeThumbUrl : null);

  useEffect(() => {
    setYtThumbFailed(false);
  }, [resolvedYoutubeThumbSrc, isOnline]);

  useEffect(() => {
    if (!youtubeVideoId) {
      setYtCachedThumbSrc(null);
      return;
    }
    const mem = youtubeThumbSrcCache.get(youtubeVideoId);
    if (mem) {
      setYtCachedThumbSrc(mem);
      return;
    }
    setYtCachedThumbSrc(null);
    let cancelled = false;
    void api
      .getOrCacheYoutubeThumbnail(youtubeVideoId, isOnline)
      .then((absPath) => {
        if (!cancelled && absPath) {
          const src = convertFileSrc(absPath);
          youtubeThumbSrcCache.set(youtubeVideoId, src);
          setYtCachedThumbSrc(src);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [youtubeVideoId, isOnline]);

  useEffect(() => {
    if (!youtubeVideoId) {
      setYoutubeTitle(null);
      return;
    }
    const cached = readCachedYoutubeTitle(youtubeVideoId);
    if (cached) {
      setYoutubeTitle(cached);
      return;
    }
    setYoutubeTitle(null);
    if (!isOnline) return;
    let cancelled = false;
    void api
      .fetchYoutubeTitle(youtubeVideoId)
      .then((fetched) => {
        if (!cancelled && fetched) {
          writeCachedYoutubeTitle(youtubeVideoId, fetched);
          setYoutubeTitle(fetched);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [youtubeVideoId, isOnline]);

  useEffect(() => {
    setVideoPreviewFailed(false);
    setVideoCurrent(0);
    setVideoLoop(false);
    if (!videoSrc) {
      setVideoThumb(null);
      setVideoDuration(0);
      return;
    }
    const cachedDuration = videoDurationCache.get(videoSrc);
    if (cachedDuration && cachedDuration > 0) {
      setVideoDuration(cachedDuration);
    } else {
      setVideoDuration(0);
    }
    const cached = videoThumbnailCache.get(videoSrc);
    if (cached && cachedDuration && cachedDuration > 0) {
      setVideoThumb(cached);
      return;
    }
    if (cached) {
      setVideoThumb(cached);
    } else {
      setVideoThumb(null);
    }
    let cancelled = false;
    const probe = document.createElement("video");
    probe.crossOrigin = "anonymous";
    probe.muted = true;
    probe.playsInline = true;
    probe.preload = "auto";

    const cleanup = () => {
      probe.removeAttribute("src");
      probe.load();
    };

    const captureFrame = () => {
      if (cancelled) {
        cleanup();
        return;
      }
      try {
        const w = probe.videoWidth || 320;
        const h = probe.videoHeight || 180;
        const targetW = 192;
        const targetH = Math.max(108, Math.round((targetW * h) / w));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(probe, 0, 0, targetW, targetH);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
          if (dataUrl && dataUrl.startsWith("data:image/")) {
            setCachedVideoThumbnail(videoSrc, dataUrl);
            if (!cancelled) setVideoThumb(dataUrl);
          }
        }
      } catch {
        // Fallback to <video preload="metadata"> cover preview
      } finally {
        cleanup();
      }
    };

    probe.onloadeddata = () => {
      if (cancelled) {
        cleanup();
        return;
      }
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        videoDurationCache.set(videoSrc, probe.duration);
        setVideoDuration(probe.duration);
      }
      if (videoThumbnailCache.has(videoSrc)) {
        cleanup();
        return;
      }
      const targetTime =
        Number.isFinite(probe.duration) && probe.duration > 1.5
          ? Math.min(1.5, probe.duration * 0.15)
          : 0;
      if (targetTime > 0.05) {
        probe.onseeked = captureFrame;
        try {
          probe.currentTime = targetTime;
        } catch {
          captureFrame();
        }
      } else {
        captureFrame();
      }
    };
    probe.onerror = () => {
      cleanup();
    };
    probe.src = videoSrc;

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [videoSrc]);

  useEffect(() => {
    let cancelled = false;
    setAudioPlaying(false);
    setAudioCurrent(0);
    setAudioDuration(0);
    setAudioLoop(false);
    if (!audioMedia) {
      setAudioSrc(null);
      return;
    }
    void api
      .resolveSongMediaPath(audioMedia.relativePath)
      .then((absPath) => {
        if (!cancelled) setAudioSrc(convertFileSrc(absPath));
      })
      .catch(() => {
        if (!cancelled) setAudioSrc(null);
      });
    return () => {
      cancelled = true;
    };
  }, [song.uuid, audioMedia?.relativePath]);

  useEffect(() => {
    let cancelled = false;
    if (!videoMedia) {
      setVideoSrc(null);
      return;
    }
    void api
      .resolveSongMediaPath(videoMedia.relativePath)
      .then((absPath) => {
        if (!cancelled) setVideoSrc(convertFileSrc(absPath));
      })
      .catch(() => {
        if (!cancelled) setVideoSrc(null);
      });
    return () => {
      cancelled = true;
    };
  }, [song.uuid, videoMedia?.relativePath]);

  // Stop audio and clear any active video/YouTube overlay for this song on close or song switch
  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      const st = useProjectionStore.getState();
      if (st.songAudioState?.songUuid === song.uuid) {
        st.setSongAudioState(null);
      }
      if (st.songVideoState?.songUuid === song.uuid) {
        st.setSongVideoState(null);
      }
      if (st.songYoutubeState?.songUuid === song.uuid) {
        st.setSongYoutubeState(null);
      }
      const activeOverlay = st.mediaOverlay;
      if (activeOverlay && activeOverlay.songUuid === song.uuid) {
        st.clearMediaOverlay();
      }
    };
  }, [song.uuid]);

  // Publish compact audio state to bottom live bar (only on state transitions, NOT every 1s tick,
  // to avoid triggering full OperatorShell/LocalVisorStage re-renders during playback)
  const hasAudioProgress = audioCurrent > 0;
  const audioDurationSec = Math.floor(audioDuration);
  useEffect(() => {
    const setSongAudioState = useProjectionStore.getState().setSongAudioState;
    if (!audioMedia || !audioSrc) {
      if (useProjectionStore.getState().songAudioState?.songUuid === song.uuid) {
        setSongAudioState(null);
      }
      return;
    }
    setSongAudioState({
      songUuid: song.uuid,
      songTitle: song.title,
      filename: audioDisplayName,
      playing: audioPlaying,
      muted: audioMuted,
      currentTime: hasAudioProgress ? 1 : 0,
      duration: audioDurationSec,
    });
  }, [
    song.uuid,
    song.title,
    audioDisplayName,
    audioSrc,
    audioPlaying,
    audioMuted,
    hasAudioProgress,
    audioDurationSec,
  ]);

  // Listen for independent audio transport commands from the bottom live bar pill
  useEffect(() => {
    const onAudioCmd = (e: Event) => {
      const action = (e as CustomEvent<string>).detail;
      const el = audioRef.current;
      if (!el || !audioSrc) return;
      if (action === "toggle_play") {
        if (el.paused) {
          onMediaStartLiveRef.current?.();
          void el
            .play()
            .then(() => setAudioPlaying(true))
            .catch((err) => showErrorDialog(t("songMedia.playAudioError"), String(err)));
        } else {
          el.pause();
          setAudioPlaying(false);
        }
      } else if (action === "toggle_mute") {
        const next = !el.muted;
        el.muted = next;
        setAudioMuted(next);
      } else if (action === "restart") {
        el.currentTime = 0;
        setAudioCurrent(0);
      } else if (action === "stop") {
        el.pause();
        el.currentTime = 0;
        setAudioPlaying(false);
        setAudioCurrent(0);
      }
    };
    window.addEventListener("himnario:song-audio-cmd", onAudioCmd);
    return () => window.removeEventListener("himnario:song-audio-cmd", onAudioCmd);
  }, [audioSrc]);

  const hasLocalVideoReady = Boolean(videoMedia && videoSrc);
  const isLocalVideoOverlay = Boolean(
    hasLocalVideoReady && mediaOverlay?.songUuid === song.uuid && mediaOverlay.kind === "video"
  );
  const isYoutubeOverlay = Boolean(
    youtubeUrl && mediaOverlay?.songUuid === song.uuid && mediaOverlay.kind === "youtube"
  );

  // Publish local video state independently
  useEffect(() => {
    const setSongVideoState = useProjectionStore.getState().setSongVideoState;
    if (!hasLocalVideoReady || !videoMedia) {
      if (useProjectionStore.getState().songVideoState?.songUuid === song.uuid) {
        setSongVideoState(null);
      }
      return;
    }
    setSongVideoState({
      songUuid: song.uuid,
      kind: "video",
      label: videoDisplayName,
      active: isLocalVideoOverlay,
      playing: isLocalVideoOverlay ? Boolean(mediaOverlay?.playing) : false,
      muted: isLocalVideoOverlay ? Boolean(mediaOverlay?.muted) : false,
    });
  }, [
    song.uuid,
    hasLocalVideoReady,
    videoDisplayName,
    isLocalVideoOverlay,
    mediaOverlay?.playing,
    mediaOverlay?.muted,
  ]);

  // Publish YouTube state independently so both local video and YouTube controls can coexist
  useEffect(() => {
    const setSongYoutubeState = useProjectionStore.getState().setSongYoutubeState;
    if (!youtubeUrl) {
      if (useProjectionStore.getState().songYoutubeState?.songUuid === song.uuid) {
        setSongYoutubeState(null);
      }
      return;
    }
    setSongYoutubeState({
      songUuid: song.uuid,
      kind: "youtube",
      label: youtubeDisplayTitle,
      active: isYoutubeOverlay,
      playing: isYoutubeOverlay ? Boolean(mediaOverlay?.playing) : false,
      muted: isYoutubeOverlay ? Boolean(mediaOverlay?.muted) : false,
    });
  }, [
    song.uuid,
    youtubeUrl,
    youtubeDisplayTitle,
    isYoutubeOverlay,
    mediaOverlay?.playing,
    mediaOverlay?.muted,
  ]);

  // Listen for independent local video transport commands
  useEffect(() => {
    const onVideoCmd = (e: Event) => {
      const action = (e as CustomEvent<string>).detail;
      if (!hasLocalVideoReady || !videoMedia || !videoSrc) return;
      const st = useProjectionStore.getState();
      const activeOv =
        st.mediaOverlay?.songUuid === song.uuid && st.mediaOverlay.kind === "video"
          ? st.mediaOverlay
          : null;

      if (action === "toggle_play") {
        if (activeOv) {
          if (!activeOv.playing) onMediaStartLiveRef.current?.();
          st.updateMediaOverlay({ playing: !activeOv.playing });
        } else {
          onMediaStartLiveRef.current?.();
          st.setMediaOverlay({
            songUuid: song.uuid,
            kind: "video",
            url: videoSrc,
            label: videoDisplayName,
            playing: true,
            muted: false,
            volume: videoVolume,
            loop: videoLoop,
            currentTime: 0,
            seekVersion: Date.now(),
            playOnAllVisors: st.playMediaOnAllVisors,
            externalProjectorOpen: st.projectorOpen,
          });
        }
      } else if (action === "toggle_mute" && activeOv) {
        st.updateMediaOverlay({ muted: !activeOv.muted });
      } else if (action === "stop" && activeOv) {
        st.clearMediaOverlay();
      }
    };
    window.addEventListener("himnario:song-video-cmd", onVideoCmd);
    return () => window.removeEventListener("himnario:song-video-cmd", onVideoCmd);
  }, [song.uuid, hasLocalVideoReady, videoDisplayName, videoSrc, videoVolume, videoLoop]);

  // Listen for independent YouTube transport commands
  useEffect(() => {
    const onYoutubeCmd = (e: Event) => {
      const action = (e as CustomEvent<string>).detail;
      if (!youtubeUrl) return;
      const st = useProjectionStore.getState();
      const activeOv =
        st.mediaOverlay?.songUuid === song.uuid && st.mediaOverlay.kind === "youtube"
          ? st.mediaOverlay
          : null;

      if (action === "toggle_play") {
        if (activeOv) {
          if (!activeOv.playing) {
            if (!isOnline) {
              notifyWarning(t("songMedia.youtubeOfflineTitle"), t("songMedia.youtubeOfflineDesc"));
              return;
            }
            onMediaStartLiveRef.current?.();
          }
          st.updateMediaOverlay({ playing: !activeOv.playing });
        } else {
          if (!isOnline) {
            notifyWarning(t("songMedia.youtubeOfflineTitle"), t("songMedia.youtubeOfflineDesc"));
            return;
          }
          onMediaStartLiveRef.current?.();
          st.setMediaOverlay({
            songUuid: song.uuid,
            kind: "youtube",
            url: youtubeUrl,
            label: youtubeDisplayTitle,
            playing: true,
            muted: false,
            volume: youtubeVolume,
            currentTime: 0,
            seekVersion: Date.now(),
            playOnAllVisors: st.playMediaOnAllVisors,
            externalProjectorOpen: st.projectorOpen,
          });
        }
      } else if (action === "toggle_mute" && activeOv) {
        st.updateMediaOverlay({ muted: !activeOv.muted });
      } else if (action === "stop" && activeOv) {
        st.clearMediaOverlay();
      }
    };
    window.addEventListener("himnario:song-youtube-cmd", onYoutubeCmd);
    return () => window.removeEventListener("himnario:song-youtube-cmd", onYoutubeCmd);
  }, [song.uuid, youtubeUrl, youtubeDisplayTitle, youtubeVolume, isOnline]);

  const isVideoOverlayActive =
    mediaOverlay?.songUuid === song.uuid && mediaOverlay.kind === "video";
  const isYoutubeOverlayActive =
    mediaOverlay?.songUuid === song.uuid && mediaOverlay.kind === "youtube";

  // Reset local video progress when overlay closes
  useEffect(() => {
    if (!isVideoOverlayActive) {
      setVideoCurrent(0);
    }
  }, [isVideoOverlayActive]);

  // Listen for live progress updates from internal visor or external projector
  useEffect(() => {
    if (!videoSrc) return;
    type VideoProgressPayload = {
      songUuid: string | null;
      url: string;
      currentTime: number;
      duration: number;
      ended?: boolean;
    };
    const handleProgress = (detail: VideoProgressPayload) => {
      if (detail.url !== videoSrc && detail.songUuid !== song.uuid) return;
      if (Number.isFinite(detail.duration) && detail.duration > 0) {
        videoDurationCache.set(videoSrc, detail.duration);
        setVideoDuration(detail.duration);
      }
      setVideoCurrent(detail.ended ? 0 : Math.max(0, detail.currentTime || 0));
      if (detail.ended) {
        const st = useProjectionStore.getState();
        if (
          st.mediaOverlay?.songUuid === song.uuid &&
          st.mediaOverlay.kind === "video" &&
          !st.mediaOverlay.loop
        ) {
          st.updateMediaOverlay({ playing: false, currentTime: 0, seekVersion: Date.now() });
        }
      }
    };

    const onWindowProgress = (e: Event) => {
      handleProgress((e as CustomEvent<VideoProgressPayload>).detail);
    };
    window.addEventListener("himnario:local-video-progress", onWindowProgress);

    let unlistenTauri: (() => void) | undefined;
    void listen<VideoProgressPayload>("himnario:local-video-progress", (event) => {
      handleProgress(event.payload);
    })
      .then((fn) => {
        unlistenTauri = fn;
      })
      .catch(() => {});

    return () => {
      window.removeEventListener("himnario:local-video-progress", onWindowProgress);
      unlistenTauri?.();
    };
  }, [song.uuid, videoSrc]);

  if (!canEdit && !audioMedia && !videoMedia && !youtubeUrl) {
    return null;
  }

  const handleVideoSeek = (val: number[]) => {
    const target = val[0] ?? 0;
    setVideoCurrent(target);
    if (isVideoOverlayActive && mediaOverlay) {
      updateMediaOverlay({ currentTime: target, seekVersion: Date.now() });
    }
  };

  const visorTargetHint = projectorOpen
    ? playMediaOnAllVisors
      ? t("songMedia.targetAllVisors")
      : t("songMedia.targetExternalOnly")
    : t("songMedia.targetInternalVisor");

  const toggleAudioPlay = () => {
    const el = audioRef.current;
    if (!el || !audioSrc) return;
    refreshAudioOutput();
    if (audioPlaying) {
      el.pause();
      setAudioPlaying(false);
    } else {
      onMediaStartLiveRef.current?.();
      void el
        .play()
        .then(() => setAudioPlaying(true))
        .catch((err) => showErrorDialog(t("songMedia.playAudioError"), String(err)));
    }
  };

  const toggleAudioMute = () => {
    const el = audioRef.current;
    const next = !audioMuted;
    setAudioMuted(next);
    if (el) el.muted = next;
  };

  const handleAudioVolumeChange = (val: number[]) => {
    const v = Math.max(0, Math.min(1, (val[0] ?? 100) / 100));
    setAudioVolume(v);
    if (v > 0 && audioMuted) setAudioMuted(false);
    if (audioRef.current) {
      audioRef.current.volume = v;
      if (v > 0) audioRef.current.muted = false;
    }
  };

  const handleAudioSeek = (val: number[]) => {
    const el = audioRef.current;
    const target = val[0] ?? 0;
    setAudioCurrent(target);
    if (el) {
      try {
        el.currentTime = target;
      } catch {}
    }
  };

  const handleRemoveLocalMedia = async (mediaType: "audio" | "video", filename: string) => {
    const ok = await confirmAction({
      title:
        mediaType === "audio"
          ? t("songMedia.removeAudioTitle")
          : t("songMedia.removeVideoTitle"),
      description: t("songMedia.removeMediaDesc", { filename, title: song.title }),
      confirmLabel: t("songMedia.removeConfirm"),
      variant: "destructive",
    });
    if (!ok) return;
    try {
      if (mediaType === "audio") {
        audioRef.current?.pause();
        setAudioPlaying(false);
      } else if (isVideoOverlayActive) {
        clearMediaOverlay();
      }
      await api.removeSongMedia(song.uuid, mediaType);
      const updated = await api.getSong(song.uuid);
      onSongUpdated(updated);
      notifySuccess(
        t("songMedia.removeMediaSuccessTitle"),
        t("songMedia.removeMediaSuccessDesc", { filename })
      );
    } catch (err) {
      showErrorDialog(t("songMedia.removeMediaError"), String(err));
    }
  };

  const handleToggleVideoOverlay = () => {
    if (!videoMedia || !videoSrc) return;
    refreshAudioOutput();
    if (isVideoOverlayActive && mediaOverlay) {
      if (!mediaOverlay.playing) onMediaStartLiveRef.current?.();
      updateMediaOverlay({ playing: !mediaOverlay.playing });
    } else {
      onMediaStartLiveRef.current?.();
      setMediaOverlay({
        songUuid: song.uuid,
        kind: "video",
        url: videoSrc,
        label: videoDisplayName,
        playing: true,
        muted: false,
        volume: videoVolume,
        loop: videoLoop,
        currentTime: videoCurrent,
        seekVersion: Date.now(),
        playOnAllVisors: playMediaOnAllVisors,
        externalProjectorOpen: projectorOpen,
      });
    }
  };

  const handleToggleYoutubeOverlay = () => {
    if (!youtubeUrl) return;
    if (isYoutubeOverlayActive && mediaOverlay) {
      if (!mediaOverlay.playing) {
        if (!isOnline) {
          notifyWarning(t("songMedia.youtubeOfflineTitle"), t("songMedia.youtubeOfflineDesc"));
          return;
        }
        onMediaStartLiveRef.current?.();
      }
      updateMediaOverlay({ playing: !mediaOverlay.playing });
    } else {
      if (!isOnline) {
        notifyWarning(t("songMedia.youtubeOfflineTitle"), t("songMedia.youtubeOfflineDesc"));
        return;
      }
      onMediaStartLiveRef.current?.();
      setMediaOverlay({
        songUuid: song.uuid,
        kind: "youtube",
        url: youtubeUrl,
        label: youtubeDisplayTitle,
        playing: true,
        muted: false,
        volume: youtubeVolume,
        currentTime: 0,
        seekVersion: Date.now(),
        playOnAllVisors: playMediaOnAllVisors,
        externalProjectorOpen: projectorOpen,
      });
    }
  };

  const handleRemoveYoutube = async () => {
    const ok = await confirmAction({
      title: t("songMedia.removeYoutubeTitle"),
      description: t("songMedia.removeYoutubeDesc", { title: song.title }),
      confirmLabel: t("songMedia.removeConfirm"),
      variant: "destructive",
    });
    if (!ok) return;
    try {
      if (isYoutubeOverlayActive) clearMediaOverlay();
      const updated = await api.setSongVideoUrl(song.uuid, null);
      onSongUpdated(updated);
      notifySuccess(
        t("songMedia.removeYoutubeSuccessTitle"),
        t("songMedia.removeYoutubeSuccessDesc")
      );
    } catch (err) {
      showErrorDialog(t("songMedia.removeYoutubeError"), String(err));
    }
  };

  if (!canEdit && !audioMedia && !videoMedia && !youtubeUrl) {
    return null;
  }

  const isAudioActive = audioPlaying || audioCurrent > 0;
  const isVideoPlaying = Boolean(isVideoOverlayActive && mediaOverlay?.playing);
  const isYoutubePlaying = Boolean(isYoutubeOverlayActive && mediaOverlay?.playing);

  const renderVolumeMicroMenu = (opts: {
    id: "audio" | "video" | "youtube";
    muted: boolean;
    volume: number;
    onToggleMute: () => void;
    onVolumeChange: (val: number[]) => void;
    muteTitle: string;
    unmuteTitle: string;
    ariaLabel: string;
  }) => {
    const isOpen = openVolumeMenu === opts.id;
    const pct = opts.muted ? 0 : Math.round(opts.volume * 100);
    const isSilent = opts.muted || pct === 0;
    return (
      <Popover
        open={isOpen}
        onOpenChange={(open) => setOpenVolumeMenu(open ? opts.id : null)}
        align="start"
        sideOffset={6}
        className="w-44 p-2 rounded-xl"
        trigger={
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={opts.ariaLabel}
            aria-expanded={isOpen}
            className={`h-6 w-6 shrink-0 ${
              isOpen
                ? "bg-primary/15 text-primary"
                : isSilent
                  ? "text-muted-foreground"
                  : ""
            }`}
            onClick={() => setOpenVolumeMenu((prev) => (prev === opts.id ? null : opts.id))}
            title={`${opts.ariaLabel} (${pct}%)`}
          >
            {isSilent ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </Button>
        }
      >
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-6 w-6 shrink-0"
            onClick={opts.onToggleMute}
            title={isSilent ? opts.unmuteTitle : opts.muteTitle}
          >
            {isSilent ? (
              <VolumeX className="h-3.5 w-3.5 text-muted-foreground" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </Button>
          <Slider
            value={[pct]}
            max={100}
            step={1}
            onValueChange={opts.onVolumeChange}
            className="flex-1"
            aria-label={opts.ariaLabel}
          />
          <span className="text-[10px] font-mono tabular-nums text-muted-foreground w-7 text-right shrink-0 select-none">
            {pct}%
          </span>
        </div>
      </Popover>
    );
  };

  return (
    <div className="relative z-10 px-3.5 pt-2.5 pb-3 shrink-0">
      {/* Hidden operator-only audio element (ensures audio plays ONCE) */}
      {audioSrc && (
        <audio
          ref={audioRef}
          src={audioSrc}
          preload="metadata"
          loop={audioLoop}
          muted={audioMuted}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setAudioDuration(d);
          }}
          onDurationChange={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setAudioDuration(d);
          }}
          onTimeUpdate={(e) => {
            const cur = e.currentTarget.currentTime || 0;
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) {
              setAudioDuration((prev) => (Math.abs(prev - d) > 0.05 ? d : prev));
            }
            setAudioCurrent(cur);
          }}
          onEnded={() => {
            setAudioPlaying(false);
            setAudioCurrent(0);
          }}
        />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {/* AUDIO PLAYER CARD */}
        {audioMedia ? (
          <div
            className={`group/card rounded-2xl overflow-hidden border flex flex-col min-w-0 transition-all ${getMediaCardToneClass(
              audioPlaying,
              isAudioActive
            )}`}
          >
            {/* Edge-to-edge cover artwork with centered Play/Pause button */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={toggleAudioPlay}
                  aria-label={audioPlaying ? t("songMedia.pauseAudio") : t("songMedia.playAudio")}
                  title={`${audioPlaying ? t("songMedia.pauseAudio") : t("songMedia.playAudio")} (${formatShortcutKeys(shortcuts.toggle_song_audio).join("+")})`}
                  className="group/cover relative w-full h-24 overflow-hidden flex items-center justify-center bg-gradient-to-br from-primary/35 via-primary/15 to-slate-950/90 transition-all cursor-pointer"
                >
                  <Music className="absolute h-12 w-12 text-primary/25 pointer-events-none select-none transition-transform duration-300 group-hover/cover:scale-110" />
                  <span className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent pointer-events-none" />
                  <span
                    className={`relative z-10 h-10 w-10 rounded-full flex items-center justify-center shadow-lg transition-all duration-200 group-hover/cover:scale-105 ${
                      audioPlaying
                        ? "bg-primary text-primary-foreground shadow-primary/35"
                        : "bg-black/55 hover:bg-primary text-white backdrop-blur-md border border-white/25"
                    }`}
                  >
                    {audioPlaying ? (
                      <Pause className="h-4.5 w-4.5 fill-current" />
                    ) : (
                      <Play className="h-4.5 w-4.5 fill-current ml-0.5" />
                    )}
                  </span>
                  <span className="absolute top-1.5 left-1.5 rounded-full bg-black/55 backdrop-blur-sm px-1.5 py-0.5 text-white/90 flex items-center gap-1">
                    <Music className="h-2.5 w-2.5" />
                  </span>
                  {isAudioActive && (
                    <span
                      className={`absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-black/50 shadow-[0_0_8px_rgba(16,185,129,0.9)] ${
                        audioPlaying ? "animate-pulse" : ""
                      }`}
                    />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-2">
                <span>{audioPlaying ? t("songMedia.pauseAudio") : t("songMedia.playAudio")}</span>
                <ShortcutKbd combo={shortcuts.toggle_song_audio} />
              </TooltipContent>
            </Tooltip>

            <div className="px-2.5 pt-2 pb-2 flex flex-col gap-1.5 flex-1 justify-between min-w-0">
              {/* Title & Subtitle */}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  {isAudioActive && (
                    <span
                      className={`h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.85)] shrink-0 ${
                        audioPlaying ? "animate-pulse" : ""
                      }`}
                    />
                  )}
                  <div
                    className="text-xs font-semibold text-foreground truncate leading-tight"
                    title={
                      audioMedia.displayName?.trim() &&
                      audioMedia.displayName.trim() !== audioMedia.originalFilename
                        ? `${audioDisplayName} (${audioMedia.originalFilename})`
                        : audioDisplayName
                    }
                  >
                    {audioDisplayName}
                  </div>
                </div>
                <div className="text-[10.5px] text-muted-foreground tabular-nums mt-0.5 truncate">
                  {formatMediaTime(audioCurrent)} / {formatMediaTime(audioDuration)}
                </div>
              </div>

              {/* Audio seek bar */}
              <Slider
                value={[
                  Math.min(
                    audioCurrent,
                    Math.max(audioDuration, audioCurrent, 1)
                  ),
                ]}
                max={Math.max(audioDuration, audioCurrent, 1)}
                step={0.1}
                onValueChange={handleAudioSeek}
                className="w-full"
              />

              {/* Compact bottom controls */}
              <div className="flex items-center justify-between gap-1 pt-0.5">
                <div className="flex items-center gap-0.5 shrink-0">
                  {renderVolumeMicroMenu({
                    id: "audio",
                    muted: audioMuted,
                    volume: audioVolume,
                    onToggleMute: toggleAudioMute,
                    onVolumeChange: handleAudioVolumeChange,
                    muteTitle: t("songMedia.muteAudio"),
                    unmuteTitle: t("songMedia.unmute"),
                    ariaLabel: t("songMedia.audioVolumeAria"),
                  })}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-pressed={audioLoop}
                    className={`h-6 w-6 ${
                      audioLoop
                        ? "bg-primary/15 text-primary hover:bg-primary/25 hover:text-primary"
                        : "text-muted-foreground"
                    }`}
                    onClick={() => setAudioLoop((prev) => !prev)}
                    title={audioLoop ? t("songMedia.loopOn") : t("songMedia.loopOff")}
                  >
                    <Repeat className="h-3 w-3" />
                  </Button>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  {isAudioActive && (
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="h-6 w-6"
                      onClick={() => {
                        const el = audioRef.current;
                        if (el) {
                          el.pause();
                          el.currentTime = 0;
                        }
                        setAudioPlaying(false);
                        setAudioCurrent(0);
                      }}
                      title={t("songMedia.stopAudio")}
                    >
                      <Square className="h-2.5 w-2.5" />
                    </Button>
                  )}
                  {canEdit && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6 text-destructive hover:text-destructive"
                      onClick={() =>
                        void handleRemoveLocalMedia("audio", audioDisplayName)
                      }
                      title={t("songMedia.removeAudioTooltip")}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : canEdit ? (
          <EmptyMediaSlotCard
            icon={<Music className="h-5 w-5" />}
            title={t("songMedia.addAudioSlot")}
            hint={t("songMedia.addAudioSlotHint")}
            onClick={() => onRequestAttachLocalMedia?.("audio")}
          />
        ) : null}

        {/* LOCAL VIDEO PLAYER CARD */}
        {videoMedia ? (
          <div
            className={`group/card rounded-2xl overflow-hidden border flex flex-col min-w-0 transition-all ${getMediaCardToneClass(
              isVideoPlaying,
              isVideoOverlayActive
            )}`}
          >
            {/* Edge-to-edge video frame cover with centered Play/Pause button */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={handleToggleVideoOverlay}
                  aria-label={
                    isVideoPlaying ? t("songMedia.pauseVideo") : t("songMedia.playVideo")
                  }
                  title={`${
                    isVideoPlaying ? t("songMedia.pauseVideo") : t("songMedia.playVideo")
                  } (${formatShortcutKeys(shortcuts.toggle_song_video).join("+")})`}
                  className="group/cover relative w-full h-24 overflow-hidden flex items-center justify-center bg-slate-950 transition-all cursor-pointer"
                >
                  {videoThumb ? (
                    <img
                      src={videoThumb}
                      alt={videoMedia.originalFilename}
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover/cover:scale-105"
                    />
                  ) : videoSrc && !videoPreviewFailed ? (
                    <video
                      src={`${videoSrc}#t=1`}
                      preload="metadata"
                      muted
                      playsInline
                      onError={() => setVideoPreviewFailed(true)}
                      className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                    />
                  ) : (
                    <Film className="absolute h-10 w-10 text-white/30 pointer-events-none" />
                  )}
                  <span className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/15 to-black/10 pointer-events-none" />
                  <span
                    className={`relative z-10 h-10 w-10 rounded-full flex items-center justify-center shadow-lg transition-all duration-200 group-hover/cover:scale-105 ${
                      isVideoPlaying
                        ? "bg-primary text-primary-foreground shadow-primary/35"
                        : "bg-black/55 hover:bg-primary text-white backdrop-blur-md border border-white/25"
                    }`}
                  >
                    {isVideoPlaying ? (
                      <Pause className="h-4.5 w-4.5 fill-current" />
                    ) : (
                      <Play className="h-4.5 w-4.5 fill-current ml-0.5" />
                    )}
                  </span>
                  <span className="absolute top-1.5 left-1.5 rounded-full bg-black/60 backdrop-blur-sm px-1.5 py-0.5 text-white/90 flex items-center gap-1">
                    <Film className="h-2.5 w-2.5" />
                  </span>
                  {isVideoOverlayActive && (
                    <span
                      className={`absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-black/50 shadow-[0_0_8px_rgba(16,185,129,0.9)] ${
                        isVideoPlaying ? "animate-pulse" : ""
                      }`}
                    />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-2">
                <span>
                  {isVideoPlaying ? t("songMedia.pauseVideo") : t("songMedia.playVideo")}
                </span>
                <ShortcutKbd combo={shortcuts.toggle_song_video} />
              </TooltipContent>
            </Tooltip>

            <div className="px-2.5 pt-2 pb-2 flex flex-col gap-1.5 flex-1 justify-between min-w-0">
              {/* Title & Subtitle */}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  {isVideoOverlayActive && (
                    <span
                      className={`h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.85)] shrink-0 ${
                        isVideoPlaying ? "animate-pulse" : ""
                      }`}
                    />
                  )}
                  <div
                    className="text-xs font-semibold text-foreground truncate leading-tight"
                    title={
                      videoMedia.displayName?.trim() &&
                      videoMedia.displayName.trim() !== videoMedia.originalFilename
                        ? `${videoDisplayName} (${videoMedia.originalFilename})`
                        : videoDisplayName
                    }
                  >
                    {videoDisplayName}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1.5 text-[10.5px] text-muted-foreground mt-0.5 min-w-0">
                  <span className="truncate">
                    {t("songMedia.localVideoMeta", { target: visorTargetHint })}
                  </span>
                  {videoDuration > 0 && (
                    <span className="tabular-nums shrink-0">
                      {formatMediaTime(videoCurrent)} / {formatMediaTime(videoDuration)}
                    </span>
                  )}
                </div>
              </div>

              {/* Local video seek / progress bar */}
              <Slider
                value={[
                  Math.min(
                    videoCurrent,
                    Math.max(videoDuration, videoCurrent, 1)
                  ),
                ]}
                max={Math.max(videoDuration, videoCurrent, 1)}
                step={0.1}
                onValueChange={handleVideoSeek}
                className="w-full"
              />

              {/* Compact bottom controls */}
              <div className="flex items-center justify-between gap-1 pt-0.5">
                <div className="flex items-center gap-0.5 shrink-0">
                  {renderVolumeMicroMenu({
                    id: "video",
                    muted: Boolean(isVideoOverlayActive ? mediaOverlay?.muted : videoVolume === 0),
                    volume: isVideoOverlayActive ? (mediaOverlay?.volume ?? videoVolume) : videoVolume,
                    onToggleMute: () => {
                      if (isVideoOverlayActive && mediaOverlay) {
                        updateMediaOverlay({ muted: !mediaOverlay.muted });
                      } else {
                        setVideoVolume((v) => (v > 0 ? 0 : 1));
                      }
                    },
                    onVolumeChange: (val) => {
                      const v = Math.max(0, Math.min(1, (val[0] ?? 100) / 100));
                      setVideoVolume(v);
                      if (isVideoOverlayActive) {
                        updateMediaOverlay({ volume: v, muted: v === 0 });
                      }
                    },
                    muteTitle: t("songMedia.muteVideo"),
                    unmuteTitle: t("songMedia.unmute"),
                    ariaLabel: t("songMedia.videoVolumeAria"),
                  })}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-pressed={videoLoop}
                    className={`h-6 w-6 ${
                      videoLoop
                        ? "bg-primary/15 text-primary hover:bg-primary/25 hover:text-primary"
                        : "text-muted-foreground"
                    }`}
                    onClick={() => {
                      const next = !videoLoop;
                      setVideoLoop(next);
                      if (isVideoOverlayActive) {
                        updateMediaOverlay({ loop: next });
                      }
                    }}
                    title={videoLoop ? t("songMedia.loopOn") : t("songMedia.loopOff")}
                  >
                    <Repeat className="h-3 w-3" />
                  </Button>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  {isVideoOverlayActive && mediaOverlay && (
                    <>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6"
                        onClick={() =>
                          updateMediaOverlay({
                            currentTime: 0,
                            seekVersion: Date.now(),
                            playing: true,
                          })
                        }
                        title={t("songMedia.restartVideo")}
                      >
                        <RotateCcw className="h-3 w-3" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="h-6 w-6"
                        onClick={clearMediaOverlay}
                        title={t("songMedia.stopVideo")}
                      >
                        <Square className="h-2.5 w-2.5" />
                      </Button>
                    </>
                  )}
                  {canEdit && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6 text-destructive hover:text-destructive"
                      onClick={() =>
                        void handleRemoveLocalMedia("video", videoDisplayName)
                      }
                      title={t("songMedia.removeVideoTooltip")}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : canEdit ? (
          <EmptyMediaSlotCard
            icon={<Film className="h-5 w-5" />}
            title={t("songMedia.addVideoSlot")}
            hint={t("songMedia.addVideoSlotHint")}
            onClick={() => onRequestAttachLocalMedia?.("video")}
          />
        ) : null}

        {/* YOUTUBE PLAYER CARD */}
        {youtubeUrl ? (
          <div
            className={`group/card rounded-2xl overflow-hidden border flex flex-col min-w-0 transition-all ${getMediaCardToneClass(
              isYoutubePlaying,
              isYoutubeOverlayActive
            )}`}
          >
            {/* Edge-to-edge YouTube thumbnail cover with centered Play/Pause button */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={handleToggleYoutubeOverlay}
                  aria-label={
                    isYoutubePlaying ? t("songMedia.pauseYoutube") : t("songMedia.playYoutube")
                  }
                  title={`${
                    isYoutubePlaying ? t("songMedia.pauseYoutube") : t("songMedia.playYoutube")
                  } (${formatShortcutKeys(shortcuts.toggle_song_video).join("+")})`}
                  className="group/cover relative w-full h-24 overflow-hidden flex items-center justify-center bg-slate-950 transition-all cursor-pointer"
                >
                  {resolvedYoutubeThumbSrc && !ytThumbFailed ? (
                    <img
                      src={resolvedYoutubeThumbSrc}
                      alt={youtubeDisplayTitle}
                      onError={() => setYtThumbFailed(true)}
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover/cover:scale-105"
                    />
                  ) : (
                    <Youtube className="absolute h-10 w-10 text-red-500/50 pointer-events-none" />
                  )}
                  <span className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/15 to-black/10 pointer-events-none" />
                  <span
                    className={`relative z-10 h-10 w-10 rounded-full flex items-center justify-center shadow-lg transition-all duration-200 group-hover/cover:scale-105 ${
                      isYoutubePlaying
                        ? "bg-primary text-primary-foreground shadow-primary/35"
                        : "bg-black/55 hover:bg-primary text-white backdrop-blur-md border border-white/25"
                    }`}
                  >
                    {isYoutubePlaying ? (
                      <Pause className="h-4.5 w-4.5 fill-current" />
                    ) : (
                      <Play className="h-4.5 w-4.5 fill-current ml-0.5" />
                    )}
                  </span>
                  <span className="absolute top-1.5 left-1.5 rounded-full bg-black/60 backdrop-blur-sm px-1.5 py-0.5 text-red-400 flex items-center gap-1">
                    <Youtube className="h-2.5 w-2.5" />
                  </span>
                  {isYoutubeOverlayActive && (
                    <span
                      className={`absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-black/50 shadow-[0_0_8px_rgba(16,185,129,0.9)] ${
                        isYoutubePlaying ? "animate-pulse" : ""
                      }`}
                    />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-2">
                <span>
                  {isYoutubePlaying ? t("songMedia.pauseYoutube") : t("songMedia.playYoutube")}
                </span>
                <ShortcutKbd combo={shortcuts.toggle_song_video} />
              </TooltipContent>
            </Tooltip>

            <div className="px-2.5 pt-2 pb-2 flex flex-col gap-1.5 flex-1 justify-between min-w-0">
              {/* Title & Subtitle */}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  {isYoutubeOverlayActive && (
                    <span
                      className={`h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.85)] shrink-0 ${
                        isYoutubePlaying ? "animate-pulse" : ""
                      }`}
                    />
                  )}
                  <div
                    className="text-xs font-semibold text-foreground truncate leading-tight"
                    title={youtubeTitle ? `${youtubeTitle} (${youtubeUrl})` : youtubeUrl}
                  >
                    {youtubeDisplayTitle}
                  </div>
                </div>
                <div className="text-[10.5px] text-muted-foreground truncate mt-0.5">
                  {t("songMedia.youtubeMeta", { target: visorTargetHint })}
                </div>
              </div>

              {/* Compact bottom controls */}
              <div className="flex items-center justify-between gap-1 pt-0.5">
                <div className="flex items-center gap-0.5 shrink-0">
                  {renderVolumeMicroMenu({
                    id: "youtube",
                    muted: Boolean(
                      isYoutubeOverlayActive ? mediaOverlay?.muted : youtubeVolume === 0
                    ),
                    volume: isYoutubeOverlayActive
                      ? (mediaOverlay?.volume ?? youtubeVolume)
                      : youtubeVolume,
                    onToggleMute: () => {
                      if (isYoutubeOverlayActive && mediaOverlay) {
                        updateMediaOverlay({ muted: !mediaOverlay.muted });
                      } else {
                        setYoutubeVolume((v) => (v > 0 ? 0 : 1));
                      }
                    },
                    onVolumeChange: (val) => {
                      const v = Math.max(0, Math.min(1, (val[0] ?? 100) / 100));
                      setYoutubeVolume(v);
                      if (isYoutubeOverlayActive) {
                        updateMediaOverlay({ volume: v, muted: v === 0 });
                      }
                    },
                    muteTitle: t("songMedia.muteYoutube"),
                    unmuteTitle: t("songMedia.unmute"),
                    ariaLabel: t("songMedia.youtubeVolumeAria"),
                  })}
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  {isYoutubeOverlayActive && mediaOverlay && (
                    <>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6"
                        onClick={() =>
                          updateMediaOverlay({ seekVersion: Date.now(), playing: true })
                        }
                        title={t("songMedia.reloadYoutube")}
                      >
                        <RotateCcw className="h-3 w-3" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="h-6 w-6"
                        onClick={clearMediaOverlay}
                        title={t("songMedia.stopYoutube")}
                      >
                        <Square className="h-2.5 w-2.5" />
                      </Button>
                    </>
                  )}
                  {canEdit && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6 text-destructive hover:text-destructive"
                      onClick={() => void handleRemoveYoutube()}
                      title={t("songMedia.removeYoutubeTooltip")}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : canEdit ? (
          <EmptyMediaSlotCard
            icon={<Youtube className="h-5 w-5" />}
            title={t("songMedia.addYoutubeSlot")}
            hint={t("songMedia.addYoutubeSlotHint")}
            onClick={() => onRequestLinkYoutube?.()}
          />
        ) : null}
      </div>
    </div>
  );
};
