"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";

/* ----------------------------------------------------------------- types */

export interface Track {
  id: string;
  uri: string;
  title: string;
  artist: string;
  cover: string;
  durationMs: number;
}
// Base playlist entry — no cover art yet (that's fetched lazily per-track,
// see useTrackDetails, to avoid scraping details for all 100 tracks upfront).
interface PlaylistTrackMeta {
  id: string;
  uri: string;
  title: string;
  artist: string;
  durationMs: number;
}
export type LoopMode = "off" | "all" | "one";
export type Direction = "next" | "prev" | null;

interface Layer {
  id: number;
  track: Track;
  dir: Direction;
}

/* ------------------------------------------------------------- useRafLoop */

function useRafLoop(cb: (now: number, dt: number) => void) {
  const cbRef = useRef(cb);
  cbRef.current = cb;
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = now - last;
      last = now;
      cbRef.current(now, dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
}

/* -------------------------------------------------- useTransitionSound */
// A tiny synthesized "blip" played on track change. Independent of the
// actual song audio (which we can't tap into — see note near useSpotifyPlayer).

type AudioCtor = typeof AudioContext;

function useTransitionSound() {
  const ctxRef = useRef<AudioContext | null>(null);
  useEffect(() => {
    return () => {
      ctxRef.current?.close().catch(() => {});
      ctxRef.current = null;
    };
  }, []);
  return useCallback((bassEnergy = 0.5) => {
    try {
      if (!ctxRef.current) {
        const Ctor: AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: AudioCtor })
            .webkitAudioContext;
        if (!Ctor) return;
        ctxRef.current = new Ctor();
      }
      const ctx = ctxRef.current;
      if (ctx.state === "suspended") ctx.resume();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startFreq = 440 + bassEnergy * 440;
      const endFreq = startFreq * (2 / 3);
      osc.type = "triangle";
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.09);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.06, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    } catch {
      /* Web Audio unavailable */
    }
  }, []);
}

/* -------------------------------------------------- Spotify iFrame API */
// Docs: https://developer.spotify.com/documentation/embeds/references/iframe-api
// This lets us drive a real, licensed Spotify playback session from our own
// UI without any user login (the visitor plays through Spotify's embed
// under the hood; we just never show its default UI). Because the audio
// itself is DRM-protected, we can't tap a Web Audio AnalyserNode onto it —
// so the disc spins and themes react to *playback state*, not to raw
// frequency data.

interface SpotifyPlaybackUpdatePayload {
  isPaused: boolean;
  isBuffering: boolean;
  duration: number; // ms
  position: number; // ms
  playingURI?: string;
}
interface SpotifyEmbedController {
  loadUri: (uri: string) => void;
  play: () => void;
  pause: () => void;
  resume: () => void;
  togglePlay: () => void;
  restart: () => void;
  seek: (seconds: number) => void;
  destroy: () => void;
  addListener: (
    event: "ready" | "playback_started" | "playback_update",
    cb: (e: { data: SpotifyPlaybackUpdatePayload }) => void,
  ) => void;
}
interface SpotifyIframeApi {
  createController: (
    element: HTMLElement,
    options: {
      uri?: string;
      width?: string | number;
      height?: string | number;
    },
    callback: (controller: SpotifyEmbedController) => void,
  ) => void;
}

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: SpotifyIframeApi) => void;
    __spotifyIframeApiPromise?: Promise<SpotifyIframeApi>;
  }
}

function loadSpotifyIframeApi(): Promise<SpotifyIframeApi> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("window is unavailable"));
  }
  if (window.__spotifyIframeApiPromise) return window.__spotifyIframeApiPromise;

  window.__spotifyIframeApiPromise = new Promise((resolve) => {
    window.onSpotifyIframeApiReady = (api) => resolve(api);
    if (!document.getElementById("spotify-iframe-api-script")) {
      const script = document.createElement("script");
      script.id = "spotify-iframe-api-script";
      script.src = "https://open.spotify.com/embed/iframe-api/v1";
      script.async = true;
      document.body.appendChild(script);
    }
  });

  return window.__spotifyIframeApiPromise;
}

/* ------------------------------------------------------------- reducer */

interface PlayerState {
  currentIndex: number;
  order: number[];
  shuffled: boolean;
  loopMode: LoopMode;
  isPlaying: boolean;
  direction: Direction;
}
type PlayerAction =
  | { type: "PLAY" }
  | { type: "PAUSE" }
  | { type: "SET_TRACK"; index: number; direction: Direction }
  | { type: "TOGGLE_SHUFFLE"; trackCount: number }
  | { type: "CYCLE_LOOP" }
  | { type: "RESET_ORDER"; trackCount: number };

function shuffleOrder(pinFirst: number, count: number): number[] {
  const rest = Array.from({ length: count }, (_, i) => i).filter(
    (x) => x !== pinFirst,
  );
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [pinFirst, ...rest];
}

function reducer(state: PlayerState, action: PlayerAction): PlayerState {
  switch (action.type) {
    case "PLAY":
      return { ...state, isPlaying: true };
    case "PAUSE":
      return { ...state, isPlaying: false };
    case "SET_TRACK":
      return {
        ...state,
        currentIndex: action.index,
        direction: action.direction,
      };
    case "TOGGLE_SHUFFLE": {
      const shuffled = !state.shuffled;
      const order = shuffled
        ? shuffleOrder(state.currentIndex, action.trackCount)
        : Array.from({ length: action.trackCount }, (_, i) => i);
      return { ...state, shuffled, order };
    }
    case "CYCLE_LOOP": {
      const next: LoopMode =
        state.loopMode === "off"
          ? "all"
          : state.loopMode === "all"
            ? "one"
            : "off";
      return { ...state, loopMode: next };
    }
    case "RESET_ORDER":
      return {
        ...state,
        currentIndex: 0,
        direction: null,
        order: Array.from({ length: action.trackCount }, (_, i) => i),
      };
    default:
      return state;
  }
}

/* ------------------------------------------------------ useSpotifyPlayer */

function useSpotifyPlayer(tracks: PlaylistTrackMeta[]) {
  const controllerRef = useRef<SpotifyEmbedController | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const endedGuardRef = useRef(false);
  const playTransitionSound = useTransitionSound();

  const [state, dispatch] = useReducer(reducer, {
    currentIndex: 0,
    order: [],
    shuffled: false,
    loopMode: "off",
    isPlaying: false,
    direction: null,
  });

  const stateRef = useRef(state);
  const tracksRef = useRef(tracks);
  const currentTimeRef = useRef(currentTime);
  useEffect(() => {
    stateRef.current = state;
    tracksRef.current = tracks;
    currentTimeRef.current = currentTime;
  });

  useEffect(() => {
    dispatch({ type: "RESET_ORDER", trackCount: tracks.length });
  }, [tracks.length]);

  const loadTrack = useCallback(
    (index: number, autoplay: boolean, direction: Direction) => {
      const controller = controllerRef.current;
      const track = tracksRef.current[index];
      if (!controller || !track) return;
      endedGuardRef.current = false;
      dispatch({ type: "SET_TRACK", index, direction });
      setCurrentTime(0);
      playTransitionSound(0.5);
      controller.loadUri(track.uri);
      if (autoplay) {
        // give the embed a beat to swap content before asking it to play
        window.setTimeout(() => controller.play(), 150);
      }
    },
    [playTransitionSound],
  );

  const next = useCallback(() => {
    const { order, currentIndex, loopMode, isPlaying } = stateRef.current;
    if (!order.length) return;
    const pos = order.indexOf(currentIndex);
    const np = pos + 1;
    if (np >= order.length) {
      if (loopMode === "all") loadTrack(order[0], isPlaying, "next");
      else {
        controllerRef.current?.pause();
        controllerRef.current?.seek(0);
      }
      return;
    }
    loadTrack(order[np], isPlaying, "next");
  }, [loadTrack]);

  const prev = useCallback(() => {
    const { order, currentIndex, loopMode, isPlaying } = stateRef.current;
    if (!order.length) return;
    if (currentTimeRef.current > 3) {
      controllerRef.current?.seek(0);
      return;
    }
    const pos = order.indexOf(currentIndex);
    const pp = pos - 1;
    if (pp < 0) {
      if (loopMode === "all")
        loadTrack(order[order.length - 1], isPlaying, "prev");
      else controllerRef.current?.seek(0);
      return;
    }
    loadTrack(order[pp], isPlaying, "prev");
  }, [loadTrack]);

  const nextRef = useRef(next);
  useEffect(() => {
    nextRef.current = next;
  }, [next]);

  // Create the (invisible) Spotify embed controller once tracks are available.
  //
  // Important: the mount node below is created and appended imperatively,
  // OUTSIDE of React's JSX tree (i.e. never rendered via a ref in our own
  // JSX). Spotify's script replaces this node's contents with a live
  // <iframe> behind React's back. If this were a React-managed ref instead,
  // React would try to reconcile that DOM subtree on every re-render (which
  // happens continuously during playback via playback_update), find a node
  // it no longer recognizes, and silently break rendering for the whole
  // component tree. Keeping it fully detached from React's reconciliation
  // sidesteps that entirely.
  useEffect(() => {
    if (!tracks.length || controllerRef.current) return;
    let cancelled = false;

    const mount = document.createElement("div");
    mount.style.position = "fixed";
    mount.style.top = "0";
    mount.style.left = "0";
    mount.style.width = "1px";
    mount.style.height = "1px";
    mount.style.overflow = "hidden";
    mount.style.opacity = "0";
    mount.style.pointerEvents = "none";
    document.body.appendChild(mount);

    console.log("[spotify] loading iframe API…");
    loadSpotifyIframeApi().then((api) => {
      console.log("[spotify] iframe API loaded, creating controller…");
      if (cancelled) {
        mount.remove();
        return;
      }

      api.createController(
        mount,
        { uri: tracks[0].uri, width: 300, height: 80 },
        (controller) => {
          console.log("[spotify] controller created", controller);
          if (cancelled) {
            controller.destroy();
            return;
          }
          controllerRef.current = controller;
          // Docs treat the controller as usable as soon as this callback
          // fires; don't block the UI on the separate "ready" event, which
          // doesn't reliably fire for a fully-hidden (opacity: 0) embed.
          setIsReady(true);

          controller.addListener("ready", () => {
            console.log("[spotify] ready event fired");
            setIsReady(true);
          });

          controller.addListener("playback_update", (e) => {
            console.log("[spotify] playback_update", e.data);
            const { isPaused, duration: durMs, position: posMs } = e.data;
            setCurrentTime(posMs / 1000);
            setDuration(durMs / 1000);
            dispatch({ type: isPaused ? "PAUSE" : "PLAY" });

            const nearEnd = durMs > 0 && posMs >= durMs - 400;
            if (isPaused && nearEnd) {
              if (!endedGuardRef.current) {
                endedGuardRef.current = true;
                if (stateRef.current.loopMode === "one") {
                  controller.seek(0);
                  controller.resume();
                } else {
                  nextRef.current();
                }
              }
            } else {
              endedGuardRef.current = false;
            }
          });
        },
      );
    });

    return () => {
      cancelled = true;
      controllerRef.current?.destroy();
      controllerRef.current = null;
      mount.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracks.length]);

  const toggle = useCallback(() => {
    controllerRef.current?.togglePlay();
  }, []);

  const seek = useCallback(
    (pct: number) => {
      if (!duration) return;
      controllerRef.current?.seek(pct * duration);
    },
    [duration],
  );

  const toggleShuffle = useCallback(() => {
    dispatch({ type: "TOGGLE_SHUFFLE", trackCount: tracksRef.current.length });
  }, []);

  const cycleLoop = useCallback(() => {
    dispatch({ type: "CYCLE_LOOP" });
  }, []);

  return {
    isReady,
    state,
    currentTime,
    duration,
    currentTrack: tracks[state.currentIndex],
    toggle,
    next,
    prev,
    seek,
    toggleShuffle,
    cycleLoop,
  };
}

/* ------------------------------------------------------ useTrackDetails */
// Lazily fetches per-track cover art + Spotify's own official accent/text
// colors (scraped from the track's public embed page — see
// /api/spotify/track) whenever the current track changes. Cached in memory
// so repeat plays / loop-all don't refetch.

export interface TrackDetails {
  id: string;
  title: string;
  artist: string;
  durationMs: number;
  cover: string;
  accent: string | null;
  textColor: string | null;
}

// Converts an "rgb(r, g, b)" string (as returned by /api/spotify/track) into
// "rgba(r, g, b, alpha)" for use in shadows/glows.
function withAlpha(rgb: string, alpha: number): string {
  const match = rgb.match(/\d+/g);
  if (!match || match.length < 3) return rgb;
  const [r, g, b] = match;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function useTrackDetails(track: PlaylistTrackMeta | undefined) {
  const [details, setDetails] = useState<TrackDetails | null>(null);
  const cacheRef = useRef<Map<string, TrackDetails>>(new Map());

  useEffect(() => {
    if (!track) {
      setDetails(null);
      return;
    }
    const cached = cacheRef.current.get(track.id);
    if (cached) {
      setDetails(cached);
      return;
    }

    let cancelled = false;
    setDetails(null);
    fetch(`/api/spotify/track?id=${encodeURIComponent(track.id)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok)
          throw new Error(data?.error || "Failed to load track details");
        return data as TrackDetails;
      })
      .then((data) => {
        if (cancelled) return;
        cacheRef.current.set(track.id, data);
        setDetails(data);
      })
      .catch(() => {
        if (cancelled) return;
        // Fall back to the base playlist metadata with no cover/theme colors
        // rather than getting stuck in a loading state.
        setDetails({
          id: track.id,
          title: track.title,
          artist: track.artist,
          durationMs: track.durationMs,
          cover: "",
          accent: null,
          textColor: null,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [track]);

  return details;
}

/* ------------------------------------------------ useKeyboardShortcuts */

interface ShortcutActions {
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seekForward: () => void;
  seekBackward: () => void;
  toggleShuffle: () => void;
  cycleLoop: () => void;
}
function useKeyboardShortcuts(actions: ShortcutActions) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT") return;
      switch (e.key) {
        case " ":
          e.preventDefault();
          actions.toggle();
          break;
        case "ArrowRight":
          e.preventDefault();
          if (e.shiftKey) actions.next();
          else actions.seekForward();
          break;
        case "ArrowLeft":
          e.preventDefault();
          if (e.shiftKey) actions.prev();
          else actions.seekBackward();
          break;
        case "s":
        case "S":
          actions.toggleShuffle();
          break;
        case "l":
        case "L":
          actions.cycleLoop();
          break;
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [actions]);
}

/* --------------------------------------------------------- ScalesMixer */

const COLS = 10,
  ROWS = 10;
const sineOut = (x: number) => Math.sin((x * Math.PI) / 2);
const sineIn = (x: number) => 1 - Math.cos((x * Math.PI) / 2);
const sineInOut = (x: number) => -(Math.cos(Math.PI * x) - 1) / 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const PART_A_DUR = 1.5,
  PART_A_TO = 11,
  PART_A_STEP = 3 / (COLS - 1);
const PART_B_DUR = 1,
  SCALE_FROM = 0.133,
  SCALE_TO = 0.8;

function partAColumnY(time: number, col: number): number {
  const local = time - col * PART_A_STEP;
  const period = PART_A_DUR * 2;
  const cyc = ((local % period) + period) % period;
  if (cyc < PART_A_DUR) return PART_A_TO * sineInOut(cyc / PART_A_DUR);
  return PART_A_TO * sineInOut(1 - (cyc - PART_A_DUR) / PART_A_DUR);
}
function partBCircle(time: number, col: number, row: number): [number, number] {
  const frac = row / ROWS;
  const yFrom = lerp(77, -77, frac),
    yTo = lerp(col, -col, frac);
  const local = time - col / COLS;
  const period = PART_B_DUR * 2;
  const cyc = ((local % period) + period) % period;
  let e: number;
  if (cyc < PART_B_DUR) e = sineOut(cyc / PART_B_DUR);
  else e = sineIn(1 - (cyc - PART_B_DUR) / PART_B_DUR);
  return [lerp(yFrom, yTo, e), lerp(SCALE_FROM, SCALE_TO, e)];
}

function ScalesMixer({ isPlaying }: { isPlaying: boolean }) {
  const maskId = useId().replace(/:/g, "_");
  const colRefs = useRef<(SVGGElement | null)[]>([]);
  const circleRefs = useRef<(SVGCircleElement | null)[][]>(
    Array.from({ length: COLS }, () => []),
  );
  const tRef = useRef(50);

  useRafLoop((_, dt) => {
    if (isPlaying) tRef.current += dt / 1000;
    const time = tRef.current;
    for (let c = 0; c < COLS; c++) {
      const colEl = colRefs.current[c];
      if (colEl) {
        const ay = partAColumnY(time, c);
        colEl.style.transform = `translate(${c * 10}px, ${ay}px)`;
      }
      for (let r = 0; r < ROWS; r++) {
        const circle = circleRefs.current[c][r];
        if (!circle) continue;
        const [ty, s] = partBCircle(time, c, r);
        circle.style.transform = `translateY(${ty}px) scale(${s})`;
      }
    }
  });

  return (
    <svg
      viewBox="0 0 98 108"
      aria-hidden="true"
      style={{
        width: 50,
        height: "auto",
        display: "block",
        overflow: "visible",
      }}
    >
      <mask id={maskId}>
        <rect width="10" height="10" fill="#fff" />
      </mask>
      {Array.from({ length: COLS }, (_, c) => (
        <g
          key={c}
          ref={(el) => {
            colRefs.current[c] = el;
          }}
          style={{ transform: `translate(${c * 10}px, 0px)` }}
        >
          {Array.from({ length: ROWS }, (_, r) => (
            <g
              key={r}
              mask={`url(#${maskId})`}
              transform={`translate(0 ${r * 10})`}
            >
              <circle
                ref={(el) => {
                  circleRefs.current[c][r] = el;
                }}
                cx="5"
                cy="5"
                r="5"
                style={{
                  transformBox: "fill-box",
                  transformOrigin: "center",
                  fill: "currentColor",
                  opacity: 0.5,
                }}
              />
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}

/* ------------------------------------------------------- Disc + layers */

const SPIN_MAX = 0.4375,
  BURST_DURATION = 620;

// ── DISC WIDTH = card inner width (no padding at top) ──────────────────────
// Card = 390px wide. Disc diameter = 390px
const CARD_W = 390;
const DISC_D = CARD_W; // disc diameter equals card width (flush)
const MASK_H = 210; // slightly more than half → artwork tapers before mask bottom
const ZOOMED_H = DISC_D; // full disc when zoomed

function Disc({
  layers,
  isPlaying,
  isZoomed,
  trackKey,
  direction,
  onZoomToggle,
}: {
  layers: Layer[];
  isPlaying: boolean;
  isZoomed: boolean;
  trackKey: number;
  direction: Direction;
  onZoomToggle: () => void;
}) {
  const spinRef = useRef<HTMLDivElement>(null);
  const rotRef = useRef(0),
    velRef = useRef(0);
  const burstRef = useRef({ from: 0, start: 0, active: false, pending: false });
  const lastKey = useRef(trackKey);

  useEffect(() => {
    if (trackKey !== lastKey.current) {
      lastKey.current = trackKey;
      if (direction) {
        burstRef.current.from = direction === "prev" ? 360 : -360;
        burstRef.current.pending = true;
      }
    }
  }, [trackKey, direction]);

  useRafLoop((now) => {
    const el = spinRef.current;
    if (!el) return;
    if (isPlaying) velRef.current += (SPIN_MAX - velRef.current) * 0.2;
    else {
      velRef.current *= 0.96;
      if (velRef.current < 0.001) velRef.current = 0;
    }
    if (isZoomed) {
      const target = Math.round(rotRef.current / 360) * 360;
      const nx = rotRef.current + (target - rotRef.current) * 0.08;
      rotRef.current = Math.abs(target - nx) < 0.1 ? target : nx;
    } else {
      rotRef.current += velRef.current;
    }
    const burst = burstRef.current;
    if (burst.pending) {
      burst.start = now;
      burst.pending = false;
      burst.active = true;
    }
    let b = 0;
    if (burst.active) {
      const t = (now - burst.start) / BURST_DURATION;
      if (t >= 1) burst.active = false;
      else b = burst.from * (1 - (1 - Math.pow(1 - t, 3)));
    }
    el.style.transform = `scale(1.01) rotate(${rotRef.current + b}deg)`;
  });

  return (
    // ── mask: clips disc to dome shape ─────────────────────────────────────
    <div
      onClick={(e) => {
        e.stopPropagation();
        onZoomToggle();
      }}
      style={{
        width: "100%",
        height: isZoomed ? ZOOMED_H : MASK_H,
        overflow: "hidden",
        position: "relative",
        cursor: "pointer",
        flexShrink: 0,
        transition: "height 0.5s cubic-bezier(0.175,0.885,0.32,1.275)",
      }}
    >
      {/* ── spin: the full circle disc, anchored to the mask's bottom so we ─
             reveal its lower hemisphere (hole peeks out near the top) ───── */}
      <div
        ref={spinRef}
        style={{
          position: "absolute",
          left: 0,
          bottom: 0,
          width: "100%",
          height: DISC_D,
          borderRadius: "50%",
          overflow: "hidden",
        }}
      >
        {layers.map((l, i) => {
          const isNewest = i === layers.length - 1;
          const cls = isNewest
            ? l.dir
              ? "mp-cover mp-cover-enter"
              : "mp-cover"
            : "mp-cover mp-cover-exit";
          return (
            <img
              key={l.id}
              src={l.track.cover}
              alt={`${l.track.title} — ${l.track.artist}`}
              className={cls}
              draggable={false}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                pointerEvents: "none",
              }}
            />
          );
        })}
      </div>

      {/* ── hole: disc center, now measured from the mask's bottom-anchored ─
             spin, so it sits near the top of the mask ───────────────────── */}
      <div
        style={{
          position: "absolute",
          width: 44,
          height: 44,
          borderRadius: "50%",
          background: "var(--mp-bg, #fff)",
          // spin's top = (mask height) - DISC_D, so its center is at
          // (mask height) - DISC_D/2 from the mask top.
          top: (isZoomed ? ZOOMED_H : MASK_H) - DISC_D / 2,
          left: "50%",
          transform: "translate(-50%, -50%)",
          zIndex: 10,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "inset 0 2px 6px rgba(0,0,0,0.25)",
          border: "2px solid rgba(0,0,0,0.06)",
        }}
      >
        <div
          style={{
            width: 14,
            height: 14,
            borderRadius: "50%",
            background: "rgba(0,0,0,0.12)",
          }}
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ TrackInfo */

function TrackInfo({ layers }: { layers: Layer[] }) {
  return (
    <div
      style={{
        position: "relative",
        height: 52,
        overflow: "hidden",
        textAlign: "center",
        width: "100%",
      }}
    >
      {layers.map((l, i) => {
        const isNewest = i === layers.length - 1;
        const dx = l.dir === "next" ? 14 : l.dir === "prev" ? -14 : 0;
        const exitDx = -dx;
        const animState = isNewest
          ? l.dir
            ? "mp-ti-enter"
            : ""
          : "mp-ti-exit";
        const style = {
          ["--dx" as string]: `${isNewest ? dx : exitDx}px`,
        } as React.CSSProperties;
        return (
          <div
            key={l.id}
            className={isNewest ? "" : "mp-ti-abs"}
            style={{
              width: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 2,
            }}
          >
            <p
              className={animState}
              style={{
                fontSize: "0.65rem",
                color: "var(--mp-muted, #888)",
                textTransform: "uppercase",
                letterSpacing: "0.2em",
                fontWeight: 700,
                margin: 0,
                ...style,
              }}
            >
              {l.track.artist}
            </p>
            <h2
              className={animState}
              style={{
                fontSize: "1.2rem",
                fontWeight: 800,
                color: "var(--mp-fg, #111)",
                letterSpacing: "-0.02em",
                margin: 0,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                maxWidth: 320,
                ...style,
              }}
            >
              {l.track.title}
            </h2>
          </div>
        );
      })}
    </div>
  );
}

/* ----------------------------------------------------------- ProgressBar */

function fmt(s: number): string {
  if (!isFinite(s)) return "0:00";
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

function ProgressBar({
  currentTime,
  duration,
  onSeek,
  accentColor,
}: {
  currentTime: number;
  duration: number;
  onSeek: (pct: number) => void;
  accentColor?: string | null;
}) {
  const pct = duration ? (currentTime / duration) * 100 : 0;
  return (
    <>
      <div
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          onSeek((e.clientX - rect.left) / rect.width);
        }}
        style={{
          width: "100%",
          height: 2,
          background: "rgba(0,0,0,0.1)",
          borderRadius: 999,
          cursor: "pointer",
          position: "relative",
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLDivElement).style.height = "4px";
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLDivElement).style.height = "2px";
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${pct}%`,
            background: accentColor || "var(--mp-fg, #111)",
            borderRadius: 999,
            transition: "width 0.1s linear, background 0.6s ease",
          }}
        />
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          gap: 6,
          fontSize: "0.7rem",
          color: "var(--mp-muted, #888)",
          fontFamily: "monospace",
        }}
      >
        <span>{fmt(currentTime)}</span>
        <span>/</span>
        <span>{fmt(duration)}</span>
      </div>
    </>
  );
}

/* ─── SVG control icons (match original style) ───────────────────────────── */

const IconShuffle = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
  </svg>
);
const IconPrev = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
  </svg>
);
const IconPlay = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
    <path d="M8 5v14l11-7z" />
  </svg>
);
const IconPause = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
    <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
  </svg>
);
const IconNext = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M6 18l8.5-6L6 6v12zm2-8.14L11.03 12 8 14.14V9.86zM16 6h2v12h-2z" />
  </svg>
);
const IconRepeat = ({ mode }: { mode: LoopMode }) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M17 1l4 4-4 4M3 11V9a4 4 0 014-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 01-4 4H3" />
    {mode === "one" && (
      <text
        x="9"
        y="14"
        fontSize="7"
        fontWeight="bold"
        fill="currentColor"
        stroke="none"
      >
        1
      </text>
    )}
  </svg>
);

/* ─── Fetch playlist tracks from our server route ────────────────────────── */

function usePlaylistTracks(playlistId?: string) {
  const [tracks, setTracks] = useState<PlaylistTrackMeta[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    const url = playlistId
      ? `/api/spotify/playlist?id=${encodeURIComponent(playlistId)}`
      : "/api/spotify/playlist";

    fetch(url)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to load playlist");
        return data.tracks as PlaylistTrackMeta[];
      })
      .then((data) => {
        if (cancelled) return;
        setTracks(data);
        setStatus("ready");
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load playlist",
        );
        setStatus("error");
      });

    return () => {
      cancelled = true;
    };
  }, [playlistId]);

  return { tracks, status, error };
}

/* ------------------------------------------------------ MusicPlayerWidget */

export default function MusicPlayerWidget({
  isActive = true,
  playlistId,
}: {
  isActive?: boolean;
  playlistId?: string;
}) {
  const { tracks, status, error } = usePlaylistTracks(playlistId);
  const {
    isReady,
    state,
    currentTime,
    duration,
    currentTrack,
    toggle,
    next,
    prev,
    seek,
    toggleShuffle,
    cycleLoop,
  } = useSpotifyPlayer(tracks);

  const details = useTrackDetails(currentTrack);
  const displayTrack: Track | null = useMemo(
    () =>
      currentTrack && details
        ? {
            id: currentTrack.id,
            uri: currentTrack.uri,
            title: details.title || currentTrack.title,
            artist: details.artist || currentTrack.artist,
            cover: details.cover,
            durationMs: currentTrack.durationMs,
          }
        : null,
    [currentTrack, details],
  );

  const [isZoomed, setIsZoomed] = useState(false);
  const [layers, setLayers] = useState<Layer[]>([]);
  const layerIdRef = useRef(0);
  const lastTrackIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!displayTrack || displayTrack.id === lastTrackIdRef.current) return;
    lastTrackIdRef.current = displayTrack.id;
    layerIdRef.current++;
    setLayers((prev) => [
      ...prev.slice(-1),
      { id: layerIdRef.current, track: displayTrack, dir: state.direction },
    ]);
  }, [displayTrack, state.direction]);

  useEffect(() => {
    if (!isActive && state.isPlaying) toggle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive]);

  useKeyboardShortcuts({
    toggle,
    next,
    prev,
    seekForward: () => seek(Math.min((currentTime + 5) / (duration || 1), 1)),
    seekBackward: () => seek(Math.max((currentTime - 5) / (duration || 1), 0)),
    toggleShuffle,
    cycleLoop,
  });

  const accent = details?.accent ?? null;
  const accentText = details?.textColor || "var(--background)";

  const themeVars = {
    "--mp-bg": "var(--background)",
    "--mp-fg": "var(--foreground)",
    "--mp-muted": "var(--text-muted)",
    "--mp-border": "var(--border-color)",
    "--mp-card": "var(--card-bg)",
  } as React.CSSProperties;

  const mutedColor = "var(--text-muted)";
  const fgColor = "var(--foreground)";
  const controlsEnabled = isReady && !!currentTrack;

  if (status === "error") {
    return (
      <div
        style={{
          width: CARD_W,
          maxWidth: "100%",
          borderRadius: 20,
          padding: 24,
          background: "var(--card-bg)",
          border: "1px solid var(--border-color)",
          color: "var(--foreground)",
          fontSize: "0.85rem",
          lineHeight: 1.5,
        }}
      >
        <strong>Couldn&rsquo;t load the Spotify playlist.</strong>
        <p style={{ color: "var(--text-muted)", marginTop: 8 }}>
          {error || "Unknown error"} — Spotify may have changed the embed page
          this relies on. Try again shortly.
        </p>
      </div>
    );
  }

  if (status === "loading" || !displayTrack) {
    return (
      <div
        style={{
          width: CARD_W,
          maxWidth: "100%",
          height: 300,
          borderRadius: 20,
          background: "var(--card-bg)",
          border: "1px solid var(--border-color)",
          color: "var(--text-muted)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "0.85rem",
        }}
      >
        Loading playlist…
      </div>
    );
  }

  return (
    <div style={{ position: "relative" }}>
      {/* ambient glow that shifts with the current track's accent color */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: -40,
          background: accent
            ? `radial-gradient(circle at 50% 30%, ${accent}, transparent 70%)`
            : "transparent",
          opacity: accent ? 0.35 : 0,
          filter: "blur(40px)",
          transition: "opacity 0.8s ease, background 0.8s ease",
          zIndex: -1,
          borderRadius: 32,
        }}
      />

      <div
        style={{
          ...themeVars,
          width: CARD_W,
          maxWidth: "100%",
          borderRadius: 20,
          overflow: "hidden",
          background: "var(--card-bg)",
          boxShadow: accent
            ? `0 4px 32px ${withAlpha(accent, 0.2)}`
            : "0 4px 32px rgba(0,0,0,0.12)",
          display: "flex",
          flexDirection: "column",
          alignItems: "stretch",
          userSelect: "none",
          border: "1px solid var(--border-color)",
          backdropFilter: "blur(12px)",
          transition: "background 0.3s ease, box-shadow 0.6s ease",
        }}
        onClick={() => setIsZoomed(false)}
      >
        {/* ── Half-dome vinyl disc ── */}
        <Disc
          layers={layers}
          isPlaying={state.isPlaying}
          isZoomed={isZoomed}
          trackKey={state.currentIndex}
          direction={state.direction}
          onZoomToggle={() => setIsZoomed(!isZoomed)}
        />

        {/* ── Player body ── */}
        <div
          style={{
            padding: "16px 28px 28px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 12,
          }}
        >
          <ScalesMixer isPlaying={state.isPlaying} />

          <TrackInfo layers={layers} />

          <ProgressBar
            currentTime={currentTime}
            duration={duration}
            onSeek={seek}
            accentColor={accent}
          />

          {/* Controls */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 16,
              width: "100%",
              opacity: controlsEnabled ? 1 : 0.45,
              pointerEvents: controlsEnabled ? "auto" : "none",
              transition: "opacity 0.3s ease",
            }}
          >
            {/* Shuffle */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleShuffle();
              }}
              title="Shuffle (S)"
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: 6,
                color: state.shuffled ? fgColor : mutedColor,
                transition: "color 0.2s",
              }}
            >
              <IconShuffle />
            </button>

            {/* Prev */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                prev();
              }}
              title="Previous"
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: 6,
                color: mutedColor,
                transition: "color 0.2s",
              }}
            >
              <IconPrev />
            </button>

            {/* Play/Pause */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggle();
              }}
              title="Play / Pause (Space)"
              style={{
                width: 48,
                height: 48,
                borderRadius: "50%",
                background: accent || fgColor,
                color: accentText,
                border: "none",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 4px 14px rgba(0,0,0,0.18)",
                transition:
                  "opacity 0.2s, transform 0.15s, background 0.6s ease",
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.opacity = "0.82";
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.opacity = "1";
              }}
            >
              {state.isPlaying ? <IconPause /> : <IconPlay />}
            </button>

            {/* Next */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                next();
              }}
              title="Next"
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: 6,
                color: mutedColor,
                transition: "color 0.2s",
              }}
            >
              <IconNext />
            </button>

            {/* Repeat */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                cycleLoop();
              }}
              title="Loop (L)"
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: 6,
                color: state.loopMode !== "off" ? fgColor : mutedColor,
                transition: "color 0.2s",
              }}
            >
              <IconRepeat mode={state.loopMode} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
