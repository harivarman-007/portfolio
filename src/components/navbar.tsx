"use client";

import { useState, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import ShinyText from "./shiny-text";

const NAV_LINKS = [
  { label: "Home", href: "#home" },
  { label: "About", href: "#about" },
  { label: "Interests", href: "#interests" },
];

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [activeHash, setActiveHash] = useState("#home");
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  // Load and apply initial theme
  useEffect(() => {
    const savedTheme = localStorage.getItem("theme") as "dark" | "light" | null;
    const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const initialTheme = savedTheme || (systemPrefersDark ? "dark" : "light");

    setTheme(initialTheme);
    if (initialTheme === "light") {
      document.documentElement.classList.add("light");
    } else {
      document.documentElement.classList.remove("light");
    }
  }, []);

  // Toggle theme handler
  const toggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    localStorage.setItem("theme", nextTheme);
    if (nextTheme === "light") {
      document.documentElement.classList.add("light");
    } else {
      document.documentElement.classList.remove("light");
    }
  };

  // Scroll spy effect
  useEffect(() => {
    const handleScroll = () => {
      // 1. Detect scroll position for navbar shrinking
      if (window.scrollY > 40) {
        setIsScrolled(true);
      } else {
        setIsScrolled(false);
      }

      // 2. Detect active section based on scroll offset
      const sections = ["home", "about", "interests"];
      
      for (const section of sections) {
        const element = document.getElementById(section);
        if (element) {
          const offsetTop = element.offsetTop;
          const offsetHeight = element.offsetHeight;
          if (
            window.scrollY >= offsetTop - 150 &&
            window.scrollY < offsetTop + offsetHeight - 150
          ) {
            setActiveHash(`#${section}`);
            break;
          }
        }
      }
    };
    
    handleScroll();
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <>
      <header className="fixed top-6 left-0 right-0 z-50 flex justify-center px-4 pointer-events-none">
        <nav
          className={`
            pointer-events-auto
            flex items-center justify-between rounded-full transition-all duration-700 ease-out w-full
            ${
              isScrolled
                ? "max-w-2xl px-6 py-2.5 bg-cardbg shadow-xl shadow-black/15 border border-border backdrop-blur-md"
                : "max-w-7xl px-8 py-4 bg-transparent border border-transparent backdrop-blur-none"
            }
          `}
        >
          {/* Column 1: Left (Ryomen Logo) */}
          <div className="md:w-1/4 flex justify-start">
            <a
              href="#home"
              className="flex items-center transition-transform hover:scale-105 active:scale-95 duration-300"
            >
              <ShinyText
                text="Ryomen"
                speed={2}
                delay={0}
                color="var(--theme-green)" // Milk green adaptive base
                shineColor="var(--foreground)" // Crisp theme shine
                spread={120}
                direction="left"
                className="text-xl sm:text-2xl font-black tracking-wider"
              />
            </a>
          </div>

          {/* Column 2: Center */}
          <div className="md:flex-1 hidden md:flex justify-center">
            <ul className="relative flex items-center gap-1">
              {NAV_LINKS.map((link) => (
                <li key={link.href} className="relative flex items-center">
                  <a
                    href={link.href}
                    onClick={() => setActiveHash(link.href)}
                    className={`
                      group relative overflow-hidden px-4 py-1.5 text-sm font-semibold transition-colors duration-300 flex items-center gap-1.5
                      ${
                        activeHash === link.href
                          ? "text-foreground font-bold"
                          : "text-neutral-400 hover:text-foreground"
                      }
                    `}
                  >
                    {/* Active green dot */}
                    {activeHash === link.href && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#8af5b5] shadow-[0_0_8px_#8af5b5] transition-all duration-300 animate-pulse" />
                    )}

                    {/* Text hover roll effect */}
                    <span className="relative inline-flex overflow-hidden h-[20px] leading-tight">
                      <span className="inline-block transition-transform duration-500 ease-out group-hover:-translate-y-[120%] group-hover:skew-y-6">
                        {link.label}
                      </span>
                      <span className="absolute left-0 top-0 inline-block translate-y-[120%] skew-y-6 transition-transform duration-500 ease-out group-hover:translate-y-0 group-hover:skew-y-0 text-foreground">
                        {link.label}
                      </span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Right (Theme toggle & Mobile Toggle) */}
          <div className="md:w-1/4 flex justify-end items-center gap-4">
            {/* Theme Toggle Button */}
            <button
              onClick={toggleTheme}
              aria-label="Toggle Theme"
              className="flex items-center justify-center p-2 rounded-full hover:bg-foreground/5 text-neutral-400 hover:text-foreground transition-colors duration-300 cursor-pointer pointer-events-auto"
            >
              {theme === "dark" ? (
                // Moon Icon
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                </svg>
              ) : (
                // Sun Icon
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2" />
                  <path d="M12 20v2" />
                  <path d="m4.93 4.93 1.41 1.41" />
                  <path d="m17.66 17.66 1.41 1.41" />
                  <path d="M2 12h2" />
                  <path d="M20 12h2" />
                  <path d="m6.34 17.66-1.41 1.41" />
                  <path d="m19.07 4.93-1.41 1.41" />
                </svg>
              )}
            </button>

            {/* Mobile toggle */}
            <button
              onClick={() => setIsOpen((prev) => !prev)}
              aria-label="Toggle menu"
              aria-expanded={isOpen}
              className="relative z-50 flex h-10 w-10 flex-col items-center justify-center gap-1.5 rounded-full border border-border bg-cardbg backdrop-blur-md hover:bg-foreground/5 transition-colors md:hidden pointer-events-auto"
            >
              <motion.span
                animate={isOpen ? { rotate: 45, y: 3.5 } : { rotate: 0, y: 0 }}
                className="h-px w-4 bg-foreground"
              />
              <motion.span
                animate={isOpen ? { rotate: -45, y: -3.5 } : { rotate: 0, y: 0 }}
                className="h-px w-4 bg-foreground"
              />
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile full-screen overlay menu */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-45 flex items-center justify-center bg-background backdrop-blur-xl md:hidden"
          >
            <ul className="flex flex-col items-center gap-8">
              {NAV_LINKS.map((link, i) => (
                <motion.li
                  key={link.href}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 24 }}
                  transition={{
                    delay: isOpen ? 0.15 + i * 0.08 : 0,
                    duration: 0.4,
                  }}
                >
                  <a
                    href={link.href}
                    onClick={() => {
                      setIsOpen(false);
                      setActiveHash(link.href);
                    }}
                    className="text-3xl font-semibold text-foreground/80 transition-colors hover:text-green active:text-green"
                  >
                    {link.label}
                  </a>
                </motion.li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
