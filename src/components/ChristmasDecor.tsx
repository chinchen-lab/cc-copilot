import type { CSSProperties } from "react"
import { useChristmasThemeActive } from "@/lib/christmasTheme"
import { cn } from "@/lib/utils"

/**
 * Minimalist geometric 6-point winter crystal (1.2px hairline stroke matching
 * Cogpit's Lucide/Geist visual weight).
 */
function MinimalSnowflake({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <g stroke="var(--festive-line-frost, currentColor)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="12" y1="3" x2="12" y2="21" />
        <line x1="4.2" y1="7.5" x2="19.8" y2="16.5" />
        <line x1="19.8" y1="7.5" x2="4.2" y2="16.5" />
        <path d="M10.1 5.4L12 7.1L13.9 5.4" />
        <path d="M10.1 18.6L12 16.9L13.9 18.6" />
        <path d="M5.7 10.4L7.9 9.7L7.4 7.4" />
        <path d="M18.3 13.6L16.1 14.3L16.6 16.6" />
        <path d="M16.6 7.4L16.1 9.7L18.3 10.4" />
        <path d="M7.4 16.6L7.9 14.3L5.7 13.6" />
      </g>
    </svg>
  )
}

/**
 * Sculptural Scandinavian fine-line reindeer pulling a champagne-gold sleigh.
 * Built with 1.15–1.35px strokes to harmonize with Lucide icons and Geist UI.
 */
function ReindeerSleighSvg({ className, showTrail = true }: { className?: string; showTrail?: boolean }) {
  return (
    <svg viewBox="0 0 96 28" fill="none" className={className} aria-hidden="true">
      {/* Subtle trailing champagne-gold stardust motes */}
      {showTrail && (
        <g>
          <path
            className="festive-sparkle-a"
            d="M5 17.5L5.7 19.3L7.5 20L5.7 20.7L5 22.5L4.3 20.7L2.5 20L4.3 19.3Z"
            fill="var(--festive-gold)"
          />
          <path
            className="festive-sparkle-b"
            d="M11.5 11.5L12 13L13.5 13.5L12 14L11.5 15.5L11 14L9.5 13.5L11 13Z"
            fill="var(--festive-gold)"
          />
          <circle className="festive-sparkle-a" cx="14.2" cy="21.5" r="0.95" fill="var(--festive-line-frost)" />
        </g>
      )}

      {/* Sleigh runner & struts (warm champagne gold) */}
      <path
        d="M19 23.6H41.4C44.5 23.6 46.6 21.6 46.6 18.9C46.6 17.6 45.4 16.9 44.3 17.5"
        stroke="var(--festive-gold)"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M25 23.4L26.2 19.5M36.8 23.4L37.8 19.5"
        stroke="var(--festive-gold)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* Sleigh body */}
      <path
        d="M19.8 11.6C21.6 11.6 22.5 13.2 23.3 16.1C24.1 18.8 25.5 19.5 28.4 19.5H38.6C40.7 19.5 42.1 17.9 42.6 15.2C40.1 16.2 37.8 16.2 35.6 15.8H26.4C24.4 15.8 23.1 14.4 22.1 12.1"
        fill="var(--festive-gold-soft)"
        stroke="var(--festive-gold)"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Minimalist gift parcels tucked inside sleigh */}
      <rect
        x="25.6"
        y="10.6"
        width="5.6"
        height="4.9"
        rx="0.9"
        stroke="var(--festive-pine)"
        strokeWidth="1.15"
      />
      <path d="M28.4 10.6V15.5" stroke="var(--festive-berry)" strokeWidth="1" />
      <rect
        x="32.2"
        y="12.1"
        width="4.2"
        height="3.4"
        rx="0.7"
        stroke="var(--festive-berry)"
        strokeWidth="1.05"
      />

      {/* Delicate golden rein arc */}
      <path
        d="M42.3 15.8Q54.2 18.8 66.8 13.6"
        stroke="var(--festive-gold)"
        strokeWidth="0.95"
        strokeDasharray="2.2 1.6"
        strokeLinecap="round"
        opacity="0.88"
      />

      {/* Sculptural leaping reindeer (Nordic pine hairline) */}
      <g stroke="var(--festive-pine)" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
        {/* Tail flick */}
        <path d="M58 14.9L55.6 13.3" />
        {/* Back, proud neck, head & snout */}
        <path d="M58 14.9C62.4 14.1 68 14.1 72.6 13.4C75.1 12.9 76.9 10.6 78.1 8.6L83.2 8.2C84.2 8.2 84.5 9.1 83.6 9.8L79.8 11.2C78.4 12.6 77.2 14.6 75.2 16C70.5 17.2 64.5 17.2 60.2 16.8" />
        {/* Ear */}
        <path d="M77.5 8.5L75.9 7.3" strokeWidth="1.15" />
        {/* Dynamic airborne galloping legs */}
        <path d="M60.4 16.6L55.7 21.8L53.1 22.8" />
        <path d="M63 16.8L59.5 22.3L57.3 23.6" opacity="0.78" />
        <path d="M74.2 15.6L78.9 19.6L82.3 18.8" />
        <path d="M72.4 16.2L75.7 21.4L78.7 21.6" opacity="0.78" />
      </g>

      {/* Branching golden antlers */}
      <g stroke="var(--festive-gold)" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M78.3 8.1C77.5 5.4 76 3.6 73.7 2.8" />
        <path d="M76.5 5.3L78.5 3.5M75.2 4.1L76.1 2.2" />
        <path d="M79 7.9C79.7 5.8 81 4.4 82.6 3.8" />
      </g>

      {/* Subtle crimson Rudolph nose highlight */}
      <circle
        className={showTrail ? "festive-rudolph-glow" : undefined}
        cx="84.5"
        cy="8.7"
        r="3"
        fill="var(--festive-berry)"
        opacity="0.24"
      />
      <circle cx="84.5" cy="8.7" r="1.4" fill="var(--festive-berry)" />
    </svg>
  )
}

/**
 * Quiet Scandinavian line-art corner framing for the workspace canvas.
 * Sits strictly behind content (`z-0`, `pointer-events-none`) in the outer top corners
 * and hides on compact viewports so reading space stays completely unobstructed.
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
      {/* Top-left fine-line Nordic pine sprig & hanging crystal */}
      <svg
        viewBox="0 0 184 74"
        fill="none"
        className="hidden sm:block absolute left-0 top-0 h-[74px] w-[184px] opacity-55 dark:opacity-45"
      >
        <path
          d="M-2 6C34 11 72 14 118 9"
          stroke="var(--festive-pine)"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <g stroke="var(--festive-pine)" strokeWidth="1.05" strokeLinecap="round" opacity="0.82">
          <path d="M14 8.5L6 18M18 9.2L15 21" />
          <path d="M36 11L29 21.5M42 11.4L39 22.5" />
          <path d="M56 12L51 22M63 12L61 21.5" />
          <path d="M78 11.6L74 19.5M85 11.2L83.5 19" />
          <path d="M98 10.5L96 17.5M106 10L106 16" />
          <path d="M24 9.5L28 3.5M48 11.5L53 4.5M72 11.8L77 5.2M94 10.6L99 5" />
        </g>
        <circle cx="24" cy="14.5" r="2.1" fill="var(--festive-berry)" opacity="0.85" />
        <circle cx="29.4" cy="16.6" r="1.9" fill="var(--festive-berry)" opacity="0.72" />
        <circle cx="25.8" cy="19.6" r="1.8" fill="var(--festive-berry)" opacity="0.78" />
        <line x1="76" y1="12" x2="76" y2="25" stroke="var(--festive-gold)" strokeWidth="0.85" opacity="0.72" />
        <g transform="translate(65.5 24.5) scale(0.88)" stroke="var(--festive-line-frost)" strokeWidth="1.2" strokeLinecap="round">
          <line x1="12" y1="3.5" x2="12" y2="20.5" />
          <line x1="4.6" y1="7.8" x2="19.4" y2="16.2" />
          <line x1="19.4" y1="7.8" x2="4.6" y2="16.2" />
          <circle cx="12" cy="12" r="1.5" fill="var(--festive-gold)" stroke="none" />
        </g>
      </svg>

      {/* Top-right fine-line pine sprig & minimalist hanging geometric bauble + star */}
      <svg
        viewBox="0 0 184 74"
        fill="none"
        className="hidden sm:block absolute right-0 top-0 h-[74px] w-[184px] opacity-55 dark:opacity-45"
      >
        <path
          d="M186 6C150 11 112 14 66 9"
          stroke="var(--festive-pine)"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <g stroke="var(--festive-pine)" strokeWidth="1.05" strokeLinecap="round" opacity="0.82">
          <path d="M170 8.5L178 18M166 9.2L169 21" />
          <path d="M148 11L155 21.5M142 11.4L145 22.5" />
          <path d="M128 12L133 22M121 12L123 21.5" />
          <path d="M106 11.6L110 19.5M99 11.2L100.5 19" />
          <path d="M86 10.5L88 17.5M78 10L78 16" />
          <path d="M160 9.5L156 3.5M136 11.5L131 4.5M112 11.8L107 5.2M90 10.6L85 5" />
        </g>
        <line x1="146" y1="11.5" x2="146" y2="27" stroke="var(--festive-gold)" strokeWidth="0.9" opacity="0.8" />
        <path d="M143.5 27.5H148.5" stroke="var(--festive-gold)" strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="146" cy="37" r="9.2" stroke="var(--festive-gold)" strokeWidth="1.15" />
        <path
          d="M146 31.6L147.1 35.9L151.4 37L147.1 38.1L146 42.4L144.9 38.1L140.6 37L144.9 35.9Z"
          stroke="var(--festive-berry)"
          strokeWidth="0.95"
          strokeLinejoin="round"
          opacity="0.85"
        />
        <line x1="108" y1="11.5" x2="108" y2="22" stroke="var(--festive-gold)" strokeWidth="0.85" opacity="0.72" />
        <path
          d="M108 21.5L109.5 26.2L114.2 27.7L109.5 29.2L108 33.9L106.5 29.2L101.8 27.7L106.5 26.2Z"
          stroke="var(--festive-gold)"
          strokeWidth="1.05"
          strokeLinejoin="round"
        />
      </svg>

      {/* Whisper-quiet snowflakes in extra-wide desktop gutters only */}
      <div className="hidden 2xl:block">
        <MinimalSnowflake className="absolute left-5 top-40 size-4 opacity-25" />
        <MinimalSnowflake className="absolute right-5 top-56 size-4 opacity-25" />
      </div>
    </div>
  )
}

/**
 * Minimalist Scandinavian line-art pine & star crest shown above the new-session headline.
 */
export function ChristmasHeroCrest() {
  const active = useChristmasThemeActive()
  if (!active) return null

  return (
    <div
      data-testid="christmas-hero-crest"
      aria-hidden="true"
      className="pointer-events-none mb-1.5 flex items-center justify-center gap-3 select-none"
    >
      <span
        className="h-px w-10"
        style={{ background: "linear-gradient(90deg, transparent, var(--festive-gold-border))" }}
      />
      <svg viewBox="0 0 40 40" fill="none" className="size-9">
        <path
          d="M20 2.5L21.1 5.4L24 6.5L21.1 7.6L20 10.5L18.9 7.6L16 6.5L18.9 5.4Z"
          fill="var(--festive-gold)"
        />
        <line x1="20" y1="12.5" x2="20" y2="35.5" stroke="var(--festive-pine)" strokeWidth="1.1" opacity="0.45" strokeLinecap="round" />
        <line x1="15.5" y1="35.5" x2="24.5" y2="35.5" stroke="var(--festive-gold)" strokeWidth="1.2" opacity="0.7" strokeLinecap="round" />
        <path
          d="M14.5 18L20 12L25.5 18"
          stroke="var(--festive-pine)"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M11.5 24.5L20 16.5L28.5 24.5"
          stroke="var(--festive-pine)"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M8.5 31L20 21.5L31.5 31"
          stroke="var(--festive-pine)"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="17.2" cy="24.2" r="1.35" fill="var(--festive-berry)" opacity="0.9" />
        <circle cx="23.4" cy="28.2" r="1.35" fill="var(--festive-gold)" opacity="0.95" />
      </svg>
      <span
        className="h-px w-10"
        style={{ background: "linear-gradient(90deg, var(--festive-gold-border), transparent)" }}
      />
    </div>
  )
}

/**
 * Running-state Christmas animation: a minimalist Nordic reindeer & sleigh gliding
 * smoothly along a frosted winter horizon right beside the live agent status.
 */
export function ChristmasSleighTrack({ compact = false, className }: { compact?: boolean; className?: string }) {
  const active = useChristmasThemeActive()
  if (!active) return null

  return (
    <span
      data-testid="christmas-sleigh-track"
      aria-hidden="true"
      className={cn(
        "festive-sleigh-track pointer-events-none relative hidden sm:block shrink-0 select-none overflow-hidden",
        compact ? "-my-0.5 h-5 w-28" : "-my-1 h-7 flex-1 min-w-[116px] max-w-[260px]",
        className,
      )}
    >
      {/* Subtle snowy horizon & quiet distant pine silhouettes */}
      <svg
        viewBox="0 0 240 28"
        preserveAspectRatio="none"
        fill="none"
        className="absolute inset-0 size-full"
      >
        <line
          x1="4"
          y1="25"
          x2="236"
          y2="25"
          stroke="var(--festive-pine-border)"
          strokeWidth="1"
          strokeDasharray="3 4"
        />
        <g stroke="var(--festive-pine)" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" opacity="0.22">
          <path d="M36 25L40 17L44 25" />
          <path d="M124 25L127.5 19L131 25" />
          <path d="M196 25L200.5 16.5L205 25" />
        </g>
        <circle cx="84" cy="6" r="0.9" fill="var(--festive-gold)" opacity="0.35" />
        <circle cx="164" cy="5" r="1" fill="var(--festive-line-frost)" opacity="0.35" />
      </svg>

      {/* Smooth GPU-composited left-to-right sleigh runner */}
      <span className="festive-sleigh-carrier absolute inset-0 flex items-center">
        <span className="festive-sleigh-bob inline-flex">
          <ReindeerSleighSvg className={compact ? "h-5 w-[68px]" : "h-6.5 w-[88px]"} />
        </span>
      </span>
    </span>
  )
}

/**
 * One-shot festive completion medallion shown during the "Done" reveal:
 * a Nordic pine check stroke drawing smoothly beneath a blooming champagne-gold star.
 */
export function ChristmasCompletedIcon({ className }: { className?: string }) {
  return (
    <svg
      data-testid="christmas-completed-icon"
      viewBox="0 0 24 24"
      fill="none"
      className={cn("size-5 shrink-0", className)}
      aria-hidden="true"
    >
      <circle
        cx="11.5"
        cy="12.5"
        r="8.5"
        stroke="var(--festive-pine)"
        strokeWidth="1.45"
        fill="var(--festive-pine-soft)"
      />
      <path
        className="festive-check-draw"
        pathLength={1}
        d="M8 12.6L10.4 15L15.2 10.1"
        stroke="var(--festive-pine)"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Blooming 4-point champagne-gold star at top-right */}
      <g className="festive-star-bloom">
        <path
          d="M19 2.2L19.9 4.7L22.4 5.6L19.9 6.5L19 9L18.1 6.5L15.6 5.6L18.1 4.7Z"
          fill="var(--festive-gold)"
        />
      </g>
      {/* Subtle one-shot radial starlight motes */}
      <circle className="festive-burst-dot" cx="15.2" cy="2.6" r="0.9" fill="var(--festive-berry)" />
      <circle className="festive-burst-dot" cx="22.4" cy="9.4" r="0.9" fill="var(--festive-gold)" />
    </svg>
  )
}

/**
 * One-shot arrival vignette shown beside "Done in X.Xs":
 * the reindeer sleigh glides gently to a stop beside a glowing Nordic pine & star.
 */
export function ChristmasCompletionVignette({
  className,
  style,
}: {
  className?: string
  style?: CSSProperties
}) {
  const active = useChristmasThemeActive()
  if (!active) return null

  return (
    <div
      data-testid="christmas-completion-vignette"
      aria-hidden="true"
      className={cn("pointer-events-none -my-0.5 hidden sm:flex items-center gap-1 select-none", className)}
      style={style}
    >
      <span
        className="h-px w-6"
        style={{ background: "linear-gradient(90deg, transparent, var(--festive-gold-border))" }}
      />
      <div className="festive-sleigh-arrive">
        <ReindeerSleighSvg className="h-5.5 w-[74px]" showTrail={false} />
      </div>
      <svg viewBox="0 0 24 24" fill="none" className="size-5.5 shrink-0">
        <g className="festive-star-bloom">
          <path
            d="M12 1.8L12.9 4.1L15.2 5L12.9 5.9L12 8.2L11.1 5.9L8.8 5L11.1 4.1Z"
            fill="var(--festive-gold)"
          />
        </g>
        <path
          d="M8.5 13L12 9L15.5 13M6.5 17.8L12 12.2L17.5 17.8M12 9.5V21M9.2 21H14.8"
          stroke="var(--festive-pine)"
          strokeWidth="1.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="10.4" cy="15.2" r="1" fill="var(--festive-berry)" />
        <circle cx="13.8" cy="16.8" r="1" fill="var(--festive-gold)" />
      </svg>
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
      viewBox="0 0 20 20"
      fill="none"
      className={cn("size-4 shrink-0", className)}
      aria-hidden="true"
    >
      <circle
        cx="9.5"
        cy="10.5"
        r="7"
        stroke="var(--festive-pine)"
        strokeWidth="1.35"
        fill="var(--festive-pine-soft)"
      />
      <path
        d="M6.6 10.6L8.6 12.6L12.5 8.5"
        stroke="var(--festive-pine)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 1.8L16.7 3.7L18.6 4.4L16.7 5.1L16 7L15.3 5.1L13.4 4.4L15.3 3.7Z"
        fill="var(--festive-gold)"
      />
    </svg>
  )
}
