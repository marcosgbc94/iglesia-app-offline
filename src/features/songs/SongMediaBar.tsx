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
          Salida de audio actual: {audioOutputInfo.name} (clic para actualizar)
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
            .catch((err) => showErrorDialog("No se pudo reproducir el audio", String(err)));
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
      }
    };
    window.addEventListener("himnario:song-audio-cmd", onAudioCmd);
    return () => window.removeEventListener("himnario:song-audio-cmd", onAudioCmd);
  }, [audioSrc]);

  const hasLocalVideoReady = Boolean(videoMedia && videoSrc);
  const videoKind: "video" | "youtube" | null = hasLocalVideoReady
    ? "video"
    : youtubeUrl
      ? "youtube"
      : null;
  const videoLabel = hasLocalVideoReady
    ? videoMedia!.originalFilename
    : youtubeUrl ?? "";
  const isThisSongVideoOverlay = Boolean(
    videoKind && mediaOverlay?.songUuid === song.uuid && mediaOverlay.kind === videoKind
  );

  // Publish compact video/YouTube state to bottom live bar (only when this song has video/YouTube)
  useEffect(() => {
    const setSongVideoState = useProjectionStore.getState().setSongVideoState;
    if (!videoKind) {
      if (useProjectionStore.getState().songVideoState?.songUuid === song.uuid) {
        setSongVideoState(null);
      }
      return;
    }
    setSongVideoState({
      songUuid: song.uuid,
      kind: videoKind,
      label: videoLabel,
      active: isThisSongVideoOverlay,
      playing: isThisSongVideoOverlay ? Boolean(mediaOverlay?.playing) : false,
      muted: isThisSongVideoOverlay ? Boolean(mediaOverlay?.muted) : false,
    });
  }, [
    song.uuid,
    videoKind,
    videoLabel,
    isThisSongVideoOverlay,
    mediaOverlay?.playing,
    mediaOverlay?.muted,
  ]);

  // Listen for independent video/YouTube transport commands from the bottom live bar pill
  useEffect(() => {
    const onVideoCmd = (e: Event) => {
      const action = (e as CustomEvent<string>).detail;
      if (!videoKind) return;
      const st = useProjectionStore.getState();
      const activeOv =
        st.mediaOverlay?.songUuid === song.uuid && st.mediaOverlay.kind === videoKind
          ? st.mediaOverlay
          : null;

      if (action === "toggle_play") {
        if (activeOv) {
          st.updateMediaOverlay({ playing: !activeOv.playing });
        } else {
          st.setMediaOverlay({
            songUuid: song.uuid,
            kind: videoKind,
            url: videoKind === "video" ? videoSrc! : youtubeUrl!,
            label: videoLabel,
            playing: true,
            muted: false,
            volume: videoKind === "video" ? videoVolume : youtubeVolume,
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
  }, [song.uuid, videoKind, videoSrc, youtubeUrl, videoLabel, videoVolume, youtubeVolume]);

  if (!audioMedia && !videoMedia && !youtubeUrl) {
    return null;
  }

  const isVideoOverlayActive =
    mediaOverlay?.songUuid === song.uuid && mediaOverlay.kind === "video";
  const isYoutubeOverlayActive =
    mediaOverlay?.songUuid === song.uuid && mediaOverlay.kind === "youtube";

  const visorTargetHint = projectorOpen
    ? playMediaOnAllVisors
      ? "Todos los visores"
      : "Solo visores externos"
    : "Visor interno";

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
        .catch((err) => showErrorDialog("No se pudo reproducir el audio", String(err)));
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
      title: `¿Quitar ${mediaType === "audio" ? "audio" : "video"} vinculado?`,
      description: `Se desvinculará "${filename}" de "${song.title}".`,
      confirmLabel: "Quitar",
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
      notifySuccess("Archivo quitado", `"${filename}" fue desvinculado de la canción.`);
    } catch (err) {
      showErrorDialog("No se pudo quitar el archivo", String(err));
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
      title: "¿Quitar enlace de YouTube?",
      description: `Se eliminará la URL de video vinculada a "${song.title}".`,
      confirmLabel: "Quitar",
      variant: "destructive",
    });
    if (!ok) return;
    try {
      if (isYoutubeOverlayActive) clearMediaOverlay();
      const updated = await api.setSongVideoUrl(song.uuid, null);
      onSongUpdated(updated);
      notifySuccess("Enlace eliminado", "La URL de YouTube fue desvinculada.");
    } catch (err) {
      showErrorDialog("No se pudo quitar la URL", String(err));
    }
  };

  return (
    <div className="px-3.5 pt-2.5 space-y-2 shrink-0">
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
        <div className="rounded-lg border border-border/80 bg-muted/35 px-3 py-2 flex items-center gap-2.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant={audioPlaying ? "default" : "outline"}
                className="h-7 w-7 shrink-0"
                onClick={toggleAudioPlay}
                title={`${audioPlaying ? "Pausar audio" : "Reproducir audio de fondo"} (${formatShortcutKeys(shortcuts.toggle_song_audio).join("+")})`}
              >
                {audioPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </Button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>{audioPlaying ? "Pausar audio" : "Reproducir audio de fondo"}</span>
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
              title={audioMuted ? "Activar sonido" : "Silenciar audio"}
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
              aria-label="Volumen de audio"
            />
            {canEdit && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-destructive hover:text-destructive"
                onClick={() => void handleRemoveLocalMedia("audio", audioMedia.originalFilename)}
                title="Quitar audio"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      )}

      {/* LOCAL VIDEO CONTROLS */}
      {videoMedia && (
        <div className="rounded-lg border border-border/80 bg-muted/35 px-3 py-2 flex items-center justify-between gap-2">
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
                      ? "Pausar video"
                      : "Reproducir video en visor"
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
                    ? "Pausar video"
                    : "Reproducir video en visor"}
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
                <span className="truncate">Video local • {visorTargetHint}</span>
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
                  ? "Activar sonido"
                  : "Silenciar video"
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
              aria-label="Volumen de video"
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
                  title="Reiniciar video"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-7 w-7"
                  onClick={clearMediaOverlay}
                  title="Detener video y volver a diapositivas"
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
                title="Quitar video"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      )}

      {/* YOUTUBE URL CONTROLS */}
      {youtubeUrl && (
        <div className="rounded-lg border border-border/80 bg-muted/35 px-3 py-2 flex items-center justify-between gap-2">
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
                      ? "Pausar YouTube"
                      : "Reproducir YouTube en visor"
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
                    ? "Pausar YouTube"
                    : "Reproducir YouTube en visor"}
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
                <span className="truncate">YouTube • {visorTargetHint}</span>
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
                  ? "Activar sonido"
                  : "Silenciar YouTube"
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
              aria-label="Volumen de YouTube"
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
                  title="Recargar / reiniciar YouTube"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-7 w-7"
                  onClick={clearMediaOverlay}
                  title="Cerrar YouTube y volver a diapositivas"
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
                title="Quitar enlace de YouTube"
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
