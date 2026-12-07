'use client';

import React, { useCallback, useEffect, useInsertionEffect, useRef } from 'react';
import { cn } from 'cn';

export type SpotlightShape = 'circle' | 'beam';

export type SpotlightCardProps = React.HTMLAttributes<HTMLDivElement> & {
  ref?: React.Ref<HTMLDivElement>;
  /** Only standalone surfaces sample the page. Inset controls share their parent's glass. */
  material?: 'glass' | 'panel' | 'inset';
  /** Off-page carousel surfaces keep their DOM but do no pointer or frame work. */
  enabled?: boolean;
  /** Re-evaluate the last hover point when an ancestor slides beneath it. */
  motionContainer?: React.RefObject<HTMLElement | null>;
  spotlightColor?: string;
  intensity?: number;
  spotlightSize?: number;
  softness?: number;
  shape?: SpotlightShape;
  borderGlow?: number;
  proximity?: number;
  smoothing?: number;
  ambient?: boolean;
  flare?: boolean;
  grain?: number;
  theme?: 'dark' | 'light';
};

type Palette = { light: string; fill: number; edge: number };

type Settings = {
  shape: SpotlightShape;
  fill: string;
  edge: string;
  size: number;
  intensity: number;
  borderGlow: number;
  proximity: number;
  smoothing: number;
  ambient: boolean;
  flare: boolean;
  grain: number;
};

const THEMES: Record<'dark' | 'light', Palette> = {
  dark: {
    light: '#ffffff',
    fill: 1,
    edge: 1
  },
  light: {
    light: '#18181b',
    fill: 0.28,
    edge: 0.7
  }
};

const SHAPES: SpotlightShape[] = ['circle', 'beam'];

const NOISE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const FALLOFF_CACHE = new Map<string, string>();
const hoverByContainer = new WeakMap<HTMLElement, { x: number; y: number; active: boolean }>();

const falloff = (color: string, softness: number) => {
  const soft = clamp(softness, 0, 1);
  const key = `${color}|${soft.toFixed(3)}`;
  const cached = FALLOFF_CACHE.get(key);
  if (cached) return cached;
  const core = (1 - soft) ** 1.5 * 0.85;
  const stop = (alpha: number, at: number) =>
    `color-mix(in srgb, ${color} ${(alpha * 100).toFixed(2)}%, transparent) ${(at * 100).toFixed(2)}%`;
  const list = [stop(1, 0)];
  for (let i = 0; i <= 14; i++) {
    const t = core + ((1 - core) * i) / 14;
    const g = (t - core) / (1 - core);
    const smooth = 1 - g * g * (3 - 2 * g);
    const glow = Math.exp(-4.6 * g * g) * (1 - g ** 6);
    list.push(stop(smooth + (glow - smooth) * soft, t));
  }
  const result = list.join(', ');
  if (FALLOFF_CACHE.size >= 128) FALLOFF_CACHE.clear();
  FALLOFF_CACHE.set(key, result);
  return result;
};

const CARD =
  'relative overflow-hidden rounded-3xl p-8 [background-image:var(--spotlight-card-sheen,none)] [box-shadow:var(--spotlight-card-shadow)]';

const MATERIAL_SURFACE = {
  inset: 'var(--glass-inset-tint)',
  glass: 'var(--glass-tint)',
  panel: 'var(--glass-panel-tint)',
};


type SpotlightLighting = Pick<SpotlightCardProps,
  'enabled' | 'motionContainer' | 'spotlightColor' | 'intensity' | 'spotlightSize' |
  'softness' | 'shape' | 'borderGlow' | 'proximity' | 'smoothing' | 'ambient' | 'flare' | 'grain' | 'theme'
>;

const useSpotlight = ({
  enabled = true,
  motionContainer,
  spotlightColor,
  intensity = 0.15,
  spotlightSize = 240,
  softness = 0.7,
  shape = 'circle',
  borderGlow = 0.6,
  proximity = 80,
  smoothing = 0.3,
  ambient = false,
  flare = true,
  grain = 0,
  theme = 'dark',
}: SpotlightLighting) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const lightRef = useRef<HTMLSpanElement>(null);
  const grainRef = useRef<HTMLSpanElement>(null);
  const edgeRef = useRef<HTMLSpanElement>(null);
  const wakeRef = useRef<(() => void) | null>(null);
  const activeRef = useRef(false);
  const palette = THEMES[theme] ?? THEMES.dark;
  const color = spotlightColor ?? palette.light;
  const form = SHAPES.includes(shape) ? shape : 'circle';
  const settings: Settings = {
    shape: form,
    fill: falloff(color, softness),
    edge: falloff(color, 1),
    size: Math.max(20, spotlightSize),
    intensity: clamp(intensity, 0, 1) * palette.fill,
    borderGlow: clamp(borderGlow, 0, 1) * palette.edge,
    proximity: Math.max(0, proximity),
    smoothing: clamp(smoothing, 0, 1),
    ambient,
    flare,
    grain: clamp(grain, 0, 1)
  };
  const settingsRef = useRef(settings);

  useEffect(() => {
    settingsRef.current = settings;
    if (activeRef.current || settings.ambient) {
      wakeRef.current?.();
    }
  });

  useEffect(() => {
    const light = lightRef.current;
    const root = rootRef.current ?? light?.parentElement;
    const edge = edgeRef.current;
    const noise = grainRef.current;
    if (!enabled || !root || !light || !edge) return undefined;

    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduce = preference.matches;
    const state = { x: 0, y: 0, presence: 0, flare: 0, time: Math.random() * 60, pressed: false, visible: true };
    const container = motionContainer?.current;
    const pointer = (container && hoverByContainer.get(container)) || { x: 0, y: 0, active: false };
    if (container) hoverByContainer.set(container, pointer);
    const drawn = { light: '', edge: '', noise: '', lightOp: '0', edgeOp: '0', noiseOp: '0' };
    // Keyboard paging can focus a tile in a layout effect, before this
    // newly enabled surface has subscribed to focusin.
    const focused = root.ownerDocument.activeElement;
    let focus: Element | null = focused && root.contains(focused) && focused.matches(':focus-visible') ? focused : null;
    let raf = 0;
    let last = 0;
    let alive = true;

    const gradient = (s: Settings, size: number, x: number, y: number, stops: string) => {
      if (s.shape === 'beam') {
        const reach = Math.max(size * 0.6, y + size * 0.55);
        return `radial-gradient(${(size * 0.55).toFixed(1)}px ${reach.toFixed(1)}px at ${x.toFixed(1)}px 0px, ${stops})`;
      }
      return `radial-gradient(circle ${size.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px, ${stops})`;
    };

    const paint = (s: Settings) => {
      const noise = grainRef.current;
      if (state.presence <= 0.001) {
        activeRef.current = false;
        if (drawn.lightOp !== '0') {
          drawn.lightOp = '0';
          light.style.opacity = '0';
        }
        if (drawn.edgeOp !== '0') {
          drawn.edgeOp = '0';
          edge.style.opacity = '0';
        }
        if (noise && drawn.noiseOp !== '0') {
          drawn.noiseOp = '0';
          noise.style.opacity = '0';
        }
        return;
      }
      activeRef.current = true;
      const size = s.size * (1 + 0.2 * state.flare);
      const boost = 1 + 0.7 * state.flare;
      const fill = gradient(s, size, state.x, state.y, s.fill);
      const rim = gradient(s, size * 0.6, state.x, s.shape === 'beam' ? 0 : state.y, s.edge);
      if (fill !== drawn.light) {
        drawn.light = fill;
        light.style.background = fill;
      }
      if (rim !== drawn.edge) {
        drawn.edge = rim;
        edge.style.backgroundImage = rim;
      }
      const nextLightOp = String(Math.min(1, state.presence * s.intensity * boost));
      if (nextLightOp !== drawn.lightOp) {
        drawn.lightOp = nextLightOp;
        light.style.opacity = nextLightOp;
      }
      const nextEdgeOp = String(Math.min(1, state.presence * s.borderGlow * boost));
      if (nextEdgeOp !== drawn.edgeOp) {
        drawn.edgeOp = nextEdgeOp;
        edge.style.opacity = nextEdgeOp;
      }
      if (noise) {
        const grainy = s.grain > 0 ? gradient(s, size, state.x, state.y, '#000 0%, transparent 100%') : 'none';
        if (grainy !== drawn.noise) {
          drawn.noise = grainy;
          noise.style.webkitMaskImage = grainy;
          noise.style.maskImage = grainy;
        }
        const nextNoiseOp = String(state.presence * s.grain);
        if (nextNoiseOp !== drawn.noiseOp) {
          drawn.noiseOp = nextNoiseOp;
          noise.style.opacity = nextNoiseOp;
        }
      }
    };

    const tick = (now: number) => {
      raf = 0;
      if (!alive) return;
      const s = settingsRef.current;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      let tx = state.x;
      let ty = state.y;
      let target = 0;
      if (focus && root.contains(focus)) {
        const rect = root.getBoundingClientRect();
        const box = focus.getBoundingClientRect();
        tx = box.left + box.width / 2 - rect.left;
        ty = box.top + box.height / 2 - rect.top;
        target = 1;
      } else if (pointer.active || s.ambient) {
        const rect = root.getBoundingClientRect();
        if (pointer.active) {
          tx = pointer.x - rect.left;
          ty = pointer.y - rect.top;
          const gap = Math.hypot(Math.max(0, -tx, tx - rect.width), Math.max(0, -ty, ty - rect.height));
          if (gap === 0) target = 1;
          else if (s.proximity > 0) target = Math.max(0, 1 - gap / s.proximity) ** 2;
        }
        if (target < 0.6 && s.ambient && state.visible) {
          if (!reduce) state.time += dt;
          const drift = 0.6 - target;
          tx += (rect.width * (0.5 + 0.34 * Math.sin(state.time * 0.43)) - tx) * (drift / 0.6);
          ty += (rect.height * (0.5 + 0.3 * Math.sin(state.time * 0.61 + 1.3)) - ty) * (drift / 0.6);
          target = 0.6;
        }
      }
      if (target === 0 && state.presence === 0 && !state.pressed) return;
      if (state.presence < 0.02 && target > 0 && !s.ambient) {
        state.x = tx;
        state.y = ty;
      }
      const follow = reduce || s.smoothing === 0 ? 1 : 1 - Math.exp(-dt / (0.015 + s.smoothing * 0.22));
      state.x += (tx - state.x) * follow;
      state.y += (ty - state.y) * follow;
      const fade = reduce ? 1 : 1 - Math.exp(-dt / (target > state.presence ? 0.1 : 0.32));
      state.presence += (target - state.presence) * fade;
      if (Math.abs(target - state.presence) < 0.002) state.presence = target;
      const press = state.pressed && s.flare && !reduce ? 1 : 0;
      state.flare += (press - state.flare) * (1 - Math.exp(-dt / (press ? 0.05 : 0.28)));
      if (Math.abs(press - state.flare) < 0.002) state.flare = press;
      paint(s);
      const moving = Math.abs(tx - state.x) > 0.1 || Math.abs(ty - state.y) > 0.1;
      const settled = !moving && state.presence === target && state.flare === press;
      if (!settled || (s.ambient && state.visible && !reduce)) raf = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (raf || !alive) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };
    wakeRef.current = wake;

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.active = true;
      if (state.presence > 0 || settingsRef.current.proximity > 0 || root.contains(event.target as Node | null)) wake();
    };
    const onOut = (event: PointerEvent) => {
      if (event.relatedTarget) return;
      pointer.active = false;
      wake();
    };
    const onDown = (event: PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.active = true;
      state.pressed = true;
      wake();
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') pointer.active = false;
      if (event.pointerType === 'touch') focus = null;
      if (!state.pressed && event.pointerType === 'mouse') return;
      state.pressed = false;
      wake();
    };
    const onFocusIn = (event: FocusEvent) => {
      if (!(event.target instanceof Element) || !event.target.matches(':focus-visible')) return;
      focus = event.target;
      wake();
    };
    const onFocusOut = (event: FocusEvent) => {
      if (root.contains(event.relatedTarget as Node | null)) return;
      focus = null;
      wake();
    };
    const onScroll = () => {
      if (pointer.active || state.presence > 0) wake();
    };
    const onTransitionEnd = (event: TransitionEvent) => {
      if (event.propertyName === 'transform' && event.target instanceof Element && event.target.contains(root)) onScroll();
    };
    const onKeyboardFocus = (event: FocusEvent) => {
      if (event.target instanceof Element && event.target.matches(':focus-visible')) {
        pointer.active = false;
        if (state.presence > 0) wake();
      }
    };
    const onPreference = () => { reduce = preference.matches; onScroll(); };

    const observer = new IntersectionObserver(entries => {
      state.visible = entries.some(entry => entry.isIntersecting);
      if (state.visible && settingsRef.current.ambient) wake();
    });
    observer.observe(root);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    document.addEventListener('pointerout', onOut);
    root.addEventListener('pointerdown', onDown);
    root.addEventListener('focusin', onFocusIn);
    root.addEventListener('focusout', onFocusOut);
    container?.addEventListener('transitionend', onTransitionEnd);
    container?.addEventListener('focusin', onKeyboardFocus);
    preference.addEventListener('change', onPreference);
    if (settingsRef.current.ambient || pointer.active || focus) wake();

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('pointerout', onOut);
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('focusin', onFocusIn);
      root.removeEventListener('focusout', onFocusOut);
      container?.removeEventListener('transitionend', onTransitionEnd);
      container?.removeEventListener('focusin', onKeyboardFocus);
      preference.removeEventListener('change', onPreference);
      wakeRef.current = null;
      activeRef.current = false;
      light.style.opacity = '0';
      edge.style.opacity = '0';
      if (noise) noise.style.opacity = '0';
    };
  }, [enabled, motionContainer]);

  const fill = (
    <>
      <span
        ref={lightRef}
        data-spotlight-layer="fill"
        className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] opacity-0"
        aria-hidden="true"
      />
      {settings.grain > 0 && (
        <span
          ref={grainRef}
          className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-[length:160px_160px] opacity-0 mix-blend-overlay"
          style={{ backgroundImage: NOISE }}
          aria-hidden="true"
        />
      )}
    </>
  );
  const edge = (
    <span
      ref={edgeRef}
      data-spotlight-layer="edge"
      className="pointer-events-none absolute inset-0 z-[1] rounded-[inherit] p-px opacity-0 [-webkit-mask:linear-gradient(#000_0_0)_content-box,linear-gradient(#000_0_0)] [-webkit-mask-composite:xor] [mask:linear-gradient(#000_0_0)_content-box_exclude,linear-gradient(#000_0_0)]"
      aria-hidden="true"
    />
  );
  return { rootRef, fill, edge };
};

/** Paint just the shared pointer light on a native button that owns its glass. */
export function SpotlightHighlight(props: SpotlightLighting) {
  const { fill, edge } = useSpotlight(props);
  return <>{fill}{edge}</>;
}

const SpotlightCard = ({
  ref,
  children,
  material = 'inset',
  enabled,
  motionContainer,
  className = '',
  style,
  spotlightColor,
  intensity,
  spotlightSize,
  softness,
  shape,
  borderGlow,
  proximity,
  smoothing,
  ambient,
  flare,
  grain,
  theme,
  ...rest
}: SpotlightCardProps) => {
  const { rootRef, fill, edge } = useSpotlight({
    enabled, motionContainer, spotlightColor, intensity, spotlightSize, softness,
    shape, borderGlow, proximity, smoothing, ambient, flare, grain, theme
  });
  const forwardedRef = useRef(ref);
  useInsertionEffect(() => {
    forwardedRef.current = ref;
  });

  const assignRootRef = useCallback((node: HTMLDivElement | null) => {
    rootRef.current = node;
    const target = forwardedRef.current;
    if (typeof target === 'function') {
      target(node);
    } else if (target && typeof target === 'object') {
      target.current = node;
    }
  }, [rootRef]);

  return (
    <div
      {...rest}
      ref={assignRootRef}
      className={cn(
        CARD,
        material === 'inset'
          ? 'isolate [background-color:var(--spotlight-card-surface)]'
          : 'glass-material z-0',
        material === 'panel' && 'glass-material-panel',
        className
      )}
      style={
        {
          '--spotlight-card-surface': MATERIAL_SURFACE[material],
          '--spotlight-card-border': 'var(--glass-border-outer)',
          '--spotlight-card-shadow': material === 'inset' ? 'none' : 'var(--glass-shadow)',
          '--spotlight-card-rim': material === 'inset' ? 'none' : 'var(--glass-rim-diagonal)',
          '--spotlight-card-sheen': material === 'inset' ? 'none' : 'var(--glass-surface-sheen)',
          ...style
        } as React.CSSProperties
      }
    >
      {fill}
      {children}
      <span
        className="pointer-events-none absolute inset-0 z-[1] rounded-[inherit] border [border-color:var(--spotlight-card-border)]"
        aria-hidden="true"
      />
      <span
        className="pointer-events-none absolute inset-0 z-[1] rounded-[inherit] p-px [-webkit-mask:linear-gradient(#000_0_0)_content-box,linear-gradient(#000_0_0)] [-webkit-mask-composite:xor] [background:var(--spotlight-card-rim,none)] [mask:linear-gradient(#000_0_0)_content-box_exclude,linear-gradient(#000_0_0)]"
        aria-hidden="true"
      />
      {edge}
    </div>
  );
};

export default SpotlightCard;
