import React, { useEffect, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import {
  Bluetooth,
  Cable,
  Film,
  Headphones,
  MonitorSpeaker,
  Music,
  Pause,
  Play,
  RotateCcw,
  Speaker,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Youtube,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { useT } from "@/i18n";
import { formatMediaTime } from "@/lib/mediaUrl";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { formatShortcutKeys, useShortcutsStore } from "@/stores/useShortcutsStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Button } from "@/components/ui/button";
import { ShortcutKbd } from "@/components/ui/kbd";
import { Slider } from "@/components/ui/slider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Song } from "@/types/models";

interface SongMediaBarProps {
  song: Song;
  canEdit: boolean;
  onSongUpdated: (updated: Song) => void;
}

export const SongMediaBar: React.FC<SongMediaBarProps> = ({
  song,
  canEdit,
  onSongUpdated,
}) => {
  const { t } = useT();
  const {
    projectorOpen,
    playMediaOnAllVisors,
    mediaOverlay,
    audioOutputInfo,
    setAudioOutputInfo,
    setMediaOverlay,
    updateMediaOverlay,
    clearMediaOverlay,
  } = useProjectionStore();
  const shortcuts = useShortcutsStore((s) => s.shortcuts);

  const audioMedia = song.localMedia.find((m) => m.mediaType === "audio") ?? null;
  const videoMedia = song.localMedia.find((m) => m.mediaType === "video") ?? null;
  const youtubeUrl = song.videoUrl?.trim() || null;

  const refreshAudioOutput = () => {
    void api
      .getDefaultAudioOutput()
      .then((info) => setAudioOutputInfo(info))
      .catch(() => {});
  };

  useEffect(() => {
    if (!audioMedia && !videoMedia && !youtubeUrl) return;
    refreshAudioOutput();
    const onDeviceChange = () => refreshAudioOutput();
    navigator.mediaDevices?.addEventListener?.("devicechange", onDeviceChange);
    return () => {
      navigator.mediaDevices?.removeEventListener?.("devicechange", onDeviceChange);
    };
  }, [song.uuid, Boolean(audioMedia), Boolean(videoMedia), Boolean(youtubeUrl)]);

  const renderAudioOutputIcon = (kind?: string) => {
    switch (kind) {
      case "hdmi":
        return <MonitorSpeaker className="h-3 w-3 text-sky-500 shrink-0" />;
      case "bluetooth":
        return <Bluetooth className="h-3 w-3 text-indigo-500 shrink-0" />;
      case "headphones":
        return <Headphones className="h-3 w-3 text-violet-500 shrink-0" />;
      case "usb":
        return <Cable className="h-3 w-3 text-amber-500 shrink-0" />;
      default:
        return <Speaker className="h-3 w-3 text-emerald-500 shrink-0" />;
    }
  };

  const renderOutputBadge = () => {
    if (!audioOutputInfo) return null;
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={refreshAudioOutput}
            className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-background/80 hover:bg-accent px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground transition-colors max-w-[140px] shrink-0"
          >
            {renderAudioOutputIcon(audioOutputInfo.kind)}
            <span className="truncate">{audioOutputInfo.name}</span>
          </button>
        </TooltipTrigger>
        <TooltipContent>
          {t("songMedia.audioOutputTooltip", { name: audioOutputInfo.name })}
        </TooltipContent>
      </Tooltip>
    );
  };

  // Local audio player state (plays ONLY once in Operator window while slides remain active)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioSrc, setAudioSrc] = useState<string | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioVolume, setAudioVolume] = useState(1);
  const [audioCurrent, setAudioCurrent] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);

  // Local video / YouTube volume state
  const [videoVolume, setVideoVolume] = useState(1);
  const [youtubeVolume, setYoutubeVolume] = useState(1);

  // Local video resolved asset URL
  const [videoSrc, setVideoSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setAudioPlaying(false);
    setAudioCurrent(0);
    setAudioDuration(0);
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

  // Publish compact audio state to bottom live bar (only when this song actually has audio)
  const audioCurrentSec = Math.floor(audioCurrent);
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
      filename: audioMedia.originalFilename,
      playing: audioPlaying,
      muted: audioMuted,
      currentTime: audioCurrentSec,
      duration: audioDurationSec,
    });
  }, [
    song.uuid,
    song.title,
    audioMedia?.originalFilename,
    audioSrc,
    audioPlaying,
    audioMuted,
    audioCurrentSec,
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
      label: videoMedia.originalFilename,
      active: isLocalVideoOverlay,
      playing: isLocalVideoOverlay ? Boolean(mediaOverlay?.playing) : false,
      muted: isLocalVideoOverlay ? Boolean(mediaOverlay?.muted) : false,
    });
  }, [
    song.uuid,
    hasLocalVideoReady,
    videoMedia?.originalFilename,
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
      label: youtubeUrl,
      active: isYoutubeOverlay,
      playing: isYoutubeOverlay ? Boolean(mediaOverlay?.playing) : false,
      muted: isYoutubeOverlay ? Boolean(mediaOverlay?.muted) : false,
    });
  }, [
    song.uuid,
    youtubeUrl,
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
          st.updateMediaOverlay({ playing: !activeOv.playing });
        } else {
          st.setMediaOverlay({
            songUuid: song.uuid,
            kind: "video",
            url: videoSrc,
            label: videoMedia.originalFilename,
            playing: true,
            muted: false,
            volume: videoVolume,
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
  }, [song.uuid, hasLocalVideoReady, videoMedia?.originalFilename, videoSrc, videoVolume]);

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
          st.updateMediaOverlay({ playing: !activeOv.playing });
        } else {
          st.setMediaOverlay({
            songUuid: song.uuid,
            kind: "youtube",
            url: youtubeUrl,
            label: youtubeUrl,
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
  }, [song.uuid, youtubeUrl, youtubeVolume]);

  if (!audioMedia && !videoMedia && !youtubeUrl) {
    return null;
  }

  const isVideoOverlayActive =
    mediaOverlay?.songUuid === song.uuid && mediaOverlay.kind === "video";
  const isYoutubeOverlayActive =
    mediaOverlay?.songUuid === song.uuid && mediaOverlay.kind === "youtube";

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
      updateMediaOverlay({ playing: !mediaOverlay.playing });
    } else {
      setMediaOverlay({
        songUuid: song.uuid,
        kind: "video",
        url: videoSrc,
        label: videoMedia.originalFilename,
        playing: true,
        muted: false,
        volume: videoVolume,
        currentTime: 0,
        seekVersion: Date.now(),
        playOnAllVisors: playMediaOnAllVisors,
        externalProjectorOpen: projectorOpen,
      });
    }
  };

  const handleToggleYoutubeOverlay = () => {
    if (!youtubeUrl) return;
    if (isYoutubeOverlayActive && mediaOverlay) {
      updateMediaOverlay({ playing: !mediaOverlay.playing });
    } else {
      setMediaOverlay({
        songUuid: song.uuid,
        kind: "youtube",
        url: youtubeUrl,
        label: youtubeUrl,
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

  if (!audioMedia && !videoMedia && !youtubeUrl) {
    return null;
  }

  return (
    <div className="relative z-10 px-3.5 pt-2 pb-2 space-y-1.5 shrink-0">
      {/* Hidden operator-only audio element (ensures audio plays ONCE) */}
      {audioSrc && (
        <audio
          ref={audioRef}
          src={audioSrc}
          muted={audioMuted}
          onLoadedMetadata={(e) => setAudioDuration(e.currentTarget.duration || 0)}
          onTimeUpdate={(e) => setAudioCurrent(e.currentTarget.currentTime || 0)}
          onEnded={() => {
            setAudioPlaying(false);
            setAudioCurrent(0);
          }}
        />
      )}

      {/* AUDIO CONTROLS */}
      {audioMedia && (
        <div className="rounded-xl bg-muted/40 dark:bg-white/[0.035] px-3 py-2 flex items-center gap-2.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant={audioPlaying ? "default" : "outline"}
                className="h-7 w-7 shrink-0"
                onClick={toggleAudioPlay}
                title={`${audioPlaying ? t("songMedia.pauseAudio") : t("songMedia.playAudio")} (${formatShortcutKeys(shortcuts.toggle_song_audio).join("+")})`}
              >
                {audioPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </Button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>{audioPlaying ? t("songMedia.pauseAudio") : t("songMedia.playAudio")}</span>
              <ShortcutKbd combo={shortcuts.toggle_song_audio} />
            </TooltipContent>
          </Tooltip>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="flex items-center gap-1.5 font-medium truncate min-w-0">
                <Music className="h-3 w-3 text-primary shrink-0" />
                <span className="truncate">{audioMedia.originalFilename}</span>
                {renderOutputBadge()}
              </span>
              <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">
                {formatMediaTime(audioCurrent)} / {formatMediaTime(audioDuration)}
              </span>
            </div>
            <Slider
              value={[audioCurrent]}
              max={audioDuration > 0 ? audioDuration : 1}
              step={0.5}
              onValueChange={handleAudioSeek}
              className="w-full"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={toggleAudioMute}
              title={audioMuted ? t("songMedia.unmute") : t("songMedia.muteAudio")}
            >
              {audioMuted || audioVolume === 0 ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </Button>
            <Slider
              value={[audioMuted ? 0 : Math.round(audioVolume * 100)]}
              max={100}
              step={1}
              onValueChange={handleAudioVolumeChange}
              className="w-16"
              aria-label={t("songMedia.audioVolumeAria")}
            />
            {(audioPlaying || audioCurrent > 0) && (
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-7 w-7"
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
                <Square className="h-3 w-3" />
              </Button>
            )}
            {canEdit && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-destructive hover:text-destructive"
                onClick={() => void handleRemoveLocalMedia("audio", audioMedia.originalFilename)}
                title={t("songMedia.removeAudioTooltip")}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      )}

      {/* LOCAL VIDEO CONTROLS */}
      {videoMedia && (
        <div className="rounded-xl bg-muted/40 dark:bg-white/[0.035] px-3 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant={isVideoOverlayActive && mediaOverlay?.playing ? "default" : "outline"}
                  className="h-7 w-7 shrink-0"
                  onClick={handleToggleVideoOverlay}
                  title={`${
                    isVideoOverlayActive && mediaOverlay?.playing
                      ? t("songMedia.pauseVideo")
                      : t("songMedia.playVideo")
                  } (${formatShortcutKeys(shortcuts.toggle_song_video).join("+")})`}
                >
                  {isVideoOverlayActive && mediaOverlay?.playing ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-2">
                <span>
                  {isVideoOverlayActive && mediaOverlay?.playing
                    ? t("songMedia.pauseVideo")
                    : t("songMedia.playVideo")}
                </span>
                <ShortcutKbd combo={shortcuts.toggle_song_video} />
              </TooltipContent>
            </Tooltip>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-medium">
                <Film className="h-3 w-3 text-primary shrink-0" />
                <span className="truncate">{videoMedia.originalFilename}</span>
              </div>
              <div className="text-[10px] text-muted-foreground truncate flex items-center gap-1.5">
                <span className="truncate">
                  {t("songMedia.localVideoMeta", { target: visorTargetHint })}
                </span>
                {renderOutputBadge()}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={() => {
                if (isVideoOverlayActive && mediaOverlay) {
                  updateMediaOverlay({ muted: !mediaOverlay.muted });
                } else {
                  setVideoVolume((v) => (v > 0 ? 0 : 1));
                }
              }}
              title={
                (isVideoOverlayActive ? mediaOverlay?.muted : videoVolume === 0)
                  ? t("songMedia.unmute")
                  : t("songMedia.muteVideo")
              }
            >
              {(isVideoOverlayActive ? mediaOverlay?.muted : videoVolume === 0) ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </Button>
            <Slider
              value={[
                isVideoOverlayActive && mediaOverlay?.muted
                  ? 0
                  : Math.round((isVideoOverlayActive ? (mediaOverlay?.volume ?? videoVolume) : videoVolume) * 100),
              ]}
              max={100}
              step={1}
              onValueChange={(val) => {
                const v = Math.max(0, Math.min(1, (val[0] ?? 100) / 100));
                setVideoVolume(v);
                if (isVideoOverlayActive) {
                  updateMediaOverlay({ volume: v, muted: v === 0 });
                }
              }}
              className="w-16"
              aria-label={t("songMedia.videoVolumeAria")}
            />
            {isVideoOverlayActive && mediaOverlay && (
              <>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  onClick={() =>
                    updateMediaOverlay({
                      currentTime: 0,
                      seekVersion: Date.now(),
                      playing: true,
                    })
                  }
                  title={t("songMedia.restartVideo")}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-7 w-7"
                  onClick={clearMediaOverlay}
                  title={t("songMedia.stopVideo")}
                >
                  <Square className="h-3 w-3" />
                </Button>
              </>
            )}
            {canEdit && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-destructive hover:text-destructive"
                onClick={() => void handleRemoveLocalMedia("video", videoMedia.originalFilename)}
                title={t("songMedia.removeVideoTooltip")}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      )}

      {/* YOUTUBE URL CONTROLS */}
      {youtubeUrl && (
        <div className="rounded-xl bg-muted/40 dark:bg-white/[0.035] px-3 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant={isYoutubeOverlayActive && mediaOverlay?.playing ? "default" : "outline"}
                  className="h-7 w-7 shrink-0"
                  onClick={handleToggleYoutubeOverlay}
                  title={`${
                    isYoutubeOverlayActive && mediaOverlay?.playing
                      ? t("songMedia.pauseYoutube")
                      : t("songMedia.playYoutube")
                  } (${formatShortcutKeys(shortcuts.toggle_song_video).join("+")})`}
                >
                  {isYoutubeOverlayActive && mediaOverlay?.playing ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-2">
                <span>
                  {isYoutubeOverlayActive && mediaOverlay?.playing
                    ? t("songMedia.pauseYoutube")
                    : t("songMedia.playYoutube")}
                </span>
                <ShortcutKbd combo={shortcuts.toggle_song_video} />
              </TooltipContent>
            </Tooltip>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-medium">
                <Youtube className="h-3.5 w-3.5 text-red-500 shrink-0" />
                <span className="truncate">{youtubeUrl}</span>
              </div>
              <div className="text-[10px] text-muted-foreground truncate flex items-center gap-1.5">
                <span className="truncate">
                  {t("songMedia.youtubeMeta", { target: visorTargetHint })}
                </span>
                {renderOutputBadge()}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={() => {
                if (isYoutubeOverlayActive && mediaOverlay) {
                  updateMediaOverlay({ muted: !mediaOverlay.muted });
                } else {
                  setYoutubeVolume((v) => (v > 0 ? 0 : 1));
                }
              }}
              title={
                (isYoutubeOverlayActive ? mediaOverlay?.muted : youtubeVolume === 0)
                  ? t("songMedia.unmute")
                  : t("songMedia.muteYoutube")
              }
            >
              {(isYoutubeOverlayActive ? mediaOverlay?.muted : youtubeVolume === 0) ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </Button>
            <Slider
              value={[
                isYoutubeOverlayActive && mediaOverlay?.muted
                  ? 0
                  : Math.round((isYoutubeOverlayActive ? (mediaOverlay?.volume ?? youtubeVolume) : youtubeVolume) * 100),
              ]}
              max={100}
              step={1}
              onValueChange={(val) => {
                const v = Math.max(0, Math.min(1, (val[0] ?? 100) / 100));
                setYoutubeVolume(v);
                if (isYoutubeOverlayActive) {
                  updateMediaOverlay({ volume: v, muted: v === 0 });
                }
              }}
              className="w-16"
              aria-label={t("songMedia.youtubeVolumeAria")}
            />
            {isYoutubeOverlayActive && mediaOverlay && (
              <>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  onClick={() =>
                    updateMediaOverlay({ seekVersion: Date.now(), playing: true })
                  }
                  title={t("songMedia.reloadYoutube")}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-7 w-7"
                  onClick={clearMediaOverlay}
                  title={t("songMedia.stopYoutube")}
                >
                  <Square className="h-3 w-3" />
                </Button>
              </>
            )}
            {canEdit && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-destructive hover:text-destructive"
                onClick={() => void handleRemoveYoutube()}
                title={t("songMedia.removeYoutubeTooltip")}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
