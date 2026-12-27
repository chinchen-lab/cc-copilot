import { useEffect, useRef, useState, type CSSProperties } from "react"
import {
  formatNewYearCountdown,
  useNewYearSeasonYear,
  useNewYearThemeActive,
  useNewYearThemeEnabled,
} from "@/lib/newYearTheme"
import { cn } from "@/lib/utils"

const MAX_TIMER_MS = 24 * 60 * 60 * 1000

const FALLBACK_GOLD = "var(--festive-gold, #b88416)"
const FALLBACK_GOLD_BRIGHT = "var(--festive-gold-bright, #daa426)"
const FALLBACK_GOLD_DEEP = "var(--festive-gold-deep, #8c5e08)"
const FALLBACK_GOLD_SOFT = "var(--festive-gold-soft, rgba(201, 148, 30, 0.11))"
const FALLBACK_GLOW_GOLD = "var(--festive-glow-gold, rgba(196, 144, 28, 0.34))"

interface AscendingFirework {
  left: string
  apexTop: string
  size: number
  duration: string
  delay: string
  variant: "chrysanthemum" | "willow"
}

/**
 * 6 sparse vertical ascending firework launch trails placed strictly in the outer
 * workspace gutters (container-gated at `>= 70rem` and edge-masked at 13% / 87%).
 * Long staggered cycles ensure only 1–2 minimalist golden trails ever launch and
 * bloom at once, keeping the central reading column 100% unobstructed.
 */
const ASCENDING_FIREWORKS: readonly AscendingFirework[] = [
  { left: "4.6%", apexTop: "18%", size: 78, duration: "10.8s", delay: "-1.6s", variant: "chrysanthemum" },
  { left: "9.2%", apexTop: "32%", size: 62, duration: "13.2s", delay: "-7.4s", variant: "willow" },
  { left: "6.4%", apexTop: "46%", size: 54, duration: "12.0s", delay: "-4.9s", variant: "chrysanthemum" },
  { left: "95.2%", apexTop: "20%", size: 80, duration: "11.4s", delay: "-3.8s", variant: "willow" },
  { left: "90.6%", apexTop: "35%", size: 64, duration: "13.8s", delay: "-9.6s", variant: "chrysanthemum" },
  { left: "93.2%", apexTop: "49%", size: 56, duration: "12.6s", delay: "-0.7s", variant: "willow" },
]

function formatProgressWidth(arrived: boolean, progress: number): string {
  if (arrived) return "100%"
  return `${Math.min(99.5, Math.max(0, progress * 100)).toFixed(2)}%`
}

function msUntilNextLocalMidnight(now: Date): number {
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0)
  return Math.max(1_000, Math.min(MAX_TIMER_MS, nextMidnight.getTime() - now.getTime()))
}

function useActiveSeasonYear(): number | null {
  const seasonYear = useNewYearSeasonYear()
  const [enabled] = useNewYearThemeEnabled()
  return enabled ? seasonYear : null
}

/** Minimalist architectural monochrome-gold radial firework SVG. */
function ArchitecturalFireworkSvg({
  variant,
  className,
}: {
  variant: "chrysanthemum" | "willow"
  className?: string
}) {
  if (variant === "willow") {
    return (
      <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
        <circle cx="40" cy="40" r="30" stroke={FALLBACK_GOLD} strokeWidth="0.9" strokeDasharray="3 5" opacity="0.72" />
        <circle cx="40" cy="40" r="19" stroke={FALLBACK_GOLD_BRIGHT} strokeWidth="1" strokeDasharray="6 4" opacity="0.86" />
        <g stroke={FALLBACK_GOLD_BRIGHT} strokeWidth="1.15" strokeLinecap="round">
          <line x1="40" y1="7" x2="40" y2="20" />
          <line x1="40" y1="60" x2="40" y2="73" />
          <line x1="7" y1="40" x2="20" y2="40" />
          <line x1="60" y1="40" x2="73" y2="40" />
          <line x1="16.7" y1="16.7" x2="26" y2="26" />
          <line x1="54" y1="54" x2="63.3" y2="63.3" />
          <line x1="63.3" y1="16.7" x2="54" y2="26" />
          <line x1="26" y1="54" x2="16.7" y2="63.3" />
        </g>
        <circle cx="40" cy="4" r="1.35" fill={FALLBACK_GOLD_BRIGHT} />
        <circle cx="76" cy="40" r="1.35" fill={FALLBACK_GOLD_BRIGHT} />
        <circle cx="40" cy="76" r="1.35" fill={FALLBACK_GOLD} />
        <circle cx="4" cy="40" r="1.35" fill={FALLBACK_GOLD} />
        <circle cx="40" cy="40" r="2.2" fill={FALLBACK_GOLD_BRIGHT} />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <g stroke={FALLBACK_GOLD_BRIGHT} strokeWidth="1.2" strokeLinecap="round">
        <line x1="40" y1="6" x2="40" y2="24" />
        <line x1="40" y1="56" x2="40" y2="74" />
        <line x1="6" y1="40" x2="24" y2="40" />
        <line x1="56" y1="40" x2="74" y2="40" />
        <line x1="16" y1="16" x2="28.5" y2="28.5" />
        <line x1="51.5" y1="51.5" x2="64" y2="64" />
        <line x1="64" y1="16" x2="51.5" y2="28.5" />
        <line x1="28.5" y1="51.5" x2="16" y2="64" />
      </g>
      <g stroke={FALLBACK_GOLD} strokeWidth="0.95" strokeLinecap="round" opacity="0.78">
        <line x1="27" y1="10" x2="33" y2="24" />
        <line x1="53" y1="10" x2="47" y2="24" />
        <line x1="70" y1="27" x2="56" y2="33" />
        <line x1="70" y1="53" x2="56" y2="47" />
        <line x1="53" y1="70" x2="47" y2="56" />
        <line x1="27" y1="70" x2="33" y2="56" />
        <line x1="10" y1="53" x2="24" y2="47" />
        <line x1="10" y1="27" x2="24" y2="33" />
      </g>
      <circle cx="40" cy="40" r="11" stroke={FALLBACK_GOLD_BRIGHT} strokeWidth="0.9" opacity="0.65" />
      <circle cx="40" cy="40" r="2.2" fill={FALLBACK_GOLD_BRIGHT} />
    </svg>
  )
}

/**
 * Full-workspace Obsidian & Gold 2027 backdrop:
 * - Architectural corner registration brackets (`┌` `┐`) with minimal tracked `2027` index mark
 * - Sparse vertical ascending gold firework trails strictly when the workspace container has
 *   true outer margins (`>= 70rem`), guaranteeing zero central text occlusion
 */
export function NewYearChatBackdrop() {
  const year = useActiveSeasonYear()
  if (year === null) return null

  return (
    <div
      data-testid="new-year-chat-decor"
      aria-hidden="true"
      className="festive-backdrop-root pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      {/* Minimal architectural corner registration brackets */}
      <div
        data-testid="new-year-frame"
        className="hidden sm:block absolute inset-x-3 top-2.5"
      >
        <svg viewBox="0 0 24 24" fill="none" className="absolute left-0 top-0 size-5 opacity-60">
          <path d="M1 18V1H18" stroke={FALLBACK_GOLD} strokeWidth="1.25" strokeLinecap="square" />
          <circle cx="5.5" cy="5.5" r="1" fill={FALLBACK_GOLD_BRIGHT} />
        </svg>
        <div className="absolute right-0 top-0 flex items-start gap-2 opacity-65">
          <span className="mt-0.5 font-mono text-[9px] font-medium tracking-[0.26em] text-[var(--festive-gold-deep,#8c5e08)] tabular-nums">
            {year}
          </span>
          <svg viewBox="0 0 24 24" fill="none" className="size-5">
            <path d="M6 1H23V18" stroke={FALLBACK_GOLD} strokeWidth="1.25" strokeLinecap="square" />
            <circle cx="18.5" cy="5.5" r="1" fill={FALLBACK_GOLD_BRIGHT} />
          </svg>
        </div>
      </div>

      {/* Sparse outer-gutter vertical ascending fireworks (container-width gated >= 70rem) */}
      <div
        data-testid="new-year-fireworks"
        className="festive-fireworks-layer absolute inset-0 overflow-hidden"
      >
        {ASCENDING_FIREWORKS.map((fw, index) => (
          <span
            key={index}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{
              left: fw.left,
              top: fw.apexTop,
              width: `${fw.size}px`,
              height: `${fw.size}px`,
              "--fw-duration": fw.duration,
              "--fw-delay": fw.delay,
            } as CSSProperties}
          >
            <span className="festive-fw-streak" />
            <span className="festive-fw-flash" />
            <span className="festive-fw-bloom">
              <ArchitecturalFireworkSvg variant={fw.variant} className="size-full" />
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}

/**
 * Architectural chronometer quarter-dial watermark tucked into the bottom-right
 * corner of the session sidebar (`z-0`, `pointer-events-none`).
 */
export function NewYearSidebarEmblem() {
  const year = useActiveSeasonYear()
  if (year === null) return null

  return (
    <div
      data-testid="new-year-sidebar-emblem"
      aria-hidden="true"
      className="pointer-events-none absolute right-0 bottom-0 z-0 h-32 w-32 select-none opacity-40 dark:opacity-45"
    >
      <svg viewBox="0 0 128 128" fill="none" className="size-full">
        {/* Concentric watch-dial arcs centered at bottom-right */}
        <circle cx="128" cy="128" r="108" stroke={FALLBACK_GOLD} strokeWidth="0.9" opacity="0.55" />
        <circle cx="128" cy="128" r="88" stroke={FALLBACK_GOLD} strokeWidth="0.85" strokeDasharray="2 6" opacity="0.72" />
        <circle cx="128" cy="128" r="64" stroke={FALLBACK_GOLD_BRIGHT} strokeWidth="1.05" opacity="0.65" />

        {/* Calibrated radial degree ticks along the outer arc */}
        <g stroke={FALLBACK_GOLD} strokeWidth="1" strokeLinecap="round" opacity="0.75">
          <line x1="20" y1="128" x2="29" y2="128" />
          <line x1="25" y1="93" x2="33" y2="96" />
          <line x1="39" y1="62" x2="46" y2="67" />
          <line x1="62" y1="39" x2="67" y2="46" />
          <line x1="93" y1="25" x2="96" y2="33" />
          <line x1="128" y1="20" x2="128" y2="29" />
        </g>

        {/* Precision meridian crosshair */}
        <path d="M51 51L128 128" stroke={FALLBACK_GOLD_BRIGHT} strokeWidth="0.95" strokeDasharray="3 4" opacity="0.6" />
        <circle cx="83" cy="83" r="2.2" fill={FALLBACK_GOLD_BRIGHT} />

        {/* Tracked architectural 2027 dial engraving */}
        <text
          x="84"
          y="108"
          textAnchor="middle"
          fill={FALLBACK_GOLD_DEEP}
          fontSize="12"
          fontWeight="600"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          letterSpacing="2.8"
        >
          {year}
        </text>
        <text
          x="84"
          y="120"
          textAnchor="middle"
          fill={FALLBACK_GOLD}
          fontSize="7.5"
          fontWeight="500"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          letterSpacing="2.2"
          opacity="0.85"
        >
          00:00:00
        </text>
      </svg>
    </div>
  )
}

/**
 * Live 2027 Precision Countdown Instrument shown above the new-session headline:
 * - Ticks smoothly at 1Hz via a DOM ref (zero per-second React re-renders) while
 *   counting down to Jan 1 00:00:00
 * - Switches automatically to once-per-day midnight scheduling after arrival
 *   (`HAPPY 2027 · DAY XX`) and pauses whenever the tab is hidden
 */
export function NewYearHeroCrest() {
  const active = useNewYearThemeActive()
  const [initialReadout] = useState(() => formatNewYearCountdown())
  const [phase, setPhase] = useState<{ arrived: boolean; year: number }>(() => ({
    arrived: initialReadout.arrived,
    year: initialReadout.year,
  }))
  const readoutRef = useRef<HTMLSpanElement>(null)
  const fillRef = useRef<HTMLSpanElement>(null)
  const lastTextRef = useRef<string>(initialReadout.text)
  const lastWidthRef = useRef<string>(formatProgressWidth(initialReadout.arrived, initialReadout.progress))

  useEffect(() => {
    if (!active) return
    let timer: ReturnType<typeof setTimeout> | undefined

    const paint = () => {
      clearTimeout(timer)
      const now = new Date()
      const next = formatNewYearCountdown(now)
      const nextWidth = formatProgressWidth(next.arrived, next.progress)

      if (readoutRef.current && next.text !== lastTextRef.current) {
        readoutRef.current.textContent = next.text
        lastTextRef.current = next.text
      }
      if (fillRef.current && nextWidth !== lastWidthRef.current) {
        fillRef.current.style.width = nextWidth
        lastWidthRef.current = nextWidth
      }
      setPhase((prev) => (prev.arrived === next.arrived && prev.year === next.year
        ? prev
        : { arrived: next.arrived, year: next.year }))

      if (document.visibilityState === "hidden") return
      const delay = next.arrived
        ? msUntilNextLocalMidnight(now)
        : Math.max(50, 1000 - (now.getTime() % 1000))
      timer = setTimeout(paint, delay)
    }

    paint()
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        paint()
      } else {
        clearTimeout(timer)
      }
    }
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [active])

  if (!active) return null

  return (
    <div
      data-testid="new-year-hero-crest"
      aria-hidden="true"
      className="pointer-events-none mb-2 flex flex-col items-center gap-2 select-none"
    >
      <div className="flex items-center gap-3">
        <span
          className="hidden sm:block h-px w-12"
          style={{ background: `linear-gradient(90deg, transparent, ${FALLBACK_GOLD})` }}
        />
        <div className="festive-countdown-card flex flex-col items-center rounded-md px-4 py-1.5">
          <div className="flex items-center gap-2.5 font-mono text-[11px] tabular-nums">
            <span className="festive-countdown-pulse inline-block size-1.5 rotate-45 bg-[var(--festive-gold-bright,#daa426)]" />
            <span
              ref={readoutRef}
              data-testid="new-year-countdown"
              className="font-medium tracking-[0.14em] text-[var(--festive-gold-deep,#8c5e08)]"
            >
              {initialReadout.text}
            </span>
            {!phase.arrived && (
              <span data-testid="new-year-countdown-target" className="inline-flex items-center gap-2">
                <span className="text-[var(--festive-gold,#b88416)] opacity-70">→</span>
                <span className="font-semibold tracking-[0.18em] text-[var(--festive-gold-deep,#8c5e08)]">
                  {phase.year}
                </span>
              </span>
            )}
          </div>
          {/* Calibrated countdown ruler hairline */}
          <div className="mt-1.5 h-[2px] w-full overflow-hidden rounded-full bg-[var(--festive-gold-soft,rgba(201,148,30,0.11))]">
            <span
              ref={fillRef}
              data-testid="new-year-countdown-progress"
              className="block h-full rounded-full"
              style={{
                width: formatProgressWidth(initialReadout.arrived, initialReadout.progress),
                background: "var(--festive-table-rail, linear-gradient(90deg, #b88416, #e2b238, #b88416))",
              }}
            />
          </div>
        </div>
        <span
          className="hidden sm:block h-px w-12"
          style={{ background: `linear-gradient(90deg, ${FALLBACK_GOLD}, transparent)` }}
        />
      </div>
    </div>
  )
}

export type NewYearGaugeMode = "chronometer" | "ignition" | "radial" | "alignment"

/**
 * Compact running-state obsidian-and-gold countdown halo & ignition gauge.
 * Reactively reflects the current turn phase (`chronometer`, `ignition`, `radial`,
 * `alignment`) in place with pure GPU CSS transforms.
 *
 * Uses strictly phrasing elements (`<span>`, `<svg>`) so it remains valid inside `<button>`.
 */
export function NewYearStatusGauge({
  compact = false,
  mode = "chronometer",
  className,
}: {
  compact?: boolean
  mode?: NewYearGaugeMode
  className?: string
}) {
  const year = useActiveSeasonYear()
  if (year === null) return null

  return (
    <span
      data-testid="new-year-status-gauge"
      data-gauge-mode={mode}
      aria-hidden="true"
      className={cn(
        "festive-status-gauge pointer-events-none relative hidden sm:inline-flex shrink-0 items-center gap-2 rounded-md select-none",
        compact ? "h-5.5 px-2" : "h-6 px-2.5",
        className,
      )}
    >
      {/* Primary watch-dial halo / radial pulse ring */}
      <svg viewBox="0 0 22 22" fill="none" className={cn("shrink-0", compact ? "size-3.5" : "size-4")}>
        <circle
          className="festive-dial-ring"
          cx="11"
          cy="11"
          r="9.2"
          stroke={FALLBACK_GOLD}
          strokeWidth="1"
          strokeDasharray="1.6 3.2"
          opacity="0.85"
        />
        <circle
          className="festive-charge-arc"
          cx="11"
          cy="11"
          r="8"
          stroke={FALLBACK_GOLD_BRIGHT}
          strokeWidth="1.35"
          strokeLinecap="round"
          transform="rotate(-90 11 11)"
        />
        {mode === "radial" ? (
          <circle
            className="festive-pulse-ring"
            cx="11"
            cy="11"
            r="5.2"
            stroke={FALLBACK_GOLD_BRIGHT}
            strokeWidth="1.1"
          />
        ) : mode === "ignition" ? (
          <path
            d="M11 6.2L12.6 10.6L11 15.8L9.4 10.6Z"
            fill={FALLBACK_GOLD_BRIGHT}
          />
        ) : (
          <g className="festive-dial-sweep">
            <line x1="11" y1="11" x2="11" y2="5.2" stroke={FALLBACK_GOLD_DEEP} strokeWidth="1.4" strokeLinecap="round" />
          </g>
        )}
        <circle cx="11" cy="11" r="1.4" fill={FALLBACK_GOLD_BRIGHT} />
      </svg>

      {/* Secondary phase-specific telemetry motif */}
      {mode === "alignment" ? (
        <svg viewBox="0 0 24 12" fill="none" className="h-3 w-6 shrink-0" data-alignment-reticle="">
          <line x1="1" y1="6" x2="23" y2="6" stroke={FALLBACK_GOLD} strokeWidth="0.9" opacity="0.55" />
          <line x1="12" y1="2.5" x2="12" y2="9.5" stroke={FALLBACK_GOLD} strokeWidth="0.9" opacity="0.6" />
          <path className="festive-vernier-sweep" d="M12 2L15 6L12 10L9 6Z" fill={FALLBACK_GOLD_BRIGHT} />
        </svg>
      ) : mode === "ignition" ? (
        <svg viewBox="0 0 18 14" fill="none" className="h-3.5 w-4.5 shrink-0" data-ignition-sparks="">
          <g className="festive-ignition-spark-1">
            <line x1="3" y1="12" x2="3" y2="6.5" stroke={FALLBACK_GOLD} strokeWidth="1.35" strokeLinecap="round" />
            <circle cx="3" cy="5.5" r="1.1" fill={FALLBACK_GOLD_BRIGHT} />
          </g>
          <g className="festive-ignition-spark-2">
            <line x1="9" y1="12" x2="9" y2="5.5" stroke={FALLBACK_GOLD_BRIGHT} strokeWidth="1.45" strokeLinecap="round" />
            <circle cx="9" cy="4.5" r="1.2" fill={FALLBACK_GOLD_BRIGHT} />
          </g>
          <g className="festive-ignition-spark-3">
            <line x1="15" y1="12" x2="15" y2="7" stroke={FALLBACK_GOLD} strokeWidth="1.35" strokeLinecap="round" />
            <circle cx="15" cy="6" r="1.1" fill={FALLBACK_GOLD_BRIGHT} />
          </g>
        </svg>
      ) : (
        <svg viewBox="0 0 18 14" fill="none" className="h-3.5 w-4.5 shrink-0" data-charge-bars="">
          <rect className="festive-charge-bar-1" x="2" y="2" width="2" height="10" rx="1" fill={FALLBACK_GOLD} />
          <rect className="festive-charge-bar-2" x="8" y="2" width="2" height="10" rx="1" fill={FALLBACK_GOLD_BRIGHT} />
          <rect className="festive-charge-bar-3" x="14" y="2" width="2" height="10" rx="1" fill={FALLBACK_GOLD} />
        </svg>
      )}

      {!compact && (
        <span className="font-mono text-[10px] font-semibold tracking-[0.18em] text-[var(--festive-gold-deep,#8c5e08)] tabular-nums">
          {year}
        </span>
      )}
    </span>
  )
}

/**
 * One-shot obsidian-and-gold completion medallion shown during the "Done" reveal:
 * crisp gold ring + animated checkmark + pure gold radial spark burst.
 */
export function NewYearCompletedIcon({ className }: { className?: string }) {
  return (
    <svg
      data-testid="new-year-completed-icon"
      viewBox="0 0 28 28"
      fill="none"
      className={cn("size-6 shrink-0 overflow-visible", className)}
      aria-hidden="true"
    >
      <circle cx="13.5" cy="14.5" r="9.5" stroke={FALLBACK_GOLD_BRIGHT} strokeWidth="1.5" fill={FALLBACK_GOLD_SOFT} />
      <path
        className="festive-check-draw"
        pathLength={1}
        d="M9.4 14.6L12.2 17.4L17.8 11.7"
        stroke={FALLBACK_GOLD_DEEP}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g className="festive-star-bloom">
        <circle cx="22.5" cy="6.2" r="4.8" fill={FALLBACK_GLOW_GOLD} opacity="0.52" />
        <path d="M22.5 2L23.6 5.1L26.7 6.2L23.6 7.3L22.5 10.4L21.4 7.3L18.3 6.2L21.4 5.1Z" fill={FALLBACK_GOLD_BRIGHT} />
      </g>
      <circle className="festive-burst-dot" style={{ "--burst-x": "-8px", "--burst-y": "-8px" } as CSSProperties} cx="9" cy="7" r="1.2" fill={FALLBACK_GOLD_BRIGHT} />
      <circle className="festive-burst-dot" style={{ "--burst-x": "9px", "--burst-y": "-5px" } as CSSProperties} cx="21" cy="7" r="1.15" fill={FALLBACK_GOLD} />
      <circle className="festive-burst-dot" style={{ "--burst-x": "10px", "--burst-y": "6px" } as CSSProperties} cx="23" cy="17" r="1.15" fill={FALLBACK_GOLD_BRIGHT} />
      <circle className="festive-burst-dot" style={{ "--burst-x": "-9px", "--burst-y": "7px" } as CSSProperties} cx="6" cy="20" r="1.1" fill={FALLBACK_GOLD} />
      <path className="festive-burst-dot" style={{ "--burst-x": "1px", "--burst-y": "-10px" } as CSSProperties} d="M14 2.5L14.7 4.2L16.4 4.9L14.7 5.6L14 7.3L13.3 5.6L11.6 4.9L13.3 4.2Z" fill={FALLBACK_GOLD_BRIGHT} />
      <path className="festive-burst-dot" style={{ "--burst-x": "7px", "--burst-y": "9px" } as CSSProperties} d="M18.5 21.5L19.1 23L20.6 23.6L19.1 24.2L18.5 25.7L17.9 24.2L16.4 23.6L17.9 23Z" fill={FALLBACK_GOLD} />
    </svg>
  )
}

export type NewYearCompletionScene = "chrysanthemum" | "willow-ring" | "starburst-2027"

const COMPLETION_SCENES: readonly NewYearCompletionScene[] = [
  "chrysanthemum",
  "willow-ring",
  "starburst-2027",
]

let completionSceneCursor = 0

function nextCompletionScene(): NewYearCompletionScene {
  const scene = COMPLETION_SCENES[completionSceneCursor % COMPLETION_SCENES.length]!
  completionSceneCursor += 1
  return scene
}

/**
 * One-shot in-place geometric firework bloom shown beside "Done in X.Xs":
 * blooms radially in place (zero horizontal sliding) alongside an architectural
 * gold-framed `2027` monogram, rotating across 3 minimalist firework geometries.
 */
export function NewYearCompletionVignette({
  scene,
  className,
  style,
}: {
  scene?: NewYearCompletionScene
  className?: string
  style?: CSSProperties
}) {
  const year = useActiveSeasonYear()
  const [chosen] = useState<NewYearCompletionScene>(() => scene ?? nextCompletionScene())
  if (year === null) return null
  const activeScene = scene ?? chosen

  return (
    <div
      data-testid="new-year-completion-vignette"
      data-completion-scene={activeScene}
      aria-hidden="true"
      className={cn("pointer-events-none -my-1 hidden sm:flex items-center gap-2 select-none", className)}
      style={style}
    >
      <span
        className="h-px w-6"
        style={{ background: `linear-gradient(90deg, transparent, ${FALLBACK_GOLD})` }}
      />

      {/* In-place radial geometric firework bloom */}
      <svg viewBox="0 0 32 32" fill="none" className="size-7 shrink-0 overflow-visible">
        <circle className="festive-bloom-ring" cx="16" cy="16" r="12.5" stroke={FALLBACK_GOLD} strokeWidth="0.9" strokeDasharray="2.5 3.5" />

        {activeScene === "chrysanthemum" && (
          <g className="festive-bloom-rays" stroke={FALLBACK_GOLD_BRIGHT} strokeWidth="1.35" strokeLinecap="round">
            <line x1="16" y1="3" x2="16" y2="9.5" />
            <line x1="16" y1="22.5" x2="16" y2="29" />
            <line x1="3" y1="16" x2="9.5" y2="16" />
            <line x1="22.5" y1="16" x2="29" y2="16" />
            <line x1="6.8" y1="6.8" x2="11.4" y2="11.4" />
            <line x1="20.6" y1="20.6" x2="25.2" y2="25.2" />
            <line x1="25.2" y1="6.8" x2="20.6" y2="11.4" />
            <line x1="11.4" y1="20.6" x2="6.8" y2="25.2" />
            <circle cx="16" cy="16" r="2.2" fill={FALLBACK_GOLD_BRIGHT} stroke="none" />
          </g>
        )}

        {activeScene === "willow-ring" && (
          <g className="festive-bloom-rays">
            <circle cx="16" cy="16" r="8.5" stroke={FALLBACK_GOLD_BRIGHT} strokeWidth="1.25" strokeDasharray="4 2.5" />
            <path d="M16 5V10M16 22V27M5 16H10M22 16H27" stroke={FALLBACK_GOLD} strokeWidth="1.2" strokeLinecap="round" />
            <path d="M16 12L17.4 14.6L20 16L17.4 17.4L16 20L14.6 17.4L12 16L14.6 14.6Z" fill={FALLBACK_GOLD_BRIGHT} />
          </g>
        )}

        {activeScene === "starburst-2027" && (
          <g className="festive-bloom-rays">
            <path
              d="M16 3.5L18.2 13.8L28.5 16L18.2 18.2L16 28.5L13.8 18.2L3.5 16L13.8 13.8Z"
              fill={FALLBACK_GOLD_SOFT}
              stroke={FALLBACK_GOLD_BRIGHT}
              strokeWidth="1.25"
              strokeLinejoin="round"
            />
            <circle cx="16" cy="16" r="2.2" fill={FALLBACK_GOLD_BRIGHT} />
          </g>
        )}

        <circle className="festive-burst-dot" style={{ "--burst-x": "-9px", "--burst-y": "-8px" } as CSSProperties} cx="10" cy="10" r="1.2" fill={FALLBACK_GOLD_BRIGHT} />
        <circle className="festive-burst-dot" style={{ "--burst-x": "9px", "--burst-y": "-8px" } as CSSProperties} cx="22" cy="10" r="1.2" fill={FALLBACK_GOLD} />
        <circle className="festive-burst-dot" style={{ "--burst-x": "10px", "--burst-y": "7px" } as CSSProperties} cx="22" cy="21" r="1.15" fill={FALLBACK_GOLD_BRIGHT} />
        <circle className="festive-burst-dot" style={{ "--burst-x": "-9px", "--burst-y": "7px" } as CSSProperties} cx="10" cy="21" r="1.15" fill={FALLBACK_GOLD} />
      </svg>

      {/* Architectural gold-framed 2027 monogram */}
      <span className="festive-monogram-in rounded border border-[var(--festive-gold-border,rgba(184,132,22,0.42))] bg-[var(--festive-gold-soft,rgba(201,148,30,0.11))] px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-[0.2em] text-[var(--festive-gold-deep,#8c5e08)] tabular-nums">
        {year}
      </span>
    </div>
  )
}

/**
 * Calm, completely static monochrome champagne-gold check-and-diamond badge
 * shown once the turn settles into "Waiting for your input" (zero idle compositor cost).
 */
export function NewYearReadyIcon({ className }: { className?: string }) {
  return (
    <svg
      data-testid="new-year-ready-icon"
      viewBox="0 0 22 22"
      fill="none"
      className={cn("size-4.5 shrink-0", className)}
      aria-hidden="true"
    >
      <circle cx="10.2" cy="11.5" r="7.4" stroke={FALLBACK_GOLD} strokeWidth="1.4" fill={FALLBACK_GOLD_SOFT} />
      <path d="M7.1 11.6L9.3 13.8L13.5 9.3" stroke={FALLBACK_GOLD_DEEP} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17.4 2.2L19.9 4.7L17.4 7.2L14.9 4.7Z" fill={FALLBACK_GOLD_BRIGHT} />
    </svg>
  )
}
