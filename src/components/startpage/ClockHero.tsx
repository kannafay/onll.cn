import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { SimpleTooltip } from "@/components/ui/tooltip"

interface ClockHeroProps {
  showSeconds: boolean
  onToggleSeconds: () => void
}

const CLOCK_SPRING = {
  type: "spring" as const,
  stiffness: 380,
  damping: 32,
  mass: 0.75,
}

const DIGIT_SPRING = {
  type: "spring" as const,
  stiffness: 420,
  damping: 34,
  mass: 0.65,
}

const CLOCK_SEPARATOR_CLASS = "mx-0.5 inline-block -translate-y-[0.04em]"
const SECONDS_TEXT_CLASS =
  "clock-seconds text-[1.9rem] leading-none font-normal tracking-[-0.02em] text-foreground/85 tabular-nums sm:text-[2.75rem]"

function RollingDigit({ digit }: { digit: string }) {
  return (
    <span className="relative inline-flex justify-center overflow-hidden">
      <span className="invisible" aria-hidden="true">
        0
      </span>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={digit}
          initial={{ y: "28%", opacity: 0, filter: "blur(2px)" }}
          animate={{ y: "0%", opacity: 1, filter: "blur(0px)" }}
          exit={{ y: "-28%", opacity: 0, filter: "blur(2px)" }}
          transition={DIGIT_SPRING}
          className="absolute inset-0 flex items-center justify-center"
        >
          {digit}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

function getGreeting(hour: number): string {
  if (hour < 6) return "夜深了"
  if (hour < 11) return "早上好"
  if (hour < 14) return "午安"
  if (hour < 18) return "下午好"
  if (hour < 22) return "晚上好"
  return "晚安"
}

export function ClockHero({ showSeconds, onToggleSeconds }: ClockHeroProps) {
  const [now, setNow] = useState(() => new Date())
  const [secondsWidth, setSecondsWidth] = useState(0)
  const [offsetAnimReady, setOffsetAnimReady] = useState(false)
  const measureRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [])

  useLayoutEffect(() => {
    const el = measureRef.current
    if (!el) return
    const update = () => {
      const computed = parseFloat(window.getComputedStyle(el).width)
      const w =
        Number.isFinite(computed) && computed > 0
          ? computed
          : el.getBoundingClientRect().width
      if (w > 0) setSecondsWidth(w)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    let cancelled = false
    void document.fonts?.ready.then(() => {
      if (!cancelled) update()
    })
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    if (secondsWidth === 0 || offsetAnimReady) return
    let cancelled = false
    const enable = () => {
      if (!cancelled) setOffsetAnimReady(true)
    }
    const timer = window.setTimeout(() => {
      if (document.fonts?.ready) {
        void document.fonts.ready.then(enable)
      } else {
        enable()
      }
    }, 260)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [secondsWidth, offsetAnimReady])

  const hours = String(now.getHours()).padStart(2, "0")
  const minutes = String(now.getMinutes()).padStart(2, "0")
  const seconds = String(now.getSeconds()).padStart(2, "0")

  const weekdays = [
    "星期天",
    "星期一",
    "星期二",
    "星期三",
    "星期四",
    "星期五",
    "星期六",
  ]
  const dateText = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 ${weekdays[now.getDay()]}`

  const greeting = getGreeting(now.getHours())

  return (
    <header className="flex flex-col items-center gap-2.5 text-center select-none">
      <span
        ref={measureRef}
        aria-hidden="true"
        className={`pointer-events-none invisible fixed -top-96 left-0 inline-flex items-baseline font-[family-name:var(--font-clock)] ${SECONDS_TEXT_CLASS}`}
      >
        <span className={CLOCK_SEPARATOR_CLASS}>:</span>
        <span>00</span>
      </span>

      <div data-intro="clock-digits">
        <SimpleTooltip
          content={showSeconds ? "点击隐藏秒数" : "点击显示秒数"}
          side="top"
        >
          <motion.button
            type="button"
            onClick={() => {
              setOffsetAnimReady(true)
              onToggleSeconds()
            }}
            whileHover={{ scale: 1.012 }}
            whileTap={{ scale: 0.988 }}
            transition={{ type: "spring", stiffness: 460, damping: 32 }}
            className="rounded-2xl px-3 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:px-6"
          >
          <motion.span
            initial={false}
            animate={{ x: showSeconds ? -secondsWidth / 2 : 0 }}
            transition={offsetAnimReady ? CLOCK_SPRING : { duration: 0 }}
            className="relative inline-flex items-baseline"
          >
            <span className="clock-time inline-flex items-baseline font-[family-name:var(--font-clock)] text-[3.5rem] leading-none font-normal tracking-[-0.02em] text-foreground tabular-nums drop-shadow-[0_3px_12px_rgba(255,255,255,0.38)] dark:drop-shadow-[0_3px_12px_rgba(0,0,0,0.38)] sm:text-[5rem]">
              <RollingDigit digit={hours[0]} />
              <RollingDigit digit={hours[1]} />
              <span className={`${CLOCK_SEPARATOR_CLASS} opacity-80`}>
                :
              </span>
              <RollingDigit digit={minutes[0]} />
              <RollingDigit digit={minutes[1]} />
            </span>

            <AnimatePresence initial={false}>
              {showSeconds && (
                <motion.span
                  key="seconds"
                  initial={{
                    opacity: 0,
                    x: -8,
                    scale: 0.94,
                    filter: "blur(4px)",
                  }}
                  animate={{
                    opacity: 1,
                    x: 0,
                    scale: 1,
                    filter: "blur(0px)",
                  }}
                  exit={{
                    opacity: 0,
                    x: -8,
                    scale: 0.94,
                    filter: "blur(4px)",
                  }}
                  transition={CLOCK_SPRING}
                  className={`pointer-events-none absolute bottom-1 left-full inline-flex items-baseline font-[family-name:var(--font-clock)] sm:bottom-1.5 ${SECONDS_TEXT_CLASS}`}
                >
                  <span className={`${CLOCK_SEPARATOR_CLASS} opacity-70`}>
                    :
                  </span>
                  <RollingDigit digit={seconds[0]} />
                  <RollingDigit digit={seconds[1]} />
                </motion.span>
              )}
            </AnimatePresence>
          </motion.span>
          </motion.button>
        </SimpleTooltip>
      </div>

      <div
        data-intro="clock-meta"
        className="inline-flex items-center gap-2.5 rounded-full px-3 py-1 text-[13px] font-normal tracking-wide text-foreground/90"
      >
        <span>{dateText}</span>
        <span
          className="size-1 rounded-full bg-foreground/35"
          aria-hidden="true"
        />
        <span className="font-medium text-foreground/90">{greeting}</span>
      </div>
    </header>
  )
}
