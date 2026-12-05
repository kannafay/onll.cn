import { useCallback, useEffect, useState } from "react"

export function useLocalStorage<T>(key: string, initialValue: T) {
  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const raw = window.localStorage.getItem(key)
      if (raw === null) return initialValue
      return JSON.parse(raw) as T
    } catch {
      return initialValue
    }
  })

  const setValue = useCallback(
    (value: T | ((prev: T) => T)) => {
      setStoredValue((prev) => {
        const next =
          typeof value === "function" ? (value as (p: T) => T)(prev) : value
        try {
          window.localStorage.setItem(key, JSON.stringify(next))
        } catch {
          // Ignore quota or privacy mode errors
        }
        return next
      })
    },
    [key]
  )

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== key) return
      try {
        setStoredValue(
          event.newValue === null
            ? initialValue
            : (JSON.parse(event.newValue) as T)
        )
      } catch {
        setStoredValue(initialValue)
      }
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [key, initialValue])

  return [storedValue, setValue] as const
}
