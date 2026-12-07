import { useCallback, useLayoutEffect, useRef } from "react"

/** Announce the first complete frame once, without restarting the drawing loop
 * when the layer owner supplies a new callback. */
export function useBackgroundReady(onReady?: () => void) {
  const callback = useRef(onReady)
  const reported = useRef(false)
  useLayoutEffect(() => {
    callback.current = onReady
  }, [onReady])
  return useCallback(() => {
    if (reported.current) return
    reported.current = true
    callback.current?.()
  }, [])
}
