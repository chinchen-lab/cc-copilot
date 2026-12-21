import { useChristmasThemeActive } from "@/lib/christmasTheme"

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
