"use client";

import { useRef } from "react";
import { motion, MotionValue, useScroll, useTransform } from "framer-motion";
import TextType from "./TextType";
import ShinyText from "./shiny-text";
import Interests from "./interests";

// ─── Scroll-reveal helpers ───────────────────────────────────────────────────

const ABOUT_TEXT =
  "I'm **Harivarman,** an AI & Data Science student passionate about building intelligent, secure, and futuristic digital experiences. I love turning ideas into impactful solutions through code, creativity, and a relentless drive to learn and innovate.";

type Token = { text: string; shiny: boolean };

function tokenise(raw: string): Token[] {
  return raw.split(" ").map((word) => {
    const m = word.match(/^\*\*(.+)\*\*$/);
    return m ? { text: m[1], shiny: true } : { text: word, shiny: false };
  });
}

function ScrollWord({
  word, progress, start, end,
}: { word: string; progress: MotionValue<number>; start: number; end: number }) {
  const opacity = useTransform(progress, [start, end], [0.25, 1]);
  return (
    <motion.span style={{ opacity }} className="inline-block mr-[0.25em] last:mr-0 text-foreground">
      {word}
    </motion.span>
  );
}

function ScrollShinyWord({
  text, progress, start, end,
}: { text: string; progress: MotionValue<number>; start: number; end: number }) {
  const opacity = useTransform(progress, [start, end], [0.15, 1]);
  return (
    <motion.span style={{ opacity }} className="inline-block mr-[0.25em]">
      <ShinyText
        text={text}
        speed={2}
        delay={0}
        color="var(--theme-green)"
        shineColor="var(--foreground)"
        spread={120}
        direction="left"
        className="font-extrabold"
      />
    </motion.span>
  );
}

// ─── About block ──────────────────────────────────────────────────────────────

function AboutBlock() {
  const ref = useRef<HTMLDivElement>(null);
  const tokens = tokenise(ABOUT_TEXT);

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 0.95", "end 0.15"],
  });

  return (
    <div ref={ref} id="about" className="w-full px-6 sm:px-14 md:px-24 lg:px-32 pb-40 pointer-events-auto">
      {/* ✦ ABOUT ME pill */}
      <div className="flex items-center gap-2 mb-10">
        <span className="text-green text-sm leading-none select-none">✦</span>
        <span className="text-green text-[10px] font-bold tracking-[0.32em] uppercase">
          About Me
        </span>
      </div>

      {/* Big editorial text */}
      <p className="text-[1.55rem] sm:text-[2rem] md:text-[2.6rem] lg:text-[3rem] font-bold leading-[1.45] tracking-[-0.02em] max-w-5xl">
        {tokens.map((token, i) => {
          const bandStart = 0.1 + (i / tokens.length) * 0.75;
          const bandEnd = Math.min(bandStart + 0.75 / tokens.length + 0.04, 0.98);
          return token.shiny ? (
            <ScrollShinyWord
              key={i}
              text={token.text}
              progress={scrollYProgress}
              start={bandStart}
              end={bandEnd}
            />
          ) : (
            <ScrollWord
              key={i}
              word={token.text}
              progress={scrollYProgress}
              start={bandStart}
              end={bandEnd}
            />
          );
        })}
      </p>
    </div>
  );
}

// ─── Social links ─────────────────────────────────────────────────────────────

const SOCIAL_LINKS = [
  { label: "Linkedin", href: "https://linkedin.com" },
  { label: "Github", href: "https://github.com" },
  { label: "Instagram", href: "https://instagram.com" },
  { label: "Gmail", href: "mailto:harivarman@example.com" },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DemoOne() {
  return (
    <div className="w-full bg-background relative overflow-x-hidden text-foreground">

      {/* ── Hero ── */}
      <section
        id="home"
        className="w-full min-h-screen flex flex-col justify-between px-6 sm:px-14 md:px-24 lg:px-32 pt-28 pb-14"
      >
        {/* Greeting */}
        <p className="text-neutral-500 text-sm font-medium tracking-wide flex items-center gap-2 w-fit hover:text-neutral-300 transition-colors duration-300 cursor-default">
          <span className="select-none">👋</span>
          Hey! It&apos;s me Harivarman.
        </p>

        {/* Hero headline */}
        <div className="flex-1 flex items-center">
          <TextType
            text={["The best way to predict **the future** is to **engineer it**."]}
            typingSpeed={70}
            pauseDuration={2200}
            showCursor
            cursorCharacter="_"
            deletingSpeed={45}
            variableSpeedEnabled={false}
            cursorBlinkDuration={0.5}
            cursorClassName="text-green"
            className="text-[2.6rem] sm:text-[3.5rem] md:text-[5rem] lg:text-[6.5rem] font-extrabold text-foreground max-w-[18ch] leading-[1.06] tracking-[-0.03em] pointer-events-auto"
          />
        </div>

        {/* Hero footer row */}
        <div>
          <div className="w-full h-px bg-foreground/10 mb-8" />
          <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-8">
            {/* Social links */}
            <nav className="flex flex-wrap items-center gap-x-5 gap-y-2">
              {SOCIAL_LINKS.map(({ label, href }) => (
                <a
                  key={label}
                  href={href}
                  target={href.startsWith("http") ? "_blank" : undefined}
                  rel={href.startsWith("http") ? "noopener noreferrer" : undefined}
                  className="group flex items-center gap-0.5 text-[11px] font-semibold tracking-widest text-neutral-500 uppercase hover:text-foreground transition-colors duration-300"
                >
                  {label}
                  <span className="text-[9px] ml-0.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform duration-300 inline-block">
                    ↗
                  </span>
                </a>
              ))}
            </nav>

            {/* Bio + CTA */}
            <div className="flex flex-col items-start md:items-end gap-5">
              <p className="text-neutral-500 text-[13px] leading-relaxed md:text-right max-w-xs">
                AI &amp; Data Science student building intelligent, secure,
                and futuristic digital experiences.
              </p>
              <a
                href="#about"
                className="inline-flex items-center gap-2 px-5 py-2 text-[11px] uppercase tracking-wider font-bold rounded-full border border-border bg-foreground/5 text-muted hover:text-foreground transition-all duration-300"
              >
                Know me better
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Breathing space between hero and about */}
      <div className="h-32 md:h-48" />

      {/* ── About ── */}
      <AboutBlock />

      {/* ── Interests ── */}
      <Interests />

    </div>
  );
}
