import { useState, type CSSProperties } from "react"
import { useChristmasThemeActive } from "@/lib/christmasTheme"
import { cn } from "@/lib/utils"

interface FairyBulb {
  x: number
  y: number
  color: string
  glow: string
  phase: "1" | "2" | "3" | "4"
}

/**
 * 13 jewel-like fairy bulbs positioned in percentage X / pixel Y along the
 * scalloped golden wire so every bulb & halo stays perfectly circular at any viewport width.
 */
const FAIRY_BULBS: readonly FairyBulb[] = [
  { x: 4.5, y: 7, color: "var(--festive-gold-bright)", glow: "var(--festive-glow-gold)", phase: "1" },
  { x: 12.2, y: 13, color: "var(--festive-berry)", glow: "var(--festive-glow-berry)", phase: "2" },
  { x: 20.5, y: 16, color: "var(--festive-pine)", glow: "var(--festive-glow-pine)", phase: "3" },
  { x: 28.8, y: 13, color: "var(--festive-line-frost)", glow: "var(--festive-glow-frost)", phase: "4" },
  { x: 36.8, y: 8, color: "var(--festive-gold-bright)", glow: "var(--festive-glow-gold)", phase: "2" },
  { x: 43.8, y: 12, color: "var(--festive-berry)", glow: "var(--festive-glow-berry)", phase: "1" },
  { x: 50, y: 15, color: "var(--festive-gold-bright)", glow: "var(--festive-glow-gold)", phase: "3" },
  { x: 56.2, y: 12, color: "var(--festive-pine)", glow: "var(--festive-glow-pine)", phase: "4" },
  { x: 63.2, y: 8, color: "var(--festive-line-frost)", glow: "var(--festive-glow-frost)", phase: "1" },
  { x: 71.2, y: 13, color: "var(--festive-gold-bright)", glow: "var(--festive-glow-gold)", phase: "3" },
  { x: 79.5, y: 16, color: "var(--festive-berry)", glow: "var(--festive-glow-berry)", phase: "2" },
  { x: 87.8, y: 13, color: "var(--festive-pine)", glow: "var(--festive-glow-pine)", phase: "4" },
  { x: 95.5, y: 7, color: "var(--festive-gold-bright)", glow: "var(--festive-glow-gold)", phase: "1" },
]

interface SnowParticle {
  left: string
  size: number
  duration: string
  delay: string
  drift: string
  opacity: number
  kind: "crystal" | "orb"
}

/**
 * 14 deterministic winter snow particles positioned exclusively in the outer
 * left/right desktop gutters (hidden below `lg` and edge-masked) so text and
 * code in the central column stay 100% unobstructed without wasting invisible layers.
 */
const SNOW_PARTICLES: readonly SnowParticle[] = [
  { left: "2%", size: 19, duration: "13.5s", delay: "-1.8s", drift: "14px", opacity: 0.9, kind: "crystal" },
  { left: "5.2%", size: 9, duration: "10.5s", delay: "-5.2s", drift: "-10px", opacity: 0.78, kind: "orb" },
  { left: "8.5%", size: 15, duration: "15.2s", delay: "-9.4s", drift: "12px", opacity: 0.85, kind: "crystal" },
  { left: "12%", size: 8, duration: "11.8s", delay: "-3.1s", drift: "-10px", opacity: 0.75, kind: "orb" },
  { left: "3.5%", size: 14, duration: "16.8s", delay: "-7.6s", drift: "14px", opacity: 0.82, kind: "crystal" },
  { left: "10%", size: 20, duration: "14.4s", delay: "-11.9s", drift: "-12px", opacity: 0.86, kind: "crystal" },
  { left: "6.8%", size: 12, duration: "13.1s", delay: "-12.6s", drift: "10px", opacity: 0.78, kind: "crystal" },
  { left: "85.8%", size: 14, duration: "13.2s", delay: "-4.9s", drift: "-10px", opacity: 0.76, kind: "crystal" },
  { left: "88.5%", size: 20, duration: "14.2s", delay: "-2.3s", drift: "-14px", opacity: 0.88, kind: "crystal" },
  { left: "91.5%", size: 9, duration: "10.8s", delay: "-6.8s", drift: "10px", opacity: 0.8, kind: "orb" },
  { left: "94.2%", size: 16, duration: "15.4s", delay: "-10.5s", drift: "-12px", opacity: 0.88, kind: "crystal" },
  { left: "97%", size: 8, duration: "12s", delay: "-8.2s", drift: "10px", opacity: 0.8, kind: "orb" },
  { left: "95.8%", size: 18, duration: "16.4s", delay: "-3.9s", drift: "-14px", opacity: 0.85, kind: "crystal" },
  { left: "90%", size: 13, duration: "16.1s", delay: "-13.1s", drift: "-10px", opacity: 0.82, kind: "crystal" },
]

/**
 * Crisp 6-point winter crystal SVG (1.4px stroke, legible on both light & dark).
 */
function MinimalSnowflake({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} style={style} aria-hidden="true">
      <g stroke="var(--festive-line-frost, currentColor)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <line x1="12" y1="2.5" x2="12" y2="21.5" />
        <line x1="3.8" y1="7.2" x2="20.2" y2="16.8" />
        <line x1="20.2" y1="7.2" x2="3.8" y2="16.8" />
        <path d="M9.9 5.2L12 7.2L14.1 5.2" />
        <path d="M9.9 18.8L12 16.8L14.1 18.8" />
        <path d="M5.4 10.3L7.8 9.6L7.2 7.2" />
        <path d="M18.6 13.7L16.2 14.4L16.8 16.8" />
        <path d="M16.8 7.2L16.2 9.6L18.6 10.3" />
        <path d="M7.2 16.8L7.8 14.4L5.4 13.7" />
      </g>
      <circle cx="12" cy="12" r="1.4" fill="var(--festive-gold-bright)" opacity="0.75" />
    </svg>
  )
}

/**
 * Scene 1 — Luminous Aurora Stardust Reindeer & Sleigh.
 */
function ReindeerSleighSvg({ className, showTrail = true }: { className?: string; showTrail?: boolean }) {
  return (
    <svg viewBox="0 0 116 32" fill="none" className={className} aria-hidden="true">
      {showTrail && (
        <g>
          <path
            d="M3 20.5C12 20.5 21 19 31 16.5"
            stroke="var(--festive-gold-bright)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="16 5"
            opacity="0.58"
          />
          <path
            d="M7 24.5C15 24.5 23 23.5 31 22"
            stroke="var(--festive-line-frost)"
            strokeWidth="1"
            strokeLinecap="round"
            opacity="0.45"
          />
          <path
            className="festive-sparkle-a"
            d="M9 14L9.9 16.2L12.1 17.1L9.9 18L9 20.2L8.1 18L5.9 17.1L8.1 16.2Z"
            fill="var(--festive-gold-bright)"
          />
          <path
            className="festive-sparkle-b"
            d="M19.5 10L20.2 11.7L21.9 12.4L20.2 13.1L19.5 14.8L18.8 13.1L17.1 12.4L18.8 11.7Z"
            fill="var(--festive-gold)"
          />
          <path
            className="festive-sparkle-a"
            d="M27.5 22.8L28 24L29.2 24.5L28 25L27.5 26.2L27 25L25.8 24.5L27 24Z"
            fill="var(--festive-line-frost)"
          />
          <circle className="festive-sparkle-b" cx="15.5" cy="23.2" r="1.1" fill="var(--festive-berry)" opacity="0.85" />
        </g>
      )}

      {/* Sleigh runner & golden struts */}
      <path
        d="M33 26.8H57.8C61.2 26.8 63.6 24.5 63.6 21.5C63.6 20 62.3 19.2 61 19.9"
        stroke="var(--festive-gold-bright)"
        strokeWidth="1.55"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M39.5 26.5L40.8 22.2M52.5 26.5L53.6 22.2"
        stroke="var(--festive-gold)"
        strokeWidth="1.35"
        strokeLinecap="round"
      />

      {/* Sleigh hull with warm champagne-gold glow & ruby trim */}
      <path
        d="M34.2 13.4C36.2 13.4 37.2 15.2 38.1 18.4C39 21.3 40.5 22.2 43.7 22.2H54.8C57.1 22.2 58.6 20.4 59.2 17.4C56.4 18.5 53.9 18.5 51.5 18.1H41.5C39.3 18.1 37.8 16.5 36.7 13.9"
        fill="var(--festive-gold-soft)"
        stroke="var(--festive-gold-bright)"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M40.5 20.4H55.2" stroke="var(--festive-berry)" strokeWidth="1.15" strokeLinecap="round" opacity="0.9" />

      {/* Gift parcels with festive ribbons */}
      <rect x="40.5" y="12.2" width="6.2" height="5.4" rx="1" fill="var(--festive-pine-soft)" stroke="var(--festive-pine)" strokeWidth="1.25" />
      <path d="M43.6 12.2V17.6M40.5 14.9H46.7" stroke="var(--festive-berry)" strokeWidth="1.05" />
      <rect x="47.8" y="13.8" width="4.8" height="3.8" rx="0.8" fill="var(--festive-berry-soft)" stroke="var(--festive-berry)" strokeWidth="1.15" />
      <path d="M50.2 13.8V17.6" stroke="var(--festive-gold-bright)" strokeWidth="1" />

      {/* Glowing golden rein arc */}
      <path d="M58.8 18Q71.8 21.4 85.2 15.4" stroke="var(--festive-gold-bright)" strokeWidth="1.05" strokeDasharray="2.6 1.8" strokeLinecap="round" opacity="0.92" />

      {/* Luminous leaping reindeer */}
      <path
        d="M76 16.8C80.8 15.8 86.8 15.8 91.6 15C94.3 14.4 96.3 11.9 97.6 9.8L103 9.3C104 9.3 104.3 10.3 103.3 11.1L99.3 12.6C97.8 14.2 96.5 16.4 94.4 17.9C89.4 19.2 83 19.2 78.3 18.8Z"
        fill="var(--festive-pine-soft)"
      />
      <g stroke="var(--festive-pine)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M76 16.8L73.4 15" />
        <path d="M76 16.8C80.8 15.8 86.8 15.8 91.6 15C94.3 14.4 96.3 11.9 97.6 9.8L103 9.3C104 9.3 104.3 10.3 103.3 11.1L99.3 12.6C97.8 14.2 96.5 16.4 94.4 17.9C89.4 19.2 83 19.2 78.3 18.8" />
        <path d="M97 9.6L95.2 8.2" strokeWidth="1.25" />
        <path d="M78.6 18.7L73.5 24.4L70.7 25.5" />
        <path d="M81.4 18.9L77.6 24.9L75.2 26.4" opacity="0.82" />
        <path d="M93.3 17.5L98.4 21.9L102 21" />
        <path d="M91.4 18.2L94.9 23.9L98.1 24.1" opacity="0.82" />
      </g>

      {/* Branching golden antlers */}
      <g stroke="var(--festive-gold-bright)" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
        <path d="M97.8 9.2C97 6.2 95.3 4.2 92.8 3.3" />
        <path d="M95.9 6.1L98.1 4.1M94.5 4.8L95.5 2.7" />
        <path d="M98.6 9C99.4 6.6 100.8 5.1 102.6 4.4" />
      </g>

      {/* Radiant crimson Rudolph nose beacon */}
      <circle className={showTrail ? "festive-rudolph-glow" : undefined} cx="104.6" cy="9.8" r="5.2" fill="var(--festive-berry)" opacity="0.28" />
      <circle className={showTrail ? "festive-rudolph-glow" : undefined} cx="104.6" cy="9.8" r="2.9" fill="var(--festive-berry)" opacity="0.48" />
      <circle cx="104.6" cy="9.8" r="1.6" fill="var(--festive-berry)" />
      <circle cx="104.1" cy="9.3" r="0.55" fill="#fff" opacity="0.85" />
    </svg>
  )
}

/**
 * Scene 2 — Polar Express Holiday Steam Train:
 * ruby-and-gold locomotive with glowing headlight, billowing stardust steam puffs,
 * and an evergreen gift tender car rolling down the winter track.
 */
function PolarExpressTrainSvg({ className, showSteam = true }: { className?: string; showSteam?: boolean }) {
  return (
    <svg viewBox="0 0 116 32" fill="none" className={className} aria-hidden="true">
      {/* Headlight beam cone */}
      <path d="M99 16L115 11V24L99 19.5Z" fill="var(--festive-glow-gold)" opacity="0.28" />

      {/* Billowing stardust steam puffs */}
      {showSteam && (
        <g>
          <circle className="festive-sparkle-a" cx="84" cy="7.5" r="2.3" fill="var(--festive-line-frost)" opacity="0.62" />
          <circle className="festive-sparkle-b" cx="76" cy="5.5" r="3" fill="var(--festive-line-frost)" opacity="0.46" />
          <circle className="festive-sparkle-a" cx="66.5" cy="4.8" r="3.4" fill="var(--festive-gold-bright)" opacity="0.32" />
          <path className="festive-sparkle-b" d="M56 3.5L56.8 5.4L58.7 6.2L56.8 7L56 8.9L55.2 7L53.3 6.2L55.2 5.4Z" fill="var(--festive-gold-bright)" />
        </g>
      )}

      {/* Evergreen gift car (rear) */}
      <rect x="13" y="15.5" width="22" height="9" rx="1.6" fill="var(--festive-pine-soft)" stroke="var(--festive-pine)" strokeWidth="1.4" />
      <path d="M13 18.6H35" stroke="var(--festive-gold-bright)" strokeWidth="1" opacity="0.85" />
      {/* Stacked festive gifts inside the car */}
      <rect x="16.5" y="10.8" width="6.5" height="4.7" rx="0.8" fill="var(--festive-berry-soft)" stroke="var(--festive-berry)" strokeWidth="1.2" />
      <path d="M19.75 10.8V15.5" stroke="var(--festive-gold-bright)" strokeWidth="1" />
      <rect x="24.5" y="11.6" width="7" height="3.9" rx="0.8" fill="var(--festive-gold-soft)" stroke="var(--festive-gold-bright)" strokeWidth="1.2" />
      <path d="M28 11.6V15.5" stroke="var(--festive-berry)" strokeWidth="1" />

      {/* Coupler between gift car & caboose/locomotive */}
      <path d="M35.5 22H42" stroke="var(--festive-gold)" strokeWidth="1.4" strokeLinecap="round" />

      {/* Second miniature snow-pine car */}
      <rect x="42.5" y="15.5" width="18.5" height="9" rx="1.6" fill="var(--festive-gold-soft)" stroke="var(--festive-gold-bright)" strokeWidth="1.35" />
      <path d="M48 15.5L51.8 9.8L55.6 15.5" stroke="var(--festive-pine)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="51.8" cy="8.5" r="1.2" fill="var(--festive-gold-bright)" />
      <path d="M61.5 22H67" stroke="var(--festive-gold)" strokeWidth="1.4" strokeLinecap="round" />

      {/* Ruby & gold locomotive */}
      <rect x="67" y="10.5" width="12.5" height="14" rx="1.6" fill="var(--festive-berry-soft)" stroke="var(--festive-berry)" strokeWidth="1.45" />
      <path d="M65.5 10.5H81" stroke="var(--festive-gold-bright)" strokeWidth="1.6" strokeLinecap="round" />
      {/* Warm illuminated cab window */}
      <rect x="69.8" y="13" width="6.8" height="4.6" rx="0.8" fill="var(--festive-gold-bright)" opacity="0.82" />
      {/* Boiler & smokestack */}
      <rect x="79.5" y="14.5" width="18" height="10" rx="2" fill="var(--festive-pine-soft)" stroke="var(--festive-pine)" strokeWidth="1.45" />
      <path d="M84 14.5V24.5M91 14.5V24.5" stroke="var(--festive-gold-bright)" strokeWidth="1.05" opacity="0.82" />
      <path d="M89.5 14.5V10.5H93.5V14.5" fill="var(--festive-gold-soft)" stroke="var(--festive-gold-bright)" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M88.3 10.5H94.7" stroke="var(--festive-gold-bright)" strokeWidth="1.5" strokeLinecap="round" />
      {/* Cowcatcher */}
      <path d="M97.5 21.5L103 24.5H97.5Z" fill="var(--festive-gold-soft)" stroke="var(--festive-gold-bright)" strokeWidth="1.25" strokeLinejoin="round" />
      {/* Glowing headlight */}
      <circle className="festive-rudolph-glow" cx="98.2" cy="17.6" r="3" fill="var(--festive-gold-bright)" opacity="0.45" />
      <circle cx="98.2" cy="17.6" r="1.4" fill="var(--festive-gold-bright)" />

      {/* Rolling wheels */}
      <g stroke="var(--festive-gold-bright)" strokeWidth="1.35" fill="var(--canvas)">
        <circle cx="19" cy="26.2" r="2.4" />
        <circle cx="29.5" cy="26.2" r="2.4" />
        <circle cx="47.5" cy="26.2" r="2.3" />
        <circle cx="56" cy="26.2" r="2.3" />
        <circle cx="72.5" cy="26.2" r="2.8" />
        <circle cx="83.5" cy="26.2" r="2.4" />
        <circle cx="93" cy="26.2" r="2.4" />
      </g>
    </svg>
  )
}

/**
 * Scene 3 — Skiing Frost Snowman:
 * joyful Scandinavian winter snowman carving forward on golden skis with a
 * fluttering crimson scarf, top hat, and sparkling ice-crystal spray behind.
 */
function SkiingSnowmanSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 116 32" fill="none" className={className} aria-hidden="true">
      {/* Crisp ski wake & sparkling snow spray */}
      <path d="M10 26.8H54" stroke="var(--festive-line-frost)" strokeWidth="1.1" strokeDasharray="6 4" strokeLinecap="round" opacity="0.6" />
      <path className="festive-sparkle-a" d="M22 18L22.9 20.1L25 21L22.9 21.9L22 24L21.1 21.9L19 21L21.1 20.1Z" fill="var(--festive-line-frost)" />
      <path className="festive-sparkle-b" d="M36 12L36.7 13.7L38.4 14.4L36.7 15.1L36 16.8L35.3 15.1L33.6 14.4L35.3 13.7Z" fill="var(--festive-gold-bright)" />
      <circle className="festive-sparkle-a" cx="44" cy="23.5" r="1.3" fill="var(--festive-line-frost)" opacity="0.8" />
      <circle className="festive-sparkle-b" cx="31" cy="24.2" r="1.1" fill="var(--festive-gold-bright)" opacity="0.75" />

      {/* Fluttering crimson scarf tail */}
      <path d="M62.5 14.2C56.5 13 51.5 15.2 46 13.6C48.5 16.6 54.5 17.2 61.5 16.2" fill="var(--festive-berry-soft)" stroke="var(--festive-berry)" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />

      {/* Golden curved skis */}
      <path d="M51 27.2H82.5C85.5 27.2 87.8 25.4 88.5 23.2" stroke="var(--festive-gold-bright)" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M55 24.8H84.5C87 24.8 89 23.3 89.6 21.4" stroke="var(--festive-gold)" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />

      {/* Leaning snowman body */}
      <circle cx="66.5" cy="20.4" r="5.6" fill="var(--festive-pine-soft)" stroke="var(--festive-line-frost)" strokeWidth="1.5" />
      <circle cx="69" cy="11.2" r="4" fill="var(--festive-pine-soft)" stroke="var(--festive-line-frost)" strokeWidth="1.5" />

      {/* Festive top hat */}
      <path d="M64.2 7.8L74.2 6.8" stroke="var(--festive-pine)" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M66.2 7.4L67 3.2L72.8 2.6L72.2 6.8Z" fill="var(--festive-pine-soft)" stroke="var(--festive-pine)" strokeWidth="1.35" strokeLinejoin="round" />
      <path d="M66.4 6.2L72.4 5.6" stroke="var(--festive-berry)" strokeWidth="1.2" />

      {/* Carrot nose & sparkling eye */}
      <path d="M72.8 11L76.6 11.7L72.6 12.6Z" fill="var(--festive-gold-bright)" />
      <circle cx="71.1" cy="10.2" r="0.85" fill="var(--festive-pine)" />
      {/* Scarf collar & buttons */}
      <path d="M64.4 14.6C67 15.6 70.5 15.4 72.8 14.4" stroke="var(--festive-berry)" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="67.5" cy="18.8" r="0.95" fill="var(--festive-berry)" />
      <circle cx="66.8" cy="21.7" r="0.95" fill="var(--festive-pine)" />

      {/* Dynamic ski pole */}
      <path d="M69 17.8L78 19.2L71 27" stroke="var(--festive-gold-bright)" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
      {/* Floating gift riding on back */}
      <rect x="55.5" y="16.8" width="5.2" height="5" rx="0.9" fill="var(--festive-gold-soft)" stroke="var(--festive-gold-bright)" strokeWidth="1.15" />
      <path d="M58.1 16.8V21.8" stroke="var(--festive-berry)" strokeWidth="1" />
    </svg>
  )
}

/**
 * Scene 4 — Shooting Star & Floating Gift Express:
 * radiant comet star pulling three gently bobbing ruby, evergreen & gold gift parcels
 * on an aurora stardust ribbon.
 */
function ShootingStarGiftsSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 116 32" fill="none" className={className} aria-hidden="true">
      {/* Dual aurora comet tail */}
      <path d="M4 17.5C28 19.5 54 14 88 14.5" stroke="var(--festive-gold-bright)" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="18 5" opacity="0.72" />
      <path d="M12 22C34 21 58 18 88 16.5" stroke="var(--festive-pine)" strokeWidth="1.15" strokeLinecap="round" opacity="0.58" />
      <path d="M18 12.5C38 14.5 60 11.5 88 12.8" stroke="var(--festive-line-frost)" strokeWidth="1" strokeLinecap="round" opacity="0.52" />

      {/* Gift parcel 1 (ruby) */}
      <g transform="translate(22 11) rotate(-8)">
        <rect x="0" y="3" width="10" height="9" rx="1.6" fill="var(--festive-berry-soft)" stroke="var(--festive-berry)" strokeWidth="1.35" />
        <path d="M5 3V12M0 7.5H10" stroke="var(--festive-gold-bright)" strokeWidth="1.15" />
        <path d="M5 3C3.5 0.5 1.8 1.5 3.2 3M5 3C6.5 0.5 8.2 1.5 6.8 3" stroke="var(--festive-gold-bright)" strokeWidth="1.1" strokeLinecap="round" />
      </g>

      {/* Gift parcel 2 (evergreen) */}
      <g transform="translate(42 9) rotate(6)">
        <rect x="0" y="3" width="11" height="9.5" rx="1.6" fill="var(--festive-pine-soft)" stroke="var(--festive-pine)" strokeWidth="1.4" />
        <path d="M5.5 3V12.5M0 7.7H11" stroke="var(--festive-berry)" strokeWidth="1.15" />
        <path d="M5.5 3C4 0.4 2.2 1.4 3.6 3M5.5 3C7 0.4 8.8 1.4 7.4 3" stroke="var(--festive-berry)" strokeWidth="1.1" strokeLinecap="round" />
      </g>

      {/* Gift parcel 3 (champagne gold) */}
      <g transform="translate(63 11.5) rotate(-5)">
        <rect x="0" y="3" width="10.5" height="9" rx="1.6" fill="var(--festive-gold-soft)" stroke="var(--festive-gold-bright)" strokeWidth="1.35" />
        <path d="M5.25 3V12M0 7.5H10.5" stroke="var(--festive-pine)" strokeWidth="1.15" />
        <path d="M5.25 3C3.8 0.5 2.1 1.5 3.5 3M5.25 3C6.7 0.5 8.4 1.5 7 3" stroke="var(--festive-pine)" strokeWidth="1.1" strokeLinecap="round" />
      </g>

      {/* Leading radiant North Star comet */}
      <circle className="festive-rudolph-glow" cx="95" cy="14.8" r="8.5" fill="var(--festive-glow-gold)" opacity="0.48" />
      <path
        className="festive-sparkle-a"
        d="M95 4.2L97.5 12.3L105.6 14.8L97.5 17.3L95 25.4L92.5 17.3L84.4 14.8L92.5 12.3Z"
        fill="var(--festive-gold-bright)"
      />
      <circle cx="95" cy="14.8" r="2.1" fill="#ffffff" opacity="0.92" />

      {/* Trailing starlight sparks */}
      <path className="festive-sparkle-b" d="M14 9L14.8 11L16.8 11.8L14.8 12.6L14 14.6L13.2 12.6L11.2 11.8L13.2 11Z" fill="var(--festive-gold-bright)" />
      <circle className="festive-sparkle-a" cx="35.5" cy="24.5" r="1.2" fill="var(--festive-line-frost)" />
      <circle className="festive-sparkle-b" cx="79.5" cy="8.5" r="1.25" fill="var(--festive-berry)" />
    </svg>
  )
}

export type ChristmasParadeScene = "sleigh" | "train" | "snowman" | "gifts"

const PARADE_SCENES: readonly ChristmasParadeScene[] = ["sleigh", "train", "snowman", "gifts"]

/**
 * Pure-CSS 4-scene relay delays across an 18.4s cycle (4.6s per scene):
 * Scene 0 glides across immediately (`t = 0..4.2s`), followed seamlessly by
 * scenes 1, 2, 3 with zero gaps, zero overlap, and zero React re-renders.
 */
const PARADE_DELAYS = ["-0.4s", "-14.2s", "-9.6s", "-5.0s"] as const

function renderParadeScene(scene: ChristmasParadeScene, className: string) {
  switch (scene) {
    case "sleigh":
      return <ReindeerSleighSvg className={className} />
    case "train":
      return <PolarExpressTrainSvg className={className} />
    case "snowman":
      return <SkiingSnowmanSvg className={className} />
    case "gifts":
      return <ShootingStarGiftsSvg className={className} />
  }
}

/**
 * Full-workspace Aurora Winter Nights backdrop:
 * - Flowing Northern Lights canopy at the top edge
 * - Full-width breathing fairy lights garland with perfectly circular glowing jewel bulbs
 * - Lush corner pine & holly boughs with hanging gold ornaments
 * - Mask-cutout edge snowfall that frames the top sky and outer gutters
 *   while staying 100% transparent over the central reading column
 */
export function ChristmasChatBackdrop() {
  const active = useChristmasThemeActive()
  if (!active) return null

  return (
    <div
      data-testid="christmas-chat-decor"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      {/* Flowing Northern Lights aurora canopy at top edge */}
      <div className="festive-aurora-canopy absolute inset-x-0 top-0 h-56 overflow-hidden">
        <span className="festive-aurora-ribbon-a" />
        <span className="festive-aurora-ribbon-b" />
      </div>

      {/* Mask-cutout desktop gutter snowfall (hidden on mobile/narrow viewports) */}
      <div data-testid="christmas-snowfall" className="festive-snow-layer hidden lg:block absolute inset-0 overflow-hidden">
        {SNOW_PARTICLES.map((particle, index) => (
          <span
            key={index}
            className="festive-snow-fall absolute -top-6"
            style={{
              left: particle.left,
              width: `${particle.size}px`,
              height: `${particle.size}px`,
              opacity: particle.opacity,
              "--snow-duration": particle.duration,
              "--snow-delay": particle.delay,
              "--snow-drift": particle.drift,
            } as CSSProperties}
          >
            {particle.kind === "crystal" ? (
              <MinimalSnowflake className="size-full" />
            ) : (
              <span className="festive-snow-orb block size-full rounded-full" />
            )}
          </span>
        ))}
      </div>

      {/* Full-width breathing fairy lights garland draped cleanly along the top edge */}
      <div
        data-testid="christmas-fairy-lights"
        className="absolute inset-x-0 top-0 h-[34px] overflow-visible"
      >
        <svg
          viewBox="0 0 1200 28"
          preserveAspectRatio="none"
          fill="none"
          className="absolute inset-x-0 top-0 h-[24px] w-full"
        >
          <path
            d="M-6 2 Q180 22 380 8 T780 8 T1206 2"
            stroke="var(--festive-gold)"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.72"
          />
        </svg>
        {FAIRY_BULBS.map((bulb, index) => (
          <span
            key={index}
            className="absolute -translate-x-1/2"
            style={{ left: `${bulb.x}%`, top: `${bulb.y - 4}px` }}
          >
            <svg viewBox="0 0 24 24" fill="none" className={`festive-bulb-${bulb.phase} size-6 overflow-visible`}>
              <line x1="12" y1="0" x2="12" y2="5.5" stroke="var(--festive-gold)" strokeWidth="1.2" opacity="0.78" />
              <rect x="10.2" y="5" width="3.6" height="2" rx="0.6" fill="var(--festive-gold)" opacity="0.85" />
              <circle className="festive-bulb-halo" cx="12" cy="11.5" r="9.5" fill={bulb.glow} />
              <ellipse cx="12" cy="11.4" rx="3.2" ry="4.4" fill={bulb.color} />
              <circle cx="10.9" cy="9.7" r="1.05" fill="#ffffff" opacity="0.9" />
            </svg>
          </span>
        ))}
      </div>

      {/* Top-left evergreen pine & crimson holly bough with hanging winter crystal */}
      <svg
        viewBox="0 0 210 88"
        fill="none"
        className="hidden sm:block absolute left-0 top-0 h-[88px] w-[210px] opacity-85 dark:opacity-80"
      >
        <path
          d="M-2 8C42 15 86 18 142 10"
          stroke="var(--festive-pine)"
          strokeWidth="1.65"
          strokeLinecap="round"
        />
        <g stroke="var(--festive-pine)" strokeWidth="1.35" strokeLinecap="round" opacity="0.9">
          <path d="M14 10L5 22M20 11L16 25" />
          <path d="M38 13L30 26M46 13.8L42 27" />
          <path d="M62 14.5L56 26.5M70 14.5L68 26" />
          <path d="M88 14L83 24M97 13.5L95 23" />
          <path d="M114 12.2L111 21M124 11.5L124 19.5" />
          <path d="M26 11.5L32 4M52 14L59 5.5M80 14.2L86 6.2M108 12.6L114 5.5" />
        </g>
        <circle cx="28" cy="17.5" r="3" fill="var(--festive-berry)" />
        <circle cx="34.8" cy="20.4" r="2.7" fill="var(--festive-berry)" opacity="0.9" />
        <circle cx="29.8" cy="24.2" r="2.6" fill="var(--festive-berry)" opacity="0.95" />
        <circle cx="27" cy="16.5" r="0.85" fill="#fff" opacity="0.8" />
        <circle cx="34" cy="19.5" r="0.75" fill="#fff" opacity="0.75" />
        <line x1="88" y1="14.5" x2="88" y2="31" stroke="var(--festive-gold-bright)" strokeWidth="1.05" opacity="0.85" />
        <g transform="translate(76 30) scale(1)" stroke="var(--festive-line-frost)" strokeWidth="1.4" strokeLinecap="round">
          <line x1="12" y1="3" x2="12" y2="21" />
          <line x1="4.4" y1="7.4" x2="19.6" y2="16.6" />
          <line x1="19.6" y1="7.4" x2="4.4" y2="16.6" />
          <circle cx="12" cy="12" r="2" fill="var(--festive-gold-bright)" stroke="none" />
        </g>
      </svg>

      {/* Top-right evergreen pine bough with ruby-and-gold bauble + radiant star */}
      <svg
        viewBox="0 0 210 88"
        fill="none"
        className="hidden sm:block absolute right-0 top-0 h-[88px] w-[210px] opacity-85 dark:opacity-80"
      >
        <path
          d="M212 8C168 15 124 18 68 10"
          stroke="var(--festive-pine)"
          strokeWidth="1.65"
          strokeLinecap="round"
        />
        <g stroke="var(--festive-pine)" strokeWidth="1.35" strokeLinecap="round" opacity="0.9">
          <path d="M196 10L205 22M190 11L194 25" />
          <path d="M172 13L180 26M164 13.8L168 27" />
          <path d="M148 14.5L154 26.5M140 14.5L142 26" />
          <path d="M122 14L127 24M113 13.5L115 23" />
          <path d="M96 12.2L99 21M86 11.5L86 19.5" />
          <path d="M184 11.5L178 4M158 14L151 5.5M130 14.2L124 6.2M102 12.6L96 5.5" />
        </g>
        <line x1="164" y1="14" x2="164" y2="31" stroke="var(--festive-gold-bright)" strokeWidth="1.1" opacity="0.9" />
        <path d="M161 31.5H167" stroke="var(--festive-gold-bright)" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="164" cy="43" r="11" fill="var(--festive-gold-soft)" stroke="var(--festive-gold-bright)" strokeWidth="1.35" />
        <path
          d="M164 36.2L165.4 41.6L170.8 43L165.4 44.4L164 49.8L162.6 44.4L157.2 43L162.6 41.6Z"
          fill="var(--festive-berry)"
          opacity="0.9"
        />
        <circle cx="160.2" cy="38.8" r="1.4" fill="#fff" opacity="0.55" />
        <line x1="120" y1="14" x2="120" y2="27" stroke="var(--festive-gold-bright)" strokeWidth="1" opacity="0.85" />
        <path
          className="festive-bulb-2"
          d="M120 25.5L122 31.3L127.8 33.3L122 35.3L120 41.1L118 35.3L112.2 33.3L118 31.3Z"
          fill="var(--festive-gold-bright)"
        />
      </svg>
    </div>
  )
}

/**
 * Illuminated Nordic Christmas tree mounted in the bottom-right corner of the
 * session sidebar (`z-0`, `pointer-events-none`).
 */
export function ChristmasSidebarTree() {
  const active = useChristmasThemeActive()
  if (!active) return null

  return (
    <div
      data-testid="christmas-sidebar-tree"
      aria-hidden="true"
      className="pointer-events-none absolute right-2 bottom-2 z-0 h-32 w-28 select-none opacity-45 dark:opacity-50"
    >
      <svg viewBox="0 0 120 136" fill="none" className="size-full">
        <ellipse cx="70" cy="118" rx="38" ry="10" fill="var(--festive-pine-soft)" />
        <path
          d="M22 121C42 114 90 113 114 122"
          stroke="var(--festive-line-frost)"
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.55"
        />
        <path
          d="M70 30L50 56H59L43 80H53L36 108H104L87 80H97L81 56H90L70 30Z"
          fill="var(--festive-pine-soft)"
        />
        <g stroke="var(--festive-pine)" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <path d="M70 30V116M61 116H79" />
          <path d="M51 55L70 31L89 55" />
          <path d="M43 80L70 50L97 80" />
          <path d="M36 107L70 72L104 107" />
        </g>
        <path
          d="M55 54Q70 61 85 53M48 79Q70 88 92 78M42 104Q70 113 98 103"
          stroke="var(--festive-gold)"
          strokeWidth="1.05"
          strokeDasharray="2.5 2.5"
          strokeLinecap="round"
          opacity="0.72"
        />
        <g className="festive-tree-star">
          <circle cx="70" cy="21" r="10.5" fill="var(--festive-glow-gold)" opacity="0.45" />
          <path
            d="M70 11L72.3 18.7L80 21L72.3 23.3L70 31L67.7 23.3L60 21L67.7 18.7Z"
            fill="var(--festive-gold-bright)"
          />
        </g>
        <g className="festive-bulb-1">
          <circle cx="62" cy="52" r="5" fill="var(--festive-glow-berry)" opacity="0.42" />
          <circle cx="62" cy="52" r="2.4" fill="var(--festive-berry)" />
        </g>
        <g className="festive-bulb-2">
          <circle cx="79" cy="60" r="5" fill="var(--festive-glow-gold)" opacity="0.45" />
          <circle cx="79" cy="60" r="2.3" fill="var(--festive-gold-bright)" />
        </g>
        <g className="festive-bulb-3">
          <circle cx="56" cy="76" r="5" fill="var(--festive-glow-frost)" opacity="0.42" />
          <circle cx="56" cy="76" r="2.3" fill="var(--festive-line-frost)" />
        </g>
        <g className="festive-bulb-4">
          <circle cx="82" cy="83" r="5.5" fill="var(--festive-glow-berry)" opacity="0.42" />
          <circle cx="82" cy="83" r="2.6" fill="var(--festive-berry)" />
        </g>
        <g className="festive-bulb-2">
          <circle cx="51" cy="100" r="5.5" fill="var(--festive-glow-gold)" opacity="0.45" />
          <circle cx="51" cy="100" r="2.5" fill="var(--festive-gold-bright)" />
        </g>
        <g className="festive-bulb-1">
          <circle cx="89" cy="101" r="5" fill="var(--festive-glow-frost)" opacity="0.42" />
          <circle cx="89" cy="101" r="2.4" fill="var(--festive-line-frost)" />
        </g>
        <g transform="translate(10 66) scale(0.88)" stroke="var(--festive-line-frost)" strokeWidth="1.35" strokeLinecap="round" opacity="0.72">
          <line x1="12" y1="3" x2="12" y2="21" />
          <line x1="4.2" y1="7.5" x2="19.8" y2="16.5" />
          <line x1="19.8" y1="7.5" x2="4.2" y2="16.5" />
        </g>
      </svg>
    </div>
  )
}

/**
 * Luminous Nordic pine & starlight crest shown above the new-session headline.
 */
export function ChristmasHeroCrest() {
  const active = useChristmasThemeActive()
  if (!active) return null

  return (
    <div
      data-testid="christmas-hero-crest"
      aria-hidden="true"
      className="pointer-events-none mb-2 flex items-center justify-center gap-3.5 select-none"
    >
      <span
        className="h-[1.5px] w-14 rounded-full"
        style={{ background: "linear-gradient(90deg, transparent, var(--festive-gold-bright))" }}
      />
      <svg viewBox="0 0 16 16" fill="none" className="size-3.5 shrink-0 opacity-85">
        <path d="M8 1.5L9.3 6.7L14.5 8L9.3 9.3L8 14.5L6.7 9.3L1.5 8L6.7 6.7Z" fill="var(--festive-gold-bright)" />
      </svg>
      <svg viewBox="0 0 48 48" fill="none" className="size-12 shrink-0">
        <circle cx="24" cy="24" r="20" fill="var(--festive-pine-soft)" />
        <g className="festive-tree-star">
          <circle cx="24" cy="8.2" r="6" fill="var(--festive-glow-gold)" opacity="0.5" />
          <path
            d="M24 2.8L25.4 6.8L29.4 8.2L25.4 9.6L24 13.6L22.6 9.6L18.6 8.2L22.6 6.8Z"
            fill="var(--festive-gold-bright)"
          />
        </g>
        <path
          d="M24 14L15 24H19L12 32.5H16.5L10 40H38L31.5 32.5H36L29 24H33L24 14Z"
          fill="var(--festive-pine-soft)"
        />
        <line x1="24" y1="15" x2="24" y2="43" stroke="var(--festive-pine)" strokeWidth="1.4" opacity="0.7" strokeLinecap="round" />
        <line x1="18" y1="43" x2="30" y2="43" stroke="var(--festive-gold-bright)" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M16.5 23L24 14.5L31.5 23" stroke="var(--festive-pine)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M13 31.5L24 21L35 31.5" stroke="var(--festive-pine)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M9.5 39.5L24 27.5L38.5 39.5" stroke="var(--festive-pine)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        <circle className="festive-bulb-1" cx="20.5" cy="29.5" r="1.8" fill="var(--festive-berry)" />
        <circle className="festive-bulb-2" cx="28.5" cy="34.5" r="1.8" fill="var(--festive-gold-bright)" />
        <circle className="festive-bulb-3" cx="17.5" cy="36.5" r="1.65" fill="var(--festive-line-frost)" />
      </svg>
      <svg viewBox="0 0 16 16" fill="none" className="size-3.5 shrink-0 opacity-85">
        <path d="M8 1.5L9.3 6.7L14.5 8L9.3 9.3L8 14.5L6.7 9.3L1.5 8L6.7 6.7Z" fill="var(--festive-gold-bright)" />
      </svg>
      <span
        className="h-[1.5px] w-14 rounded-full"
        style={{ background: "linear-gradient(90deg, var(--festive-gold-bright), transparent)" }}
      />
    </div>
  )
}

/**
 * Running-state Christmas parade animation:
 * smoothly alternates across 4 holiday scenes in pure GPU CSS (zero React re-renders):
 * 1. Aurora Reindeer & Sleigh
 * 2. Polar Express Steam Train
 * 3. Skiing Frost Snowman
 * 4. Shooting Star & Floating Gift Express
 *
 * Uses strictly phrasing elements (`<span>`, `<svg>`) so it remains valid inside `<button>`.
 */
export function ChristmasSleighTrack({
  compact = false,
  startScene = "sleigh",
  className,
}: {
  compact?: boolean
  startScene?: ChristmasParadeScene
  className?: string
}) {
  const active = useChristmasThemeActive()
  // Latch the starting scene for the lifetime of this mounted track so mid-turn
  // status flips (thinking -> tool_use -> processing) never jump or teleport a gliding sprite.
  const [latchedScene] = useState<ChristmasParadeScene>(startScene)
  if (!active) return null

  const startIndex = Math.max(0, PARADE_SCENES.indexOf(latchedScene))
  const ordered = [
    ...PARADE_SCENES.slice(startIndex),
    ...PARADE_SCENES.slice(0, startIndex),
  ]
  const spriteClass = compact ? "h-5 w-[74px]" : "h-6.5 w-[96px]"

  return (
    <span
      data-testid="christmas-sleigh-track"
      aria-hidden="true"
      className={cn(
        "festive-sleigh-track pointer-events-none relative hidden sm:block shrink-0 select-none overflow-hidden rounded-full",
        compact ? "h-5.5 w-36" : "h-7 flex-1 min-w-[148px] max-w-[320px]",
        className,
      )}
    >
      {/* Frosted aurora sky horizon, twinkling stars & pine ridge silhouette */}
      <svg
        viewBox="0 0 300 32"
        preserveAspectRatio="none"
        fill="none"
        className="absolute inset-0 size-full"
      >
        <path d="M0 10 Q75 2 150 10 T300 8 L300 0 L0 0 Z" fill="var(--festive-aurora-a)" />
        <line x1="8" y1="28.5" x2="292" y2="28.5" stroke="var(--festive-gold-border)" strokeWidth="1.15" strokeDasharray="4 4" />
        <g stroke="var(--festive-pine)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.4">
          <path d="M34 28.5L39 18L44 28.5" />
          <path d="M108 28.5L112 21L116 28.5" />
          <path d="M188 28.5L193.5 17L199 28.5" />
          <path d="M254 28.5L258.5 20L263 28.5" />
        </g>
        <circle className="festive-sparkle-a" cx="72" cy="6.5" r="1.25" fill="var(--festive-gold-bright)" />
        <circle className="festive-sparkle-b" cx="152" cy="5" r="1.35" fill="var(--festive-line-frost)" />
        <circle className="festive-sparkle-a" cx="228" cy="7" r="1.15" fill="var(--festive-gold)" />
      </svg>

      {/* Pure-CSS 4-scene rotating holiday parade */}
      {ordered.map((scene, index) => (
        <span
          key={scene}
          data-parade-scene={scene}
          data-parade-lead={index === 0 ? "" : undefined}
          className="festive-sleigh-carrier absolute inset-0 flex items-center"
          style={{ animationDelay: PARADE_DELAYS[index] }}
        >
          <span className="festive-sleigh-bob inline-flex">
            {renderParadeScene(scene, spriteClass)}
          </span>
        </span>
      ))}
    </span>
  )
}

/**
 * One-shot festive completion medallion shown during the "Done" reveal:
 * glowing emerald medallion + animated checkmark + blooming golden star +
 * 6-particle radial festive starburst.
 */
export function ChristmasCompletedIcon({ className }: { className?: string }) {
  return (
    <svg
      data-testid="christmas-completed-icon"
      viewBox="0 0 28 28"
      fill="none"
      className={cn("size-6 shrink-0 overflow-visible", className)}
      aria-hidden="true"
    >
      <circle cx="13.5" cy="14.5" r="9.5" stroke="var(--festive-pine)" strokeWidth="1.65" fill="var(--festive-pine-soft)" />
      <path
        className="festive-check-draw"
        pathLength={1}
        d="M9.4 14.6L12.2 17.4L17.8 11.7"
        stroke="var(--festive-pine)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g className="festive-star-bloom">
        <circle cx="22.5" cy="6.2" r="5" fill="var(--festive-glow-gold)" opacity="0.55" />
        <path d="M22.5 1.8L23.7 5L26.9 6.2L23.7 7.4L22.5 10.6L21.3 7.4L18.1 6.2L21.3 5Z" fill="var(--festive-gold-bright)" />
      </g>
      <circle className="festive-burst-dot" style={{ "--burst-x": "-8px", "--burst-y": "-8px" } as CSSProperties} cx="9" cy="7" r="1.25" fill="var(--festive-berry)" />
      <circle className="festive-burst-dot" style={{ "--burst-x": "9px", "--burst-y": "-5px" } as CSSProperties} cx="21" cy="7" r="1.2" fill="var(--festive-gold-bright)" />
      <circle className="festive-burst-dot" style={{ "--burst-x": "10px", "--burst-y": "6px" } as CSSProperties} cx="23" cy="17" r="1.25" fill="var(--festive-line-frost)" />
      <circle className="festive-burst-dot" style={{ "--burst-x": "-9px", "--burst-y": "7px" } as CSSProperties} cx="6" cy="20" r="1.15" fill="var(--festive-gold)" />
      <path className="festive-burst-dot" style={{ "--burst-x": "1px", "--burst-y": "-10px" } as CSSProperties} d="M14 2.5L14.7 4.2L16.4 4.9L14.7 5.6L14 7.3L13.3 5.6L11.6 4.9L13.3 4.2Z" fill="var(--festive-gold-bright)" />
      <path className="festive-burst-dot" style={{ "--burst-x": "7px", "--burst-y": "9px" } as CSSProperties} d="M18.5 21.5L19.1 23L20.6 23.6L19.1 24.2L18.5 25.7L17.9 24.2L16.4 23.6L17.9 23Z" fill="var(--festive-berry)" />
    </svg>
  )
}

export type ChristmasCompletionScene = "sleigh-tree" | "train-arrival" | "gift-burst"

const COMPLETION_SCENES: readonly ChristmasCompletionScene[] = [
  "sleigh-tree",
  "train-arrival",
  "gift-burst",
]

let completionSceneCursor = 0

function nextCompletionScene(): ChristmasCompletionScene {
  const scene = COMPLETION_SCENES[completionSceneCursor % COMPLETION_SCENES.length]!
  completionSceneCursor += 1
  return scene
}

/**
 * One-shot arrival vignette shown beside "Done in X.Xs":
 * rotates across 3 festive celebration scenes (sleigh arriving at pine tree,
 * Polar Express pulling in, and glowing ribbon gift box burst) across turns.
 */
export function ChristmasCompletionVignette({
  scene,
  className,
  style,
}: {
  scene?: ChristmasCompletionScene
  className?: string
  style?: CSSProperties
}) {
  const active = useChristmasThemeActive()
  const [chosen] = useState<ChristmasCompletionScene>(() => scene ?? nextCompletionScene())
  if (!active) return null
  const activeScene = scene ?? chosen

  return (
    <div
      data-testid="christmas-completion-vignette"
      data-completion-scene={activeScene}
      aria-hidden="true"
      className={cn("pointer-events-none -my-1 hidden sm:flex items-center gap-1.5 select-none", className)}
      style={style}
    >
      <span
        className="h-[1.5px] w-8 rounded-full"
        style={{ background: "linear-gradient(90deg, transparent, var(--festive-gold-bright))" }}
      />
      {activeScene === "sleigh-tree" && (
        <>
          <div className="festive-sleigh-arrive">
            <ReindeerSleighSvg className="h-6.5 w-[90px]" showTrail={false} />
          </div>
          <svg viewBox="0 0 30 28" fill="none" className="size-7 shrink-0 overflow-visible">
            <g className="festive-star-bloom">
              <circle cx="15" cy="5.8" r="5" fill="var(--festive-glow-gold)" opacity="0.55" />
              <path d="M15 1.8L16.2 4.6L19 5.8L16.2 7L15 9.8L13.8 7L11 5.8L13.8 4.6Z" fill="var(--festive-gold-bright)" />
            </g>
            <path d="M15 10L9.5 16.5H12L7.5 22.5H22.5L18 16.5H20.5L15 10Z" fill="var(--festive-pine-soft)" />
            <path d="M10.5 16L15 10.5L19.5 16M8 22L15 15L22 22M15 11V25.5M11.5 25.5H18.5" stroke="var(--festive-pine)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="12.6" cy="18.2" r="1.25" fill="var(--festive-berry)" />
            <circle cx="17.2" cy="20.2" r="1.25" fill="var(--festive-gold-bright)" />
            <circle cx="14.6" cy="14.5" r="1.1" fill="var(--festive-line-frost)" />
            <circle className="festive-burst-dot" style={{ "--burst-x": "-8px", "--burst-y": "-7px" } as CSSProperties} cx="9" cy="6" r="1.2" fill="var(--festive-gold-bright)" />
            <circle className="festive-burst-dot" style={{ "--burst-x": "8px", "--burst-y": "-6px" } as CSSProperties} cx="21" cy="6" r="1.2" fill="var(--festive-berry)" />
            <circle className="festive-burst-dot" style={{ "--burst-x": "9px", "--burst-y": "3px" } as CSSProperties} cx="23" cy="13" r="1.15" fill="var(--festive-line-frost)" />
          </svg>
        </>
      )}
      {activeScene === "train-arrival" && (
        <>
          <div className="festive-sleigh-arrive">
            <PolarExpressTrainSvg className="h-6.5 w-[90px]" showSteam={false} />
          </div>
          <svg viewBox="0 0 28 28" fill="none" className="size-6.5 shrink-0 overflow-visible">
            <g className="festive-star-bloom">
              <circle cx="14" cy="12" r="6" fill="var(--festive-glow-gold)" opacity="0.52" />
              <path d="M14 4L15.8 10.2L22 12L15.8 13.8L14 20L12.2 13.8L6 12L12.2 10.2Z" fill="var(--festive-gold-bright)" />
            </g>
            <circle className="festive-burst-dot" style={{ "--burst-x": "-8px", "--burst-y": "-7px" } as CSSProperties} cx="8" cy="7" r="1.25" fill="var(--festive-line-frost)" />
            <circle className="festive-burst-dot" style={{ "--burst-x": "8px", "--burst-y": "-6px" } as CSSProperties} cx="20" cy="7" r="1.25" fill="var(--festive-berry)" />
          </svg>
        </>
      )}
      {activeScene === "gift-burst" && (
        <div className="festive-sleigh-arrive flex items-center gap-1">
          <svg viewBox="0 0 38 28" fill="none" className="h-6.5 w-[38px] overflow-visible">
            <g className="festive-star-bloom">
              <rect x="10" y="12" width="18" height="12" rx="2" fill="var(--festive-berry-soft)" stroke="var(--festive-berry)" strokeWidth="1.5" />
              <rect x="8.5" y="9" width="21" height="4" rx="1.2" fill="var(--festive-gold-soft)" stroke="var(--festive-gold-bright)" strokeWidth="1.4" />
              <path d="M19 9V24" stroke="var(--festive-gold-bright)" strokeWidth="1.5" />
              <path d="M19 9C16.8 5.2 13.2 6.8 15.8 9M19 9C21.2 5.2 24.8 6.8 22.2 9" stroke="var(--festive-gold-bright)" strokeWidth="1.35" strokeLinecap="round" />
            </g>
            <path className="festive-burst-dot" style={{ "--burst-x": "-10px", "--burst-y": "-8px" } as CSSProperties} d="M10 6L10.8 8L12.8 8.8L10.8 9.6L10 11.6L9.2 9.6L7.2 8.8L9.2 8Z" fill="var(--festive-gold-bright)" />
            <path className="festive-burst-dot" style={{ "--burst-x": "10px", "--burst-y": "-8px" } as CSSProperties} d="M28 6L28.8 8L30.8 8.8L28.8 9.6L28 11.6L27.2 9.6L25.2 8.8L27.2 8Z" fill="var(--festive-pine)" />
            <circle className="festive-burst-dot" style={{ "--burst-x": "0px", "--burst-y": "-11px" } as CSSProperties} cx="19" cy="5" r="1.4" fill="var(--festive-line-frost)" />
          </svg>
        </div>
      )}
    </div>
  )
}

/**
 * Calm, completely static Nordic check-and-star badge shown once the turn settles
 * into "Waiting for your input" (zero idle compositor cost).
 */
export function ChristmasReadyIcon({ className }: { className?: string }) {
  return (
    <svg
      data-testid="christmas-ready-icon"
      viewBox="0 0 22 22"
      fill="none"
      className={cn("size-4.5 shrink-0", className)}
      aria-hidden="true"
    >
      <circle cx="10.2" cy="11.5" r="7.4" stroke="var(--festive-pine)" strokeWidth="1.5" fill="var(--festive-pine-soft)" />
      <path d="M7.1 11.6L9.3 13.8L13.5 9.3" stroke="var(--festive-pine)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17.4 1.8L18.3 4L20.5 4.9L18.3 5.8L17.4 8L16.5 5.8L14.3 4.9L16.5 4Z" fill="var(--festive-gold-bright)" />
    </svg>
  )
}
