"use client";

import { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Tv,
  Gamepad2,
  Music as MusicIcon,
  CheckCircle2,
  Clapperboard,
  MonitorPlay,
} from "lucide-react";
import MusicPlayerWidget from "./music-player";

// ── Media URLs (swap in your own uploads) ───────────────────────────────────
const ANIME_VIDEO_URL =
  "https://res.cloudinary.com/dy4bqxt8p/video/upload/v1779621768/new105_meaomd.mp4";
const GAME_VIDEO_URL =
  "https://res.cloudinary.com/dy4bqxt8p/video/upload/v1779622196/new107_qhrklf.mp4";

// ── Tab data ─────────────────────────────────────────────────────────────────
const items = [
  {
    id: "music",
    icon: MusicIcon,
    label: "Music",
    title: "My Soundtrack",
    description:
      "Curated beats, lo-fi tracks, and coding playlists that keep the flow state active.",
  },
  {
    id: "anime",
    icon: Tv,
    label: "Anime Edits",
    title: "Anime & Cinematics",
    description:
      "Visual editing, motion design, and beat-synced montages of my favorite series.",
    video: ANIME_VIDEO_URL,
    card: {
      heading: "Anime Montage",
      badge: "4K Render",
      goal: "Showcasing motion typography, keyframing, and visual transitions.",
      tasks: [
        {
          title: "Scene selection & cuts",
          meta: "Completed",
          status: "completed",
        },
        {
          title: "Audio beat matching",
          meta: "Completed",
          status: "completed",
        },
        {
          title: "Color grading (Ryomen Green)",
          meta: "Applied",
          status: "completed",
        },
        { title: "Final render & upload", meta: "Live", status: "completed" },
      ],
    },
  },
  {
    id: "games",
    icon: Gamepad2,
    label: "Gaming Highlights",
    title: "Gaming & Clips",
    description:
      "High-paced edits, clutch plays, and cinematic replays from active game titles.",
    video: GAME_VIDEO_URL,
    card: {
      heading: "Clutch Reel",
      badge: "1080p 60fps",
      goal: "Editing fast-paced sequences with custom SFX and motion blur transitions.",
      tasks: [
        { title: "Clip curation", meta: "Completed", status: "completed" },
        { title: "SFX & audio design", meta: "Completed", status: "completed" },
        {
          title: "Visual effects overlays",
          meta: "Applied",
          status: "completed",
        },
        {
          title: "FPS rendering optimization",
          meta: "Success",
          status: "completed",
        },
      ],
    },
  },
];

// ── Interests section ─────────────────────────────────────────────────────────
export default function Interests() {
  const [activeTab, setActiveTab] = useState(0);
  const activeItem = items[activeTab];
  const videoRef = useRef<HTMLVideoElement | null>(null);

  return (
    <section
      id="interests"
      className="w-full py-24 relative overflow-hidden select-none bg-transparent"
    >
      <div className="max-w-7xl mx-auto px-6 sm:px-14 md:px-24 lg:px-32">
        {/* ── Section heading ── */}
        <div className="grid md:grid-cols-12 gap-8 items-start mb-16">
          <div className="md:col-span-6">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-green text-sm select-none">✦</span>
              <span className="text-green text-[10px] font-bold tracking-[0.32em] uppercase">
                Interests &amp; Hobby Projects
              </span>
            </div>
            <h2 className="text-4xl sm:text-5xl font-extrabold text-foreground tracking-tight leading-none">
              Behind the Code
            </h2>
          </div>
          <div className="md:col-span-6 md:pt-6">
            <p className="text-neutral-500 text-sm sm:text-base leading-relaxed max-w-lg">
              When I&apos;m not developing, I spend my time editing cinematics,
              gaming, and curating music. Here is a look at what drives my
              creativity outside of programming.
            </p>
          </div>
        </div>

        {/* ── Display area ── */}
        <div className="relative w-full">
          {/* Floating side tab controller */}
          <div className="absolute left-6 bottom-8 z-30 pointer-events-auto">
            <div className="bg-cardbg backdrop-blur-xl rounded-[28px] border border-border p-3 w-[250px] shadow-[0_20px_50px_rgba(0,0,0,0.15)]">
              <div className="flex flex-col gap-2">
                {items.map((tab, index) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === index;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(index)}
                      className={`
                        group flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all duration-300 border cursor-pointer
                        ${
                          isActive
                            ? "bg-green/10 border-green text-green"
                            : "border-transparent text-neutral-400 hover:border-green/30 hover:bg-foreground/5 hover:text-foreground"
                        }
                      `}
                    >
                      <Icon
                        className={`w-5 h-5 transition-colors duration-300 ${
                          isActive
                            ? "text-green"
                            : "text-neutral-400 group-hover:text-green"
                        }`}
                      />
                      <span className="text-[14px] font-semibold tracking-wide">
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Main clipped window */}
          <div
            className="relative overflow-hidden h-[640px] w-full border border-border bg-cardbg backdrop-blur-sm z-10"
            style={{
              clipPath:
                "polygon(0 0, 93% 0, 100% 9%, 100% 100%, 30% 100%, 24% 90%, 0 90%)",
              borderRadius: "34px",
            }}
          >
            {/* Overlay gradient */}
            <div className="absolute inset-0 bg-gradient-to-tr from-background/80 via-background/40 to-transparent z-10 pointer-events-none" />

            {/* Anime / Games video background */}
            <AnimatePresence mode="wait">
              {activeItem.id !== "music" && activeItem.video ? (
                <motion.video
                  key={activeItem.video}
                  ref={videoRef}
                  src={activeItem.video}
                  autoPlay
                  muted
                  loop
                  playsInline
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.5 }}
                  className="absolute inset-0 w-full h-full object-cover z-0"
                />
              ) : null}
            </AnimatePresence>

            {/* Music tab — the exact widget */}
            <AnimatePresence mode="wait">
              {activeItem.id === "music" && (
                <motion.div
                  key="music"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.5 }}
                  className="absolute inset-0 w-full h-full flex items-center justify-center bg-gradient-to-br from-background/95 via-cardbg to-background/95 z-0 p-6"
                >
                  <MusicPlayerWidget isActive={activeTab === 0} />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Anime / Games info card overlay */}
            <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
              <AnimatePresence mode="wait">
                {activeItem.id !== "music" && activeItem.card && (
                  <motion.div
                    key={activeItem.card.heading}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 14 }}
                    transition={{ duration: 0.35 }}
                    className="w-[340px] rounded-[26px] border border-border bg-cardbg/95 backdrop-blur-2xl shadow-2xl p-6 pointer-events-auto text-foreground"
                  >
                    {/* Card header */}
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                        {activeItem.id === "anime" ? (
                          <Clapperboard className="w-4 h-4 text-green" />
                        ) : (
                          <MonitorPlay className="w-4 h-4 text-green" />
                        )}
                        {activeItem.card.heading}
                      </h3>
                      <span className="text-[10px] bg-green/10 border border-green/30 text-green px-2 py-0.5 rounded-full font-semibold">
                        {activeItem.card.badge}
                      </span>
                    </div>

                    {/* Goal */}
                    <div className="mt-4 border border-border bg-foreground/5 rounded-xl p-3">
                      <p className="text-[10px] uppercase tracking-wider text-muted font-bold">
                        Goal
                      </p>
                      <p className="text-xs leading-relaxed mt-1 text-muted">
                        {activeItem.card.goal}
                      </p>
                    </div>

                    {/* Tasks */}
                    <div className="mt-4 flex flex-col gap-3">
                      {activeItem.card.tasks.map((task, idx) => (
                        <div key={idx} className="flex items-start gap-2.5">
                          <div className="mt-[2px]">
                            {task.status === "completed" && (
                              <CheckCircle2 className="w-4 h-4 text-green" />
                            )}
                          </div>
                          <div>
                            <p className="text-xs font-medium text-foreground">
                              {task.title}
                            </p>
                            <p className="text-[10px] text-muted">
                              {task.meta}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
