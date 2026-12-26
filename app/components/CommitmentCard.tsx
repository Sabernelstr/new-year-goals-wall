"use client";

import { useEffect, useRef, useState } from "react";
import { MONTHS, type Goal } from "../../lib/types";

export type CardStyle = "editorial" | "midnight" | "poster" | "mono";

const STYLES: { id: CardStyle; name: string; desc: string; swatch: React.CSSProperties }[] = [
  {
    id: "editorial",
    name: "Editorial Ledger",
    desc: "Ivory serif, gold pin",
    swatch: { background: "#f7f2e7", boxShadow: "inset 0 0 0 1px #c9b992" },
  },
  {
    id: "midnight",
    name: "Midnight Pine",
    desc: "Deep pine, cream, gold rule",
    swatch: { background: "#10241d", boxShadow: "inset 0 -3px 0 #c99a2e" },
  },
  {
    id: "poster",
    name: "Bold Poster",
    desc: "Vermilion, oversized type",
    swatch: { background: "#d93a1e" },
  },
  {
    id: "mono",
    name: "Minimal Mono",
    desc: "Black, white, Swiss frame",
    swatch: { background: "#ffffff", boxShadow: "inset 0 0 0 2px #111111" },
  },
];

const STYLE_KEY = "goals-wall-card-style";

function siteUrl(): string {
  if (typeof window !== "undefined") return window.location.origin;
  return process.env.NEXT_PUBLIC_SITE_URL ?? "";
}

export function shareText(goal: Goal): string {
  const url = siteUrl();
  return `My one goal for 2027, said out loud: "${goal.goal}" Cheer me on, then pin yours on the New Year Goals Wall.${url ? ` ${url}` : ""}`;
}

/* ---------- canvas rendering, 1080x1350 ---------- */

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Fit text into a box by shrinking the font. Never truncates. */
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxHeight: number,
  startSize: number,
  font: (size: number) => string,
  lineHeightRatio = 1.28
): { size: number; lines: string[]; lineHeight: number } {
  let size = startSize;
  while (size > 26) {
    ctx.font = font(size);
    const lines = wrapText(ctx, text, maxWidth);
    const lineHeight = size * lineHeightRatio;
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (lines.length * lineHeight <= maxHeight && widest <= maxWidth) {
      return { size, lines, lineHeight };
    }
    size -= 4;
  }
  ctx.font = font(size);
  return { size, lines: wrapText(ctx, text, maxWidth), lineHeight: size * lineHeightRatio };
}

function drawPin(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r);
  grad.addColorStop(0, "#f3d98b");
  grad.addColorStop(0.62, "#c99a2e");
  grad.addColorStop(1, "#8a6408");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

async function renderCardPng(goal: Goal, style: CardStyle): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  try {
    await document.fonts.ready;
  } catch {
    /* fallbacks still render */
  }
  const url = siteUrl().replace(/^https?:\/\//, "");
  const meta = goal.deadlineMonth
    ? `${goal.category} · By ${MONTHS[goal.deadlineMonth - 1]} 2027`
    : goal.category;

  if (style === "editorial") {
    ctx.fillStyle = "#f7f2e7";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#c9b992";
    ctx.lineWidth = 2;
    ctx.strokeRect(44, 44, W - 88, H - 88);
    ctx.textAlign = "center";
    drawPin(ctx, W / 2, 150, 30);
    ctx.fillStyle = "#8a6408";
    ctx.font = "700 34px Archivo, sans-serif";
    ctx.fillText("M Y   O N E   G O A L   F O R   2 0 2 7", W / 2, 258);
    ctx.fillStyle = "#17352b";
    const fit = fitText(ctx, goal.goal, W - 260, 520, 96, (s) => `500 ${s}px Newsreader, Georgia, serif`);
    ctx.font = `500 ${fit.size}px Newsreader, Georgia, serif`;
    let y = 400;
    for (const line of fit.lines) {
      ctx.fillText(line, W / 2, y);
      y += fit.lineHeight;
    }
    ctx.fillStyle = "#c9b992";
    ctx.fillRect(W / 2 - 90, y + 26, 180, 2);
    ctx.fillStyle = "#17352b";
    const nameFit = fitText(ctx, goal.name, W - 300, 90, 56, (s) => `italic 500 ${s}px Newsreader, Georgia, serif`);
    ctx.font = `italic 500 ${nameFit.size}px Newsreader, Georgia, serif`;
    ctx.fillText(nameFit.lines.join(" "), W / 2, y + 128);
    ctx.fillStyle = "#55695e";
    ctx.font = "600 32px Archivo, sans-serif";
    ctx.fillText(meta.toUpperCase(), W / 2, y + 196);
    ctx.font = "italic 500 38px Newsreader, Georgia, serif";
    ctx.fillText("New Year Goals Wall", W / 2, H - 150);
    ctx.font = "400 30px Archivo, sans-serif";
    ctx.fillText(url, W / 2, H - 96);
  } else if (style === "midnight") {
    ctx.fillStyle = "#10241d";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.fillStyle = "#e3b94e";
    ctx.font = "700 34px Archivo, sans-serif";
    ctx.fillText("M Y   O N E   G O A L   F O R   2 0 2 7", W / 2, 190);
    ctx.fillStyle = "#f0e8d5";
    const fit = fitText(ctx, goal.goal, W - 240, 540, 98, (s) => `500 ${s}px Newsreader, Georgia, serif`);
    ctx.font = `500 ${fit.size}px Newsreader, Georgia, serif`;
    let y = 360;
    for (const line of fit.lines) {
      ctx.fillText(line, W / 2, y);
      y += fit.lineHeight;
    }
    ctx.fillStyle = "#c99a2e";
    ctx.fillRect(W / 2 - 110, y + 30, 220, 5);
    ctx.fillStyle = "#f0e8d5";
    const nameFit = fitText(ctx, goal.name, W - 300, 90, 56, (s) => `italic 500 ${s}px Newsreader, Georgia, serif`);
    ctx.font = `italic 500 ${nameFit.size}px Newsreader, Georgia, serif`;
    ctx.fillText(nameFit.lines.join(" "), W / 2, y + 140);
    ctx.fillStyle = "#a9bcae";
    ctx.font = "600 32px Archivo, sans-serif";
    ctx.fillText(meta.toUpperCase(), W / 2, y + 208);
    ctx.font = "italic 500 38px Newsreader, Georgia, serif";
    ctx.fillText("New Year Goals Wall", W / 2, H - 150);
    ctx.font = "400 30px Archivo, sans-serif";
    ctx.fillText(url, W / 2, H - 96);
  } else if (style === "poster") {
    ctx.fillStyle = "#d93a1e";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255,246,234,0.16)";
    ctx.font = "700 430px Archivo, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("2027", W - 30, H - 130);
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffe3c2";
    ctx.font = "700 36px Archivo, sans-serif";
    ctx.fillText("MY ONE GOAL FOR 2027", 84, 150);
    ctx.fillStyle = "#fff6ea";
    const fit = fitText(ctx, goal.goal.toUpperCase(), W - 168, 620, 118, (s) => `700 ${s}px Archivo, sans-serif`, 1.14);
    ctx.font = `700 ${fit.size}px Archivo, sans-serif`;
    let y = 300;
    for (const line of fit.lines) {
      ctx.fillText(line, 84, y);
      y += fit.lineHeight;
    }
    const nameFit = fitText(ctx, goal.name, W - 300, 80, 52, (s) => `700 ${s}px Archivo, sans-serif`);
    ctx.font = `700 ${nameFit.size}px Archivo, sans-serif`;
    ctx.fillText(nameFit.lines.join(" "), 84, y + 70);
    ctx.fillStyle = "#ffe3c2";
    ctx.font = "600 32px Archivo, sans-serif";
    ctx.fillText(meta.toUpperCase(), 84, y + 132);
    ctx.font = "600 34px Archivo, sans-serif";
    ctx.fillText("New Year Goals Wall", 84, H - 150);
    ctx.font = "400 30px Archivo, sans-serif";
    ctx.fillText(url, 84, H - 96);
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = 5;
    ctx.strokeRect(40, 40, W - 80, H - 80);
    ctx.textAlign = "left";
    ctx.fillStyle = "#111111";
    ctx.font = "600 34px 'IBM Plex Mono', monospace";
    ctx.fillText("MY ONE GOAL / 2027", 96, 160);
    const fit = fitText(ctx, goal.goal, W - 220, 560, 84, (s) => `500 ${s}px 'IBM Plex Mono', monospace`, 1.42);
    ctx.font = `500 ${fit.size}px 'IBM Plex Mono', monospace`;
    let y = 320;
    for (const line of fit.lines) {
      ctx.fillText(line, 96, y);
      y += fit.lineHeight;
    }
    const nameFit = fitText(ctx, goal.name, W - 300, 80, 46, (s) => `500 ${s}px 'IBM Plex Mono', monospace`);
    ctx.font = `500 ${nameFit.size}px 'IBM Plex Mono', monospace`;
    ctx.fillText(nameFit.lines.join(" "), 96, y + 80);
    ctx.fillStyle = "#444444";
    ctx.font = "400 32px 'IBM Plex Mono', monospace";
    ctx.fillText(meta.toUpperCase(), 96, y + 144);
    ctx.fillStyle = "#111111";
    ctx.font = "600 34px 'IBM Plex Mono', monospace";
    ctx.fillText("New Year Goals Wall", 96, H - 150);
    ctx.font = "400 30px 'IBM Plex Mono', monospace";
    ctx.fillText(url, 96, H - 96);
  }

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Card render failed"))), "image/png")
  );
}

/* ---------- modal ---------- */

/** Preview goal size tiers so long goals never clip the 4:5 preview. */
function previewGoalSize(length: number, style: CardStyle): number {
  const base = style === "poster" ? 34 : style === "mono" ? 25 : 30;
  if (length <= 42) return base;
  if (length <= 70) return Math.round(base * 0.85);
  if (length <= 105) return Math.round(base * 0.72);
  if (length <= 135) return Math.round(base * 0.62);
  return Math.round(base * 0.55);
}

export default function CommitmentCard({
  goal,
  onClose,
}: {
  goal: Goal;
  onClose: () => void;
}) {
  const [style, setStyle] = useState<CardStyle>(() => {
    if (typeof window === "undefined") return "editorial";
    const saved = window.localStorage.getItem(STYLE_KEY);
    return STYLES.some((s) => s.id === saved) ? (saved as CardStyle) : "editorial";
  });
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  function pickStyle(next: CardStyle) {
    setStyle(next);
    try {
      window.localStorage.setItem(STYLE_KEY, next);
    } catch {
      /* private mode */
    }
  }

  async function download() {
    setBusy(true);
    try {
      const blob = await renderCardPng(goal, style);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `my-2027-goal-${style}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      setStatus("Card downloaded. Post it where your people will hold you to it.");
    } catch {
      setStatus("Download failed in this browser. Try the share button instead.");
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    setBusy(true);
    const text = shareText(goal);
    try {
      const blob = await renderCardPng(goal, style);
      const file = new File([blob], `my-2027-goal-${style}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text, title: "My one goal for 2027" });
        setStatus("Shared. Now the wall is watching.");
      } else if (navigator.share) {
        await navigator.share({ text, title: "My one goal for 2027", url: siteUrl() });
        setStatus("Shared. Now the wall is watching.");
      } else {
        await navigator.clipboard.writeText(text);
        setStatus("Share text copied. Paste it anywhere, and download the card to go with it.");
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        try {
          await navigator.clipboard.writeText(text);
          setStatus("Share text copied instead. Paste it anywhere.");
        } catch {
          setStatus("Sharing is not available here. Download the card instead.");
        }
      }
    } finally {
      setBusy(false);
    }
  }

  const meta = goal.deadlineMonth
    ? `${goal.category} · By ${MONTHS[goal.deadlineMonth - 1]} 2027`
    : goal.category;
  const url = siteUrl().replace(/^https?:\/\//, "");

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="card-modal-title"
        ref={dialogRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id="card-modal-title">Your commitment card</h2>
          <button className="modal-close" onClick={onClose} ref={closeRef} aria-label="Close card">
            ×
          </button>
        </div>
        <p className="modal-sub">
          Pick a style, then share it. A goal said out loud is harder to quietly drop.
        </p>

        <div className="style-picker" role="group" aria-label="Card style">
          {STYLES.map((s) => (
            <button
              key={s.id}
              className="style-option"
              aria-pressed={style === s.id}
              onClick={() => pickStyle(s.id)}
            >
              <span className="style-swatch" style={s.swatch} aria-hidden="true" />
              <span className="style-name">{s.name}</span>
              <span className="style-desc">{s.desc}</span>
            </button>
          ))}
        </div>

        <div className="card-preview-wrap">
          <div className={`card-preview cp-${style}`} aria-label={`Card preview, ${style} style`}>
            {style === "editorial" && <span className="pin-dot" aria-hidden="true" />}
            {style === "poster" && (
              <span className="cp-ghost" aria-hidden="true">
                2027
              </span>
            )}
            <span className="cp-eyebrow">
              {style === "mono" ? "My one goal / 2027" : "My one goal for 2027"}
            </span>
            <p className="cp-goal" style={{ fontSize: previewGoalSize(goal.goal.length, style) }}>
              {style === "poster" ? goal.goal.toUpperCase() : goal.goal}
            </p>
            {(style === "editorial" || style === "midnight") && <span className="cp-rule" aria-hidden="true" />}
            <span className="cp-name">{goal.name}</span>
            <span className="cp-meta">{meta}</span>
            <span className="cp-footer">
              New Year Goals Wall
              <br />
              <span className="cp-url">{url}</span>
            </span>
          </div>
        </div>

        <div className="modal-actions">
          <button className="btn-primary" onClick={share} disabled={busy}>
            Share card
          </button>
          <button className="btn-ghost" onClick={download} disabled={busy}>
            Download PNG
          </button>
        </div>
        <p className="modal-status" role="status" aria-live="polite">
          {status}
        </p>
      </div>
    </div>
  );
}
