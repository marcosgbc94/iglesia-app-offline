import React, { useEffect, useRef } from "react";
import { useT } from "@/i18n";
import type { LiveReactionOverlay } from "@/types/models";

interface LiveReactionCanvasProps {
  reaction: LiveReactionOverlay;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  rotation: number;
  vr: number;
  gravity: number;
  sprite: HTMLCanvasElement | null;
}

const FIREWORK_PALETTES = [
  ["#fde047", "#f59e0b", "#fef08a", "#ffffff"],
  ["#38bdf8", "#818cf8", "#e0f2fe", "#ffffff"],
  ["#fb7185", "#f472b6", "#fde68a", "#ffffff"],
  ["#34d399", "#2dd4bf", "#fef08a", "#ffffff"],
];

const CONFETTI_COLORS = [
  "#facc15",
  "#38bdf8",
  "#fb7185",
  "#34d399",
  "#a78bfa",
  "#fb923c",
  "#ffffff",
];

const HEART_COLORS = ["#fb7185", "#f43f5e", "#f472b6", "#fda4af"];
const SPARKLE_COLORS = ["#fde047", "#facc15", "#fef08a", "#ffffff"];
const BALLOON_COLORS = ["#f43f5e", "#38bdf8", "#facc15", "#a78bfa", "#34d399", "#fb923c"];

// Module-level offscreen sprite cache: pre-renders glows, shapes, emojis and text ONCE
// so the 60fps loop only executes ultra-fast GPU drawImage/fillRect calls (zero shadowBlur/fillText per frame).
const spriteCache = new Map<string, HTMLCanvasElement>();

function getOrCreateSprite(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): HTMLCanvasElement | null {
  const existing = spriteCache.get(key);
  if (existing) return existing;
  if (typeof document === "undefined") return null;
  const off = document.createElement("canvas");
  off.width = width;
  off.height = height;
  const ctx = off.getContext("2d");
  if (!ctx) return null;
  draw(ctx, width, height);
  spriteCache.set(key, off);
  return off;
}

function getDotSprite(color: string): HTMLCanvasElement | null {
  return getOrCreateSprite(`dot:${color}`, 32, 32, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, cx);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.32, color);
    grad.addColorStop(0.7, `${color}66`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
}

function getStarSprite(color: string): HTMLCanvasElement | null {
  return getOrCreateSprite(`star:${color}`, 48, 48, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, cx);
    grad.addColorStop(0, `${color}aa`);
    grad.addColorStop(0.55, `${color}33`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const outer = w * 0.42;
    const inner = outer * 0.26;
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (i * Math.PI) / 4;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  });
}

function getHeartSprite(color: string): HTMLCanvasElement | null {
  return getOrCreateSprite(`heart:${color}`, 56, 56, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, cx);
    grad.addColorStop(0, `${color}66`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const s = w * 0.28;
    ctx.translate(cx, cy - s * 0.35);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.35);
    ctx.bezierCurveTo(s * 0.9, -s * 0.45, s * 1.35, s * 0.55, 0, s * 1.35);
    ctx.bezierCurveTo(-s * 1.35, s * 0.55, -s * 0.9, -s * 0.45, 0, s * 0.35);
    ctx.closePath();
    ctx.fill();
  });
}

function getEmojiSprite(emoji: string): HTMLCanvasElement | null {
  return getOrCreateSprite(`emoji:${emoji}`, 64, 64, (ctx, w, h) => {
    ctx.font = '44px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(emoji, w / 2, h / 2 + 2);
  });
}

function getBalloonSprite(color: string): HTMLCanvasElement | null {
  return getOrCreateSprite(`balloon:${color}`, 64, 96, (ctx, w, h) => {
    const cx = w / 2;
    const cy = 32;
    const rx = 22;
    const ry = 27;

    // Gentle string below knot
    ctx.strokeStyle = "rgba(255,255,255,0.68)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx, cy + ry + 3);
    ctx.quadraticCurveTo(cx + 6, cy + ry + 15, cx - 2, h - 4);
    ctx.stroke();

    // Balloon body
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Knot
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy + ry - 1);
    ctx.lineTo(cx + 4, cy + ry - 1);
    ctx.lineTo(cx, cy + ry + 5);
    ctx.closePath();
    ctx.fill();

    // Glossy highlight
    ctx.fillStyle = "rgba(255,255,255,0.36)";
    ctx.beginPath();
    ctx.ellipse(cx - 7, cy - 9, 5.5, 10, -0.35, 0, Math.PI * 2);
    ctx.fill();
  });
}

function getTextSprite(label: string, color: string): HTMLCanvasElement | null {
  const spriteW = Math.max(220, Math.min(540, Math.ceil(label.length * 26) + 64));
  const spriteH = 74;
  return getOrCreateSprite(`text:${label}:${color}`, spriteW, spriteH, (ctx, w, h) => {
    ctx.font = '800 38px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.strokeText(label, w / 2, h / 2);
    ctx.fillStyle = color;
    ctx.fillText(label, w / 2, h / 2);
  });
}

/**
 * Ultra-lightweight transparent 60fps Canvas overlay for transient celebratory reactions
 * on the External Projector. Uses pre-baked offscreen sprites and capped internal canvas
 * resolution so it runs smoothly even on modest church PCs.
 */
export const LiveReactionCanvas: React.FC<LiveReactionCanvasProps> = React.memo(({ reaction }) => {
  const { t } = useT();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const textLabel =
    reaction.kind === "amen"
      ? t("liveTools.reactionAmenText")
      : reaction.kind === "glory"
        ? t("liveTools.reactionGloryText")
        : reaction.kind === "hallelujah"
          ? t("liveTools.reactionHallelujahText")
          : reaction.kind === "christ_comes"
            ? t("liveTools.reactionChristComesText")
            : reaction.kind === "birthday"
              ? t("liveTools.reactionBirthdayText")
              : undefined;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let rafId = 0;
    // Cap internal canvas resolution to <= 960px wide; CSS scales smoothly via GPU
    // (cuts pixel fillrate by 4x-16x on 1080p/4K/HiDPI displays).
    let width = 960;
    let height = 540;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(320, rect.width || window.innerWidth || 1280);
      const cssH = Math.max(180, rect.height || window.innerHeight || 720);
      const renderScale = Math.min(1, 960 / cssW);
      width = Math.round(cssW * renderScale);
      height = Math.round(cssH * renderScale);
      canvas.width = width;
      canvas.height = height;
    };
    resize();

    const particles: Particle[] = [];
    const startTime = performance.now();
    const duration = reaction.durationMs || 4500;
    let lastTime = startTime;
    let nextBurstAt = 0;
    let burstCount = 0;

    const spawnFireworkBurst = (cx: number, cy: number) => {
      const palette = FIREWORK_PALETTES[burstCount % FIREWORK_PALETTES.length];
      burstCount += 1;
      const count = 34;
      const scale = width / 960;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
        const speed = (95 + Math.random() * 175) * scale;
        const color = palette[i % palette.length];
        const isStar = i % 5 === 0;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: (isStar ? 18 + Math.random() * 10 : 12 + Math.random() * 10) * scale,
          aspect: 1,
          color,
          alpha: 1,
          life: 0,
          maxLife: 1.1 + Math.random() * 0.65,
          rotation: 0,
          vr: 0,
          gravity: 135 * (height / 540),
          sprite: isStar ? getStarSprite(color) : getDotSprite(color),
        });
      }
    };

    const spawnConfettiWave = (count: number) => {
      const scale = width / 960;
      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * width,
          y: -16 - Math.random() * 70,
          vx: (Math.random() - 0.5) * 110 * scale,
          vy: (130 + Math.random() * 170) * (height / 540),
          size: (8 + Math.random() * 7) * scale,
          aspect: 0.6,
          color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
          alpha: 0.95,
          life: 0,
          maxLife: 2.5 + Math.random() * 1.3,
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 7,
          gravity: 45 * (height / 540),
          sprite: null,
        });
      }
    };

    const spawnRisingReaction = (
      mode: "heart" | "star" | "emoji" | "text" | "balloon",
      count: number,
      label?: string
    ) => {
      const scale = width / 960;
      for (let i = 0; i < count; i++) {
        const colors =
          mode === "heart"
            ? HEART_COLORS
            : mode === "balloon"
              ? BALLOON_COLORS
              : SPARKLE_COLORS;
        const color = colors[Math.floor(Math.random() * colors.length)];
        let sprite: HTMLCanvasElement | null = null;
        let size = 24 * scale;
        let aspect = 1;

        if (mode === "heart") {
          sprite = getHeartSprite(color);
          size = (26 + Math.random() * 20) * scale;
        } else if (mode === "star") {
          sprite = getStarSprite(color);
          size = (20 + Math.random() * 18) * scale;
        } else if (mode === "balloon") {
          sprite = getBalloonSprite(color);
          size = (34 + Math.random() * 20) * scale;
          aspect = 96 / 64;
        } else if (mode === "emoji" && label) {
          sprite = getEmojiSprite(label);
          size = (34 + Math.random() * 18) * scale;
        } else if (mode === "text" && label) {
          sprite = getTextSprite(label, color);
          const sw = sprite ? sprite.width : 220;
          const sh = sprite ? sprite.height : 74;
          const heightPx = (38 + Math.random() * 16) * scale;
          aspect = sh / sw;
          size = heightPx / aspect;
        }

        particles.push({
          x: width * (mode === "text" ? 0.18 + Math.random() * 0.64 : 0.1 + Math.random() * 0.8),
          y: height + 18 + Math.random() * 85,
          vx: (Math.random() - 0.5) * (mode === "text" ? 42 : 60) * scale,
          vy: -(130 + Math.random() * 135) * (height / 540),
          size,
          aspect,
          color,
          alpha: 0.96,
          life: 0,
          maxLife: 2.2 + Math.random() * 1.1,
          rotation: mode === "star" ? 0 : (Math.random() - 0.5) * (mode === "text" ? 0.16 : 0.3),
          vr: mode === "star" ? 0 : (Math.random() - 0.5) * (mode === "text" ? 0.22 : 0.5),
          gravity: -10 * (height / 540),
          sprite,
        });
      }
    };

    const isTextSparkleReaction =
      reaction.kind === "amen" ||
      reaction.kind === "glory" ||
      reaction.kind === "hallelujah" ||
      reaction.kind === "christ_comes";

    // Initial burst immediately on trigger
    if (reaction.kind === "fireworks") {
      spawnFireworkBurst(width * 0.28, height * 0.34);
      spawnFireworkBurst(width * 0.72, height * 0.3);
      nextBurstAt = 680;
    } else if (reaction.kind === "confetti") {
      spawnConfettiWave(65);
      nextBurstAt = 920;
    } else if (reaction.kind === "hearts") {
      spawnRisingReaction("heart", 18);
      nextBurstAt = 820;
    } else if (reaction.kind === "sparkles") {
      spawnRisingReaction("star", 28);
      nextBurstAt = 780;
    } else if (reaction.kind === "birthday" && textLabel) {
      spawnRisingReaction("balloon", 14);
      spawnConfettiWave(55);
      spawnRisingReaction("text", 4, textLabel);
      nextBurstAt = 950;
    } else if (isTextSparkleReaction && textLabel) {
      spawnRisingReaction("text", 5, textLabel);
      spawnRisingReaction("star", 20);
      nextBurstAt = 980;
    } else if (reaction.kind === "applause") {
      spawnRisingReaction("emoji", 14, "👏");
      spawnRisingReaction("star", 14);
      nextBurstAt = 920;
    }

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (elapsed >= duration) {
        ctx.clearRect(0, 0, width, height);
        return;
      }

      const spawnCutoff = Math.max(duration * 0.68, duration - 1600);
      if (elapsed >= nextBurstAt && elapsed < spawnCutoff) {
        if (reaction.kind === "fireworks") {
          spawnFireworkBurst(
            width * (0.2 + Math.random() * 0.6),
            height * (0.22 + Math.random() * 0.34)
          );
          nextBurstAt = elapsed + 650;
        } else if (reaction.kind === "confetti") {
          spawnConfettiWave(36);
          nextBurstAt = elapsed + 960;
        } else if (reaction.kind === "hearts") {
          spawnRisingReaction("heart", 12);
          nextBurstAt = elapsed + 860;
        } else if (reaction.kind === "sparkles") {
          spawnRisingReaction("star", 18);
          nextBurstAt = elapsed + 820;
        } else if (reaction.kind === "birthday" && textLabel) {
          spawnRisingReaction("balloon", 8);
          spawnConfettiWave(30);
          spawnRisingReaction("text", 3, textLabel);
          nextBurstAt = elapsed + 1000;
        } else if (isTextSparkleReaction && textLabel) {
          spawnRisingReaction("text", 3, textLabel);
          spawnRisingReaction("star", 14);
          nextBurstAt = elapsed + 1040;
        } else if (reaction.kind === "applause") {
          spawnRisingReaction("emoji", 8, "👏");
          spawnRisingReaction("star", 10);
          nextBurstAt = elapsed + 960;
        }
      }

      const globalFade =
        elapsed > duration - 750 ? Math.max(0, (duration - elapsed) / 750) : 1;

      ctx.clearRect(0, 0, width, height);

      const isFireworks = reaction.kind === "fireworks";
      const drag = isFireworks ? Math.pow(0.985, dt * 60) : 1;

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          // O(1) swap-and-pop removal
          const last = particles.length - 1;
          if (i !== last) particles[i] = particles[last];
          particles.pop();
          continue;
        }

        p.vy += p.gravity * dt;
        if (isFireworks) {
          p.vx *= drag;
          p.vy *= drag;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.vr * dt;

        const lifeRatio = 1 - p.life / p.maxLife;
        const alpha = p.alpha * lifeRatio * globalFade;
        if (alpha <= 0.02) continue;

        ctx.globalAlpha = alpha > 1 ? 1 : alpha;

        if (p.sprite) {
          const drawW = p.size;
          const drawH = p.size * p.aspect;
          if (p.rotation === 0) {
            // Fastest path: zero transform/save/restore
            ctx.drawImage(p.sprite, p.x - drawW * 0.5, p.y - drawH * 0.5, drawW, drawH);
          } else {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);
            ctx.drawImage(p.sprite, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
            ctx.restore();
          }
        } else {
          // Confetti rectangle
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          const w = p.size;
          const h = p.size * p.aspect;
          ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
          ctx.restore();
        }
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [reaction.id, reaction.kind, reaction.durationMs, textLabel]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-[45] w-full h-full will-change-transform"
    />
  );
});
LiveReactionCanvas.displayName = "LiveReactionCanvas";
