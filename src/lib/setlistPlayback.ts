import { api } from "@/lib/tauriApi";
import { tCurrent } from "@/i18n";
import { formatSongTitle } from "@/lib/utils";
import {
  applySlideLineFormatting,
  buildBibleVerseSlides,
  buildSongSlideSequence,
} from "@/lib/slides";
import { resolveModuleStyle } from "@/lib/visorStyles";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { showErrorDialog } from "@/stores/useNotificationStore";
import type { BibleVersion, PresentationSlide, SetlistItem } from "@/types/models";

interface ProjectSetlistItemOptions {
  startAtEnd?: boolean;
  openProjector?: boolean;
  bibles?: BibleVersion[];
}

const SETLIST_BIBLE_READING_ID = "setlist-live-reading";

let openingProjectorPromise: Promise<void> | null = null;

/**
 * Opens the external projector window if it is not already open,
 * syncs display status, and broadcasts the current projection state.
 * Serialized so rapid or concurrent clicks can never spawn a duplicate window.
 */
export async function openExternalProjectorIfClosed(): Promise<void> {
  if (openingProjectorPromise) return openingProjectorPromise;
  openingProjectorPromise = (async () => {
    const { preferences, projectorOpen, stageOpen } = useProjectionStore.getState();
    try {
      const [actualProj, actualStage] = await api
        .getDisplayWindowsStatus()
        .catch(() => [projectorOpen, stageOpen] as [boolean, boolean]);
      if (!actualProj) {
        await api.openProjectorWindow(preferences.projectorMonitor, true);
        useProjectionStore.getState().setDisplayStatus(true, actualStage);
        window.setTimeout(() => useProjectionStore.getState().broadcastNow(), 350);
      }
    } catch (err) {
      showErrorDialog(tCurrent("setlistsExtra.cannotOpenProjector"), String(err));
    } finally {
      openingProjectorPromise = null;
    }
  })();
  return openingProjectorPromise;
}

/**
 * Projects a single item within a setlist (or quick queue) and registers continuous
 * next/prev item transitions in `useProjectionStore`, so advancing past the last slide
 * of one item automatically moves to the first slide of the next item (and vice versa).
 */
export async function projectSetlistSequenceItem(
  setlistUuid: string,
  setlistName: string,
  items: SetlistItem[],
  itemIndex: number,
  options: ProjectSetlistItemOptions = {}
): Promise<void> {
  const item = items[itemIndex];
  if (!item) return;

  const proj = useProjectionStore.getState();
  const app = useAppStore.getState();
  const { preferences, maxCharsPerLine, maxLinesPerSlide, projectorOpen, stageOpen } = proj;
  const startAtEnd = options.startAtEnd ?? false;
  const openProjector = options.openProjector ?? true;

  const registerContext = () => {
    useProjectionStore.getState().setSetlistPlayback({
      setlistUuid,
      setlistName,
      items,
      activeIndex: itemIndex,
      onNavigateItem: (nextIndex, atEnd = false) => {
        const currentItems = useProjectionStore.getState().setlistPlayback?.items ?? items;
        return projectSetlistSequenceItem(setlistUuid, setlistName, currentItems, nextIndex, {
          startAtEnd: atEnd,
          openProjector: false,
          bibles: options.bibles,
        });
      },
    });
  };

  const ensureExternalProjectorOpen = async () => {
    if (!openProjector) return;
    try {
      const [actualProj, actualStage] = await api
        .getDisplayWindowsStatus()
        .catch(() => [projectorOpen, stageOpen] as [boolean, boolean]);
      if (!actualProj) {
        await api.openProjectorWindow(preferences.projectorMonitor, true);
        useProjectionStore.getState().setDisplayStatus(true, actualStage);
        window.setTimeout(() => useProjectionStore.getState().broadcastNow(), 350);
      }
    } catch (err) {
      showErrorDialog(tCurrent("setlistsExtra.cannotOpenProjector"), String(err));
    }
  };

  try {
    if (item.itemType === "song" && item.songUuid) {
      const song = await api.getSong(item.songUuid);
      const rawSlides = buildSongSlideSequence(song, app.church?.ccliNumber);
      const hymnalStyle = resolveModuleStyle(preferences, "hymnal", "projector");
      const formatted = applySlideLineFormatting(rawSlides, {
        enforceMaxCharsPerLine: hymnalStyle.enforceMaxCharsPerLine,
        maxCharsPerLine,
        splitLongSlides: hymnalStyle.splitLongSlides,
        maxLinesPerSlide,
      });
      app.setSelectedSongUuid(song.uuid);
      registerContext();
      useProjectionStore.getState().projectSlides(
        "song",
        formatted,
        startAtEnd ? Math.max(0, formatted.length - 1) : 0,
        {
          songUuid: song.uuid,
          songTitle: formatSongTitle(song.title),
          songTone: song.toneName,
          songTypeColor: song.songTypeColor ?? null,
          songIsMix: song.isMix,
          transposeSemitones: item.transposeSemitones,
          preserveSetlistPlayback: true,
        }
      );
      await ensureExternalProjectorOpen();
    } else if (
      item.itemType === "bible" &&
      item.bibleCode &&
      item.bibleBookIndex != null &&
      item.bibleChapter != null
    ) {
      const hasReusableSlot = app.bibleReadings.some((r) => r.id === SETLIST_BIBLE_READING_ID);
      if (!hasReusableSlot) {
        let maxOpenReadings = 8;
        try {
          const params = await api.listSystemParameters();
          const limitParam = params.find((p) => p.key === "max_lecturas_biblia_abiertas");
          const parsed = Number(limitParam?.value);
          if (Number.isFinite(parsed) && parsed >= 1) {
            maxOpenReadings = Math.floor(parsed);
          }
        } catch {
          // fallback to default 8
        }
        if (app.bibleReadings.length >= maxOpenReadings) {
          showErrorDialog(
            tCurrent("setlistsExtra.bibleReadingsFullTitle"),
            tCurrent("setlistsExtra.bibleReadingsFullDesc", { max: maxOpenReadings })
          );
          return;
        }
      }

      const [verses, bibleList] = await Promise.all([
        api.getBibleChapter(item.bibleCode, item.bibleBookIndex, item.bibleChapter),
        options.bibles && options.bibles.length > 0
          ? Promise.resolve(options.bibles)
          : api.listBibles(false).catch(() => [] as BibleVersion[]),
      ]);
      const version = bibleList.find((b) => b.code === item.bibleCode);
      const bibleStyle = resolveModuleStyle(preferences, "bible", "projector");
      const startV = item.bibleVerseStart ?? 1;
      const endV = item.bibleVerseEnd ?? (item.bibleVerseStart ?? verses.length);
      const selectedVerses = verses.filter((v) => v.verse >= startV && v.verse <= endV);
      const versesToUse = selectedVerses.length > 0 ? selectedVerses : verses;

      app.openBibleReading({
        id: SETLIST_BIBLE_READING_ID,
        label: item.songTitle,
        bibleCode: item.bibleCode,
        bookIndex: item.bibleBookIndex,
        bookName: item.bibleBookName ?? null,
        chapter: item.bibleChapter,
        selectedVerse: startV,
      });

      const built: PresentationSlide[] = [];
      let prevSectionTitle: string | null = null;
      for (const v of versesToUse) {
        const isSectionStart =
          Boolean(v.sectionTitle) && v.sectionTitle !== prevSectionTitle;
        prevSectionTitle = v.sectionTitle ?? prevSectionTitle;
        const vSlides = buildBibleVerseSlides(
          v,
          version?.name || item.bibleCode,
          "scroll_sync",
          bibleStyle.fontSize,
          version?.attribution,
          version?.copyrightNotice,
          version?.isPublicDomain ?? true,
          isSectionStart
        );
        built.push(...vSlides);
      }

      const formatted = applySlideLineFormatting(built, {
        enforceMaxCharsPerLine: bibleStyle.enforceMaxCharsPerLine,
        maxCharsPerLine,
        splitLongSlides: bibleStyle.splitLongSlides,
        maxLinesPerSlide,
      });
      registerContext();
      useProjectionStore.getState().projectSlides(
        "bible",
        formatted,
        startAtEnd ? Math.max(0, formatted.length - 1) : 0,
        {
          songTitle: item.songTitle,
          songTone: null,
          bibleColor: version?.color ?? null,
          preserveSetlistPlayback: true,
        }
      );
      await ensureExternalProjectorOpen();
    } else if (item.itemType === "alert") {
      if (item.alertUuid) {
        app.setSelectedAlertUuid(item.alertUuid);
      }
      const alertStyle = resolveModuleStyle(preferences, "alerts", "projector");
      const body = (item.alertBody ?? "").trim();
      const rawSlides: PresentationSlide[] = [
        {
          id: `setlist-alert-${item.uuid}`,
          kind: "alert",
          title: item.songTitle,
          text: body || item.songTitle,
        },
      ];
      const formatted = applySlideLineFormatting(rawSlides, {
        enforceMaxCharsPerLine: alertStyle.enforceMaxCharsPerLine,
        maxCharsPerLine,
        splitLongSlides: alertStyle.splitLongSlides,
        maxLinesPerSlide,
      });
      registerContext();
      useProjectionStore.getState().projectSlides(
        "alert",
        formatted,
        startAtEnd ? Math.max(0, formatted.length - 1) : 0,
        {
          songTitle: item.songTitle,
          songTone: null,
          preserveSetlistPlayback: true,
        }
      );
      await ensureExternalProjectorOpen();
    }
  } catch (err) {
    showErrorDialog(tCurrent("setlistsExtra.cannotProjectItem"), String(err));
  }
}
