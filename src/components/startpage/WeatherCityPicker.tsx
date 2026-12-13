import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
} from "react"
import { useIsPresent } from "motion/react"
import { OverlayScrollbarsComponent } from "overlayscrollbars-react"
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Loader2Icon,
  MapPinIcon,
  NavigationIcon,
  SearchIcon,
  XIcon,
} from "lucide-react"
import { cn } from "cn"
import {
  GlassActionButton,
  GlassCloseButton,
} from "@/components/ui/glass-action-button"
import {
  ALL_CITIES,
  CITY_REGIONS,
  HOT_CITIES,
  findRegionForCity,
} from "@/data/cities"
import { panelScrollOptions } from "@/lib/scrollbars"
import type { ThemeMode, WeatherCity } from "@/types/startpage"

const regions = [{ region: "热门", cities: HOT_CITIES }, ...CITY_REGIONS]

// Keep the full grid cell tappable, but size the highlight to the city label.
const popularCityStyles = [
  "isolate min-h-7 justify-center gap-0.5 focus-visible:outline-none",
  "before:absolute before:-z-10 before:h-8 before:max-h-full before:w-16 before:max-w-full before:rounded-[inherit] before:transition-colors",
  "hover:before:bg-foreground/[0.06] aria-pressed:before:bg-foreground/[0.08]",
  "focus-visible:before:outline-2 focus-visible:before:-outline-offset-2 focus-visible:before:outline-ring",
]

function searchCities(query: string) {
  const matches = (text?: string) => text?.toLowerCase().includes(query)
  const results = ALL_CITIES.filter(
    ({ name, admin1, country }) =>
      matches(name) || matches(admin1) || matches(country)
  )
  // Enter should prefer the city itself over matches in a province or country.
  const rank = ({ name }: WeatherCity) =>
    name === query ? 0 : matches(name) ? 1 : 2
  return results.sort((a, b) => rank(a) - rank(b))
}

export interface WeatherCityPickerHandle {
  escape: () => void
}

interface WeatherCityPickerProps {
  ref: Ref<WeatherCityPickerHandle>
  city: WeatherCity
  themeMode: ThemeMode
  spotlightColor: string
  locating: boolean
  error: string | null
  onDismissError: () => void
  onLocate: () => void
  onSelect: (city: WeatherCity) => void
  onBack: () => void
  onClose: () => void
}

export function WeatherCityPicker({
  ref,
  city,
  themeMode,
  spotlightColor,
  locating,
  error,
  onDismissError,
  onLocate,
  onSelect,
  onBack,
  onClose,
}: WeatherCityPickerProps) {
  const present = useIsPresent()
  const input = useRef<HTMLInputElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const regionButton = useRef<HTMLButtonElement>(null)
  const wasChoosingRegion = useRef(false)
  const results = useRef<HTMLDivElement>(null)
  const [region, setRegion] = useState(() =>
    HOT_CITIES.some((item) => item.name === city.name)
      ? "热门"
      : findRegionForCity(city.name)
  )
  const [choosingRegion, setChoosingRegion] = useState(false)
  const [text, setText] = useState("")
  const query = text.trim().toLowerCase()
  const cities = query
    ? searchCities(query)
    : (regions.find((item) => item.region === region)?.cities ?? [])
  const popular = !query && region === "热门"
  const columns = choosingRegion || popular ? 3 : 2
  const heading = choosingRegion
    ? "选择地区"
    : query
      ? "搜索结果"
      : popular
        ? "热门城市"
        : region
  const delay = (index: number) => `${Math.floor(index / columns) * 15}ms`

  function clearSearch() {
    onDismissError()
    setText("")
    input.current?.focus({ preventScroll: true })
  }

  useImperativeHandle(ref, () => ({
    escape() {
      if (choosingRegion) setChoosingRegion(false)
      else if (text) clearSearch()
      else onBack()
    },
  }))

  useLayoutEffect(() => {
    if (!present) return
    if (choosingRegion) {
      results.current
        ?.querySelector<HTMLElement>('[aria-pressed="true"]')
        ?.focus({ preventScroll: true })
    } else if (wasChoosingRegion.current) {
      regionButton.current?.focus({ preventScroll: true })
    } else {
      // Do not bring up the software keyboard when just browsing cities.
      const target = matchMedia("(pointer: fine)").matches ? input : back
      target.current?.focus({ preventScroll: true })
    }
    wasChoosingRegion.current = choosingRegion
  }, [choosingRegion, present])

  useLayoutEffect(() => {
    const grid = results.current
    const viewport = grid?.closest<HTMLElement>(
      "[data-overlayscrollbars-viewport]"
    )
    if (!grid || !viewport) return
    const selected =
      choosingRegion && grid.querySelector<HTMLElement>('[aria-pressed="true"]')
    viewport.scrollTop = selected
      ? selected.offsetTop - (viewport.clientHeight - selected.offsetHeight) / 2
      : 0
  }, [region, query, choosingRegion])

  function onSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === "ArrowDown") {
      event.preventDefault()
      results.current?.querySelector("button")?.focus()
    } else if (event.key === "Enter" && !choosingRegion && query && cities[0]) {
      event.preventDefault()
      onSelect(cities[0])
    }
  }

  function onResultKey(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = Array.from(event.currentTarget.querySelectorAll("button"))
    const index = buttons.indexOf(event.target as HTMLButtonElement)
    if (index < 0) return
    let next: number
    switch (event.key) {
      case "ArrowUp":
        next = index - columns
        break
      case "ArrowDown":
        next = index + columns
        break
      case "ArrowLeft":
        next = index - 1
        break
      case "ArrowRight":
        next = index + 1
        break
      case "Home":
        next = 0
        break
      case "End":
        next = buttons.length - 1
        break
      default:
        return
    }
    event.preventDefault()
    if (event.key === "ArrowUp" && next < 0) {
      const control = choosingRegion ? back : input
      control.current?.focus({ preventScroll: true })
    } else {
      buttons[next]?.focus()
    }
  }

  return (
    <div className="flex h-full flex-col px-4 pb-2">
      <div
        data-morph-stagger
        className="flex shrink-0 items-center justify-between gap-2"
      >
        <button
          ref={back}
          type="button"
          aria-label={choosingRegion ? "返回城市列表" : "返回天气"}
          onClick={choosingRegion ? () => setChoosingRegion(false) : onBack}
          className="group -ml-1.5 inline-flex h-8 items-center gap-1 rounded-lg px-1.5 text-[15px] font-semibold transition-colors hover:bg-foreground/[0.06]"
        >
          <ChevronLeftIcon className="size-3.5 text-muted-foreground group-hover:-translate-x-0.5 motion-safe:transition-transform" />
          <span
            key={String(choosingRegion)}
            className="motion-safe:animate-[panel-item-in_180ms_ease-out]"
          >
            {choosingRegion ? "选择地区" : "选择城市"}
          </span>
        </button>
        <div className="flex items-center gap-1.5">
          <GlassActionButton
            themeMode={themeMode}
            spotlightColor={spotlightColor}
            density="compact"
            disabled={locating}
            onClick={() => {
              setChoosingRegion(false)
              onLocate()
            }}
          >
            {locating ? (
              <Loader2Icon data-icon="inline-start" className="animate-spin" />
            ) : (
              <NavigationIcon data-icon="inline-start" />
            )}
            定位当前
          </GlassActionButton>
          <GlassCloseButton onClick={onClose} aria-label="收起天气卡片" />
        </div>
      </div>

      <div
        data-morph-stagger
        hidden={choosingRegion}
        className="mt-2.5 flex h-10 shrink-0 items-center gap-2 rounded-xl border border-foreground/15 bg-foreground/[0.035] pr-1 pl-3 transition-[border-color,box-shadow] has-[:focus-visible]:border-ring/60 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/15 motion-safe:animate-[panel-item-in_180ms_ease-out]"
      >
        <SearchIcon className="size-3.5 shrink-0 text-muted-foreground" />
        <input
          ref={input}
          type="text"
          aria-label="搜索城市或省份"
          placeholder="搜索城市或省份"
          enterKeyHint="go"
          autoComplete="off"
          value={text}
          onChange={(event) => {
            onDismissError()
            setText(event.target.value)
          }}
          onKeyDown={onSearchKey}
          className="h-full min-w-0 flex-1 bg-transparent text-[13px] placeholder:text-placeholder focus:outline-none"
        />
        {text && (
          <button
            type="button"
            aria-label="清空搜索"
            onClick={clearSearch}
            className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
          >
            <XIcon className="size-3.5" />
          </button>
        )}
        <span
          aria-hidden="true"
          className="h-4 w-px shrink-0 bg-foreground/15"
        />
        <button
          ref={regionButton}
          type="button"
          aria-label="展开全部地区"
          onClick={() => {
            onDismissError()
            setChoosingRegion(true)
          }}
          className="group -ml-1 inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors hover:bg-foreground/[0.06]"
        >
          地区
          <ChevronRightIcon className="size-3.5 group-hover:translate-x-0.5 motion-safe:transition-transform" />
        </button>
      </div>
      <div
        hidden={choosingRegion}
        data-morph-stagger
        className="flex h-9 shrink-0 items-center justify-between gap-2 text-xs text-muted-foreground"
      >
        {error ? (
          <span role="alert" className="text-destructive">
            {error}
          </span>
        ) : (
          <>
            <span className="shrink-0 font-medium text-foreground/80">
              {heading}
            </span>
            {query ? (
              <span role="status" className="tabular-nums">
                {cities.length} 个结果
              </span>
            ) : (
              <span className="inline-flex min-w-0 items-center gap-1">
                <MapPinIcon className="size-3 shrink-0" />
                <span className="truncate">{city.name}</span>
              </span>
            )}
          </>
        )}
      </div>
      <OverlayScrollbarsComponent
        data-morph-stagger
        options={panelScrollOptions}
        className={cn("-mx-4 min-h-0 flex-1", choosingRegion && "mt-2")}
      >
        <div
          key={choosingRegion ? "regions" : query ? "search" : region}
          role="group"
          aria-label={heading}
          ref={results}
          onKeyDown={onResultKey}
          data-option-flow={!query || choosingRegion ? "grid" : undefined}
          className={cn(
            "relative grid gap-x-1 gap-y-0.5 px-4",
            columns === 3 ? "grid-cols-3" : "grid-cols-2",
            popular && !choosingRegion && "min-h-full auto-rows-fr"
          )}
        >
          {choosingRegion ? (
            regions.map((item, index) => (
              <button
                type="button"
                key={item.region}
                style={{ animationDelay: delay(index) }}
                aria-pressed={region === item.region}
                onClick={() => {
                  setRegion(item.region)
                  setText("")
                  setChoosingRegion(false)
                }}
                className="h-7 rounded-lg text-[13px] transition-colors hover:bg-foreground/[0.06] aria-pressed:bg-foreground/[0.09] aria-pressed:font-semibold"
              >
                {item.region}
              </button>
            ))
          ) : cities.length ? (
            cities.map((item, index) => {
              const selected = item.name === city.name
              const area = item.admin1 || item.country
              const showArea =
                !popular &&
                area &&
                area !== item.name &&
                area !== item.name + "市" &&
                area !== region + "省"
              return (
                <button
                  type="button"
                  key={item.name}
                  style={query ? undefined : { animationDelay: delay(index) }}
                  aria-pressed={selected}
                  onClick={() => onSelect(item)}
                  className={cn(
                    "relative flex min-w-0 items-center rounded-lg text-[13px] aria-pressed:font-semibold",
                    popular
                      ? popularCityStyles
                      : "h-10 gap-1.5 px-2 transition-colors hover:bg-foreground/[0.06] aria-pressed:bg-foreground/[0.08]"
                  )}
                >
                  <span className="shrink-0">{item.name}</span>
                  {showArea && (
                    <span className="truncate text-[11px] font-normal text-muted-foreground">
                      {area}
                    </span>
                  )}
                  {selected && (
                    <CheckIcon
                      className={cn("size-3 shrink-0", !popular && "ml-auto")}
                    />
                  )}
                </button>
              )
            })
          ) : (
            <div className="col-span-full flex min-h-24 flex-col items-center justify-center gap-1">
              <p className="text-[13px] text-muted-foreground">
                未找到匹配城市
              </p>
              <button
                type="button"
                onClick={clearSearch}
                className="h-8 px-2 text-xs font-medium hover:underline"
              >
                清空筛选
              </button>
            </div>
          )}
        </div>
      </OverlayScrollbarsComponent>
    </div>
  )
}
