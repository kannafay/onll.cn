'use client';

import { resizeCanvas } from './backgrounds/resizeCanvas';
import { useBackgroundReady } from './backgrounds/useBackgroundReady';
import { BackgroundPreview } from './backgrounds/BackgroundPreview';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

export interface AuroraProps {
  colorStops?: string[];
  amplitude?: number;
  blend?: number;
  speed?: number;
  time?: number;
  onReady?: () => void;
  initialTime?: number;
  clockRef?: { current: number };
  height?: number;
  scale?: number;
  glow?: number;
  brightness?: number;
  layers?: number;
  direction?: 'top' | 'bottom';
  mouseInteraction?: boolean;
  mouseStrength?: number;
  intro?: boolean;
  opacity?: number;
  lightMode?: boolean;
  paused?: boolean;
  dpr?: number;
  className?: string;
  style?: CSSProperties;
}

type Settings = {
  stops: string[];
  amplitude: number;
  blend: number;
  speed: number;
  time?: number;
  initialTime: number;
  clockRef?: { current: number };
  height: number;
  scale: number;
  glow: number;
  brightness: number;
  layers: number;
  flip: number;
  mouseInteraction: boolean;
  mouseStrength: number;
  intro: boolean;
  opacity: number;
  lightMode: boolean;
  paused: boolean;
  dpr?: number;
};

type Program = { program: WebGLProgram; uniforms: Record<string, WebGLUniformLocation | null> };

const MAX_STOPS = 5;
const MAX_LAYERS = 3;
const INTRO_SECONDS = 1.45;

const VERTEX = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uStops[${MAX_STOPS}];
uniform int uStopCount;
uniform float uAmplitude;
uniform float uBlend;
uniform float uHeight;
uniform float uScale;
uniform float uGlow;
uniform float uBrightness;
uniform int uLayers;
uniform float uFlip;
uniform vec3 uPointer;
uniform float uReveal;
uniform float uOpacity;
uniform float uLightMode;
out vec4 outColor;

vec3 permute(vec3 x) {
  return mod(((x * 34.0) + 1.0) * x, 289.0);
}

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float smootherstep(float edge0, float edge1, float x) {
  float t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

vec3 oklabToLinear(vec3 c) {
  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  l = l * l * l;
  m = m * m * m;
  s = s * s * s;
  return vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}

vec3 toSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

vec3 ramp(float t) {
  float x = clamp(t, 0.0, 1.0) * float(uStopCount - 1);
  int i = int(min(floor(x), float(uStopCount - 2)));
  float f = x - float(i);
  f = f * f * (3.0 - 2.0 * f);
  vec3 lab = mix(uStops[i], uStops[i + 1], f);
  lab.x = mix(lab.x, min(lab.x, 0.7), uLightMode);
  return toSrgb(oklabToLinear(lab));
}

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  float y = 1.0 - frag.y / uResolution.y;
  y = mix(y, 1.0 - y, uFlip);
  float u = frag.x / uResolution.x;
  float X = (frag.x - uResolution.x * 0.5) / uResolution.y;
  float t = uTime;
  float reach = uPointer.z * exp(-pow((X - uPointer.x) / 0.38, 2.0));

  vec3 glow = vec3(0.0);
  float cover = 0.0;
  for (int k = 0; k < ${MAX_LAYERS}; k++) {
    if (k >= uLayers) break;
    float layer = float(k);
    float seed = layer * 13.7;
    float pace = t * (1.0 - layer * 0.18);
    float warp = snoise(vec2(X * 0.45 * uScale + pace * 0.02 + seed, pace * 0.05 + seed));
    float wave = snoise(vec2(X * 0.75 * uScale + warp * 0.35 - pace * 0.03 + seed, pace * 0.07 - seed)) * 0.72
      + snoise(vec2(X * 1.6 * uScale + warp * 0.5 + pace * 0.04 - seed, pace * 0.1 + seed * 0.5)) * 0.28;
    float hem = uHeight + layer * 0.07 + wave * 0.15 * uAmplitude;
    hem += reach * 0.08 * (layer < 0.5 ? 1.0 : 0.4);
    hem = mix(0.02, hem, uReveal);

    float soft = (0.04 + uBlend * 0.16) * (1.0 + layer * 0.9);
    float rise = hem - y;
    float low = -soft - uGlow * 0.14;
    float high = 0.26 + soft * 0.6;
    float body = pow(smootherstep(low, high, rise), 1.5 + uGlow * 0.6);
    float lobes = 0.86 + 0.14 * snoise(vec2(X * 0.9 * uScale - pace * 0.025 + seed, y * 0.3 + pace * 0.04));
    float alpha = body * lobes * (layer < 0.5 ? 1.0 : 0.32 / layer);
    alpha = clamp(alpha * (1.0 + reach * 0.25 * smootherstep(0.9, 0.0, abs(y - hem))), 0.0, 1.0);

    vec3 tint = ramp(u + 0.05 * sin(pace * 0.08 + layer * 2.3) + layer * 0.1 + max(rise, 0.0) * 0.05);
    glow = 1.0 - (1.0 - glow) * (1.0 - tint * alpha);
    cover = 1.0 - (1.0 - cover) * (1.0 - alpha);
  }

  float fade = smootherstep(0.0, 0.45, uReveal) * uOpacity;
  float strength = clamp(uBrightness, 0.0, 2.0);
  glow *= fade * min(strength, 1.0);
  cover *= fade * min(strength, 1.0);
  glow = 1.0 - pow(1.0 - glow, vec3(max(strength, 1.0)));
  float dither = (hash(frag) - 0.5) / 255.0;

  vec4 darkOut = vec4(glow + dither, clamp(cover + dither, 0.0, 1.0));
  vec3 lightTint = cover > 0.0001 ? glow / cover : vec3(0.0);
  float lightCover = cover * smootherstep(0.0, 0.25, cover);
  float lightAlpha = lightCover * 0.7;
  vec4 lightOut = vec4(lightTint * lightAlpha + dither, clamp(lightAlpha + dither, 0.0, 1.0));
  outColor = mix(darkOut, lightOut, uLightMode);
}`;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const toOklab = (rgb: number[]): number[] => {
  const [r, g, b] = rgb.map(c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ];
};

const compile = (gl: WebGL2RenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
};

const link = (gl: WebGL2RenderingContext): Program | null => {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.bindAttribLocation(program, 0, 'aPosition');
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  const uniforms: Record<string, WebGLUniformLocation | null> = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info) uniforms[info.name.replace('[0]', '')] = gl.getUniformLocation(program, info.name);
  }
  return { program, uniforms };
};

const Aurora = ({
  colorStops = ['#5227FF', '#7cff67', '#5227FF'],
  amplitude = 1,
  blend = 0.5,
  speed = 1,
  time,
  onReady,
  initialTime = 0,
  clockRef,
  height = 0.45,
  scale = 1,
  glow = 0.6,
  brightness = 1,
  layers = 1,
  direction = 'top',
  mouseInteraction = true,
  mouseStrength = 0.72,
  intro = true,
  opacity = 1,
  lightMode = false,
  paused = false,
  dpr,
  className = '',
  style
}: AuroraProps) => {
  const [unavailable, setUnavailable] = useState(false);
  const markReady = useBackgroundReady(onReady);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wakeRef = useRef<(() => void) | null>(null);
  const stops = (Array.isArray(colorStops) ? colorStops : []).filter(Boolean).map(String).slice(0, MAX_STOPS);
  const settings: Settings = {
    stops: stops.length >= 2 ? stops : stops.length === 1 ? [stops[0], stops[0]] : ['#5227FF', '#7cff67'],
    amplitude: Math.max(0, amplitude),
    blend: clamp(blend, 0, 1),
    speed,
    time,
    initialTime,
    clockRef,
    height: clamp(height, 0, 1),
    scale: Math.max(0.1, scale),
    glow: Math.max(0, glow),
    brightness: Math.max(0, brightness),
    layers: clamp(Math.round(layers), 1, MAX_LAYERS),
    flip: direction === 'bottom' ? 1 : 0,
    mouseInteraction,
    mouseStrength: clamp(mouseStrength, 0, 2),
    intro,
    opacity: clamp(opacity, 0, 1),
    lightMode,
    paused,
    dpr
  };
  const settingsRef = useRef(settings);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const gl = canvas?.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false
    });
    if (!container || !canvas) return;
    if (!gl) return setUnavailable(true);

    const program = link(gl);
    if (!program) return setUnavailable(true);
    const u = program.uniforms;

    const buffer = gl.createBuffer();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    let probe: CanvasRenderingContext2D | null = null;
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduce = motionPreference.matches;
    const cache = new Map<string, number[]>();
    const parse = (value: string): number[] => {
      const cached = cache.get(value);
      if (cached) return cached;
      const trimmed = value.trim();
      let rgb: number[] | null = null;
      if (trimmed.startsWith('#')) {
        const hex = trimmed.slice(1);
        if (hex.length === 6) {
          const n = parseInt(hex, 16);
          if (!Number.isNaN(n)) {
            rgb = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
          }
        } else if (hex.length === 3) {
          const r = parseInt(hex[0] + hex[0], 16);
          const g = parseInt(hex[1] + hex[1], 16);
          const b = parseInt(hex[2] + hex[2], 16);
          if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
            rgb = [r / 255, g / 255, b / 255];
          }
        }
      }
      if (!rgb) {
        rgb = [1, 1, 1];
        if (!probe) {
          probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        }
        if (probe) {
          probe.clearRect(0, 0, 1, 1);
          probe.fillStyle = '#ffffff';
          probe.fillStyle = value;
          probe.fillRect(0, 0, 1, 1);
          const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
          rgb = [r / 255, g / 255, b / 255];
        }
      }
      cache.set(value, rgb);
      return rgb;
    };
    const palette = new Float32Array(MAX_STOPS * 3);
    const currentStops = new Float32Array(MAX_STOPS * 3);
    const targetStops = new Float32Array(MAX_STOPS * 3);
    let stopsInitialized = false;
    let lastStopsKey = '';
    let lastLightMode = settingsRef.current.lightMode;

    const view = { width: 1, height: 1 };
    const pointer = { x: 0, y: 0, inside: false };
    const initSettings = settingsRef.current;
    const state = {
      clock: initSettings.initialTime,
      px: 0,
      py: 0.5,
      reach: 0,
      reveal: initSettings.intro && !reduce ? 0 : 1,
      height: initSettings.height,
      glow: initSettings.glow,
      brightness: initSettings.brightness,
      opacity: initSettings.opacity,
      lightMode: initSettings.lightMode ? 1 : 0,
      amplitude: initSettings.amplitude,
      blend: initSettings.blend
    };
    let raf = 0;
    let last = 0;
    let visible = true;

    const computeTargets = (s: Settings) => {
      const stopsKey = s.stops.join('|');
      if (stopsInitialized && stopsKey === lastStopsKey) return;
      lastStopsKey = stopsKey;
      const converted = s.stops.map(value => toOklab(parse(value)));
      for (let i = 0; i < MAX_STOPS; i++) {
        const stop = converted[Math.min(i, converted.length - 1)] ?? [0.5, 0, 0];
        targetStops[i * 3] = stop[0];
        targetStops[i * 3 + 1] = stop[1];
        targetStops[i * 3 + 2] = stop[2];
      }
      if (!stopsInitialized) {
        currentStops.set(targetStops);
        stopsInitialized = true;
      }
    };

    const render = () => {
      const s = settingsRef.current;
      computeTargets(s);
      palette.set(currentStops);
      const reveal = state.reveal;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program.program);
      gl.bindVertexArray(vao);
      gl.uniform2f(u.uResolution, canvas.width, canvas.height);
      gl.uniform1f(u.uTime, s.time !== undefined ? s.time * s.speed * 0.1 : state.clock);
      gl.uniform3fv(u.uStops, palette);
      gl.uniform1i(u.uStopCount, s.stops.length);
      gl.uniform1f(u.uAmplitude, state.amplitude);
      gl.uniform1f(u.uBlend, state.blend);
      gl.uniform1f(u.uHeight, state.height);
      gl.uniform1f(u.uScale, s.scale);
      gl.uniform1f(u.uGlow, state.glow);
      gl.uniform1f(u.uBrightness, state.brightness);
      gl.uniform1i(u.uLayers, s.layers);
      gl.uniform1f(u.uFlip, s.flip);
      gl.uniform3f(u.uPointer, state.px, state.py, state.reach);
      gl.uniform1f(u.uReveal, 1 - Math.pow(1 - reveal, 4));
      gl.uniform1f(u.uOpacity, state.opacity);
      gl.uniform1f(u.uLightMode, state.lightMode);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      markReady();
    };

    const stepVisualLerp = (s: Settings, dt: number): boolean => {
      computeTargets(s);
      const k = reduce ? 1 : 1 - Math.exp(-dt / 0.24);
      let settling = false;

      const lerpVal = (cur: number, target: number) => {
        const diff = target - cur;
        if (Math.abs(diff) < 0.0008) return target;
        settling = true;
        return cur + diff * k;
      };

      state.height = lerpVal(state.height, s.height);
      state.glow = lerpVal(state.glow, s.glow);
      state.brightness = lerpVal(state.brightness, s.brightness);
      state.opacity = lerpVal(state.opacity, s.opacity);
      state.lightMode = lerpVal(state.lightMode, s.lightMode ? 1 : 0);
      state.amplitude = lerpVal(state.amplitude, s.amplitude);
      state.blend = lerpVal(state.blend, s.blend);

      for (let i = 0; i < MAX_STOPS * 3; i++) {
        currentStops[i] = lerpVal(currentStops[i], targetStops[i]);
      }
      return settling;
    };

    const frame = (now: number) => {
      raf = 0;
      if (!visible || document.hidden) return;
      const s = settingsRef.current;
      const dt = last ? clamp((now - last) / 1000, 0.0005, 0.05) : 1 / 60;
      last = now;
      const visualSettling = stepVisualLerp(s, dt);
      if (s.clockRef) s.clockRef.current = state.clock;
      if (s.paused || reduce) {
        state.reveal = 1;
        render();
        if (visualSettling) {
          raf = requestAnimationFrame(frame);
        } else {
          last = 0;
        }
        return;
      }
      state.clock += dt * s.speed;
      if (s.clockRef) s.clockRef.current = state.clock;
      const engaged = s.mouseInteraction && pointer.inside;
      const follow = 1 - Math.exp(-dt / 0.35);
      if (engaged) {
        const tx = (pointer.x - view.width / 2) / Math.max(1, view.height);
        const ty = s.flip
          ? 1 - pointer.y / Math.max(1, view.height)
          : pointer.y / Math.max(1, view.height);
        state.px += (tx - state.px) * follow;
        state.py += (ty - state.py) * follow;
      }
      const targetReach = engaged ? s.mouseStrength : 0;
      state.reach += (targetReach - state.reach) * (1 - Math.exp(-dt / (engaged ? 0.55 : 1.1)));
      if (!s.intro) state.reveal = 1;
      else if (state.reveal < 1) state.reveal = Math.min(1, state.reveal + dt / INTRO_SECONDS);
      render();
      raf = requestAnimationFrame(frame);
    };

    const wake = () => {
      if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame);
    };

    const resize = () => {
      const s = settingsRef.current;
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      const ratio = Math.min(s.dpr || window.devicePixelRatio || 1, 2);
      view.width = width;
      view.height = height;
      resizeCanvas(canvas, width, height, ratio);
      render();
      wake();
    };

    const onPointerMove = (event: PointerEvent) => {
      const s = settingsRef.current;
      if (reduce || s.paused || !s.mouseInteraction || !event.isPrimary) return;
      const rect = container.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      const wasInside = pointer.inside;
      pointer.inside = pointer.x >= 0 && pointer.y >= 0 && pointer.x <= rect.width && pointer.y <= rect.height;
      if (pointer.inside && !wasInside) {
        state.px = (pointer.x - rect.width / 2) / Math.max(1, rect.height);
        state.py = s.flip ? 1 - pointer.y / Math.max(1, rect.height) : pointer.y / Math.max(1, rect.height);
      }
      wake();
    };

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') pointer.inside = false;
    };

    const onPointerLeave = () => {
      pointer.inside = false;
    };

    const onVisibility = () => {
      last = 0;
      wake();
    };

    const onMotionPreference = () => {
      reduce = motionPreference.matches;
      pointer.inside = false;
      state.reach = 0;
      last = 0;
      wake();
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    const intersection = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      if (visible) {
        last = 0;
        wake();
      }
    });
    intersection.observe(container);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    document.documentElement.addEventListener('pointerleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibility);
    motionPreference.addEventListener('change', onMotionPreference);
    resize();

    let lastDpr = settingsRef.current.dpr;
    wakeRef.current = () => {
      const s = settingsRef.current;
      if (s.lightMode !== lastLightMode) {
        lastLightMode = s.lightMode;
        computeTargets(s);
        currentStops.set(targetStops);
        state.lightMode = s.lightMode ? 1 : 0;
        state.brightness = s.brightness;
        render();
      }
      if (s.dpr !== lastDpr) {
        lastDpr = s.dpr;
        resize();
        return;
      }
      if (!raf) render();
      wake();
    };

    return () => {
      cancelAnimationFrame(raf);
      wakeRef.current = null;
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      motionPreference.removeEventListener('change', onMotionPreference);
      gl.deleteProgram(program.program);
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vao);
      if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [markReady]);

  useLayoutEffect(() => {
    settingsRef.current = settings;
    wakeRef.current?.();
  });

  if (unavailable) return <BackgroundPreview type="aurora" lightMode={lightMode} onReady={markReady} />;

  return (
    <div
      ref={containerRef}
      className={['relative h-full w-full overflow-hidden', className].filter(Boolean).join(' ')}
      style={style}
    >
      <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" aria-hidden="true" />
    </div>
  );
};

export default Aurora;
