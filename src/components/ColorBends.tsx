'use client';

import { resizeCanvas } from './backgrounds/resizeCanvas';
import { useBackgroundReady } from './backgrounds/useBackgroundReady';
import { BackgroundPreview } from './backgrounds/BackgroundPreview';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

export interface ColorBendsProps {
  className?: string;
  style?: CSSProperties;
  rotation?: number;
  speed?: number;
  colors?: string[];
  transparent?: boolean;
  autoRotate?: number;
  scale?: number;
  frequency?: number;
  warpStrength?: number;
  mouseInfluence?: number;
  parallax?: number;
  noise?: number;
  iterations?: number;
  intensity?: number;
  bandWidth?: number;
  opacity?: number;
  lightMode?: boolean;
  paused?: boolean;
  onReady?: () => void;
  initialTime?: number;
  clockRef?: { current: number };
  dpr?: number;
}

type Settings = {
  rotation: number;
  speed: number;
  colors: string[];
  transparent: boolean;
  autoRotate: number;
  scale: number;
  frequency: number;
  warpStrength: number;
  mouseInfluence: number;
  parallax: number;
  noise: number;
  iterations: number;
  intensity: number;
  bandWidth: number;
  opacity: number;
  lightMode: boolean;
  paused: boolean;
  initialTime: number;
  clockRef?: { current: number };
  dpr?: number;
};

type Program = {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
};

const MAX_COLORS = 8;

const VERTEX = `#version 300 es
in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;

#define MAX_COLORS ${MAX_COLORS}

uniform vec2 uCanvas;
uniform float uTime;
uniform float uSpeed;
uniform vec2 uRot;
uniform int uColorCount;
uniform vec3 uColors[MAX_COLORS];
uniform int uTransparent;
uniform float uScale;
uniform float uFrequency;
uniform float uWarpStrength;
uniform vec2 uPointer;
uniform float uMouseInfluence;
uniform float uParallax;
uniform float uNoise;
uniform int uIterations;
uniform float uIntensity;
uniform float uBandWidth;
uniform float uOpacity;
uniform float uLightMode;

in vec2 vUv;
out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  float t = uTime * uSpeed;
  vec2 p = vUv * 2.0 - 1.0;
  p += uPointer * uParallax * 0.1;
  vec2 rp = vec2(p.x * uRot.x - p.y * uRot.y, p.x * uRot.y + p.y * uRot.x);
  vec2 q = vec2(rp.x * (uCanvas.x / max(uCanvas.y, 1.0)), rp.y);
  q /= max(uScale, 0.0001);
  q /= 0.5 + 0.2 * dot(q, q);
  q += 0.2 * cos(t) - 7.56;
  vec2 shift = vec2(0.2 * cos(t) - 7.56);
  vec2 toward = uPointer - rp;
  q += toward * uMouseInfluence * 0.2;

  for (int j = 0; j < 5; j++) {
    if (j >= uIterations - 1) break;
    vec2 rr = sin(1.5 * (q.yx * uFrequency) + 2.0 * cos(q * uFrequency));
    q += (rr - q) * 0.15;
    shift *= 0.85;
  }

  vec3 col = vec3(0.0);
  float a = 1.0;
  float cover = 0.0;

  if (uColorCount > 0) {
    vec2 s = q;
    vec3 sumCol = vec3(0.0);
    for (int i = 0; i < MAX_COLORS; ++i) {
      if (i >= uColorCount) break;
      s -= 0.01;
      vec2 r = sin(1.5 * (s.yx * uFrequency) + 2.0 * cos(s * uFrequency));
      float m0 = length(r + sin(5.0 * r.y * uFrequency - 3.0 * t + float(i)) / 4.0);
      float kBelow = clamp(uWarpStrength, 0.0, 1.0);
      float kMix = pow(kBelow, 0.3);
      float gain = 1.0 + max(uWarpStrength - 1.0, 0.0);
      vec2 disp = (r - s) * kBelow;
      vec2 warped = s + disp * gain;
      float spare = 1.0 - kBelow * gain;
      if (spare != 0.0) warped -= shift * spare;
      float m1 = length(warped + sin(5.0 * warped.y * uFrequency - 3.0 * t + float(i)) / 4.0);
      float m = mix(m0, m1, kMix);
      float w = 1.0 - exp(-uBandWidth / exp(uBandWidth * m));
      sumCol += uColors[i] * w;
      cover = max(cover, w);
    }
    col = clamp(sumCol, 0.0, 1.0);
    a = uTransparent > 0 ? cover : 1.0;
  } else {
    vec2 s = q;
    for (int k = 0; k < 3; ++k) {
      s -= 0.01;
      vec2 r = sin(1.5 * (s.yx * uFrequency) + 2.0 * cos(s * uFrequency));
      float m0 = length(r + sin(5.0 * r.y * uFrequency - 3.0 * t + float(k)) / 4.0);
      float kBelow = clamp(uWarpStrength, 0.0, 1.0);
      float kMix = pow(kBelow, 0.3);
      float gain = 1.0 + max(uWarpStrength - 1.0, 0.0);
      vec2 disp = (r - s) * kBelow;
      vec2 warped = s + disp * gain;
      float spare = 1.0 - kBelow * gain;
      if (spare != 0.0) warped -= shift * spare;
      float m1 = length(warped + sin(5.0 * warped.y * uFrequency - 3.0 * t + float(k)) / 4.0);
      float m = mix(m0, m1, kMix);
      col[k] = 1.0 - exp(-uBandWidth / exp(uBandWidth * m));
    }
    cover = max(max(col.r, col.g), col.b);
    a = uTransparent > 0 ? cover : 1.0;
  }

  vec3 darkCol = clamp(col * uIntensity, 0.0, 1.0);

  if (uNoise > 0.0001) {
    float n = fract(sin(dot(gl_FragCoord.xy + vec2(uTime), vec2(12.9898, 78.233))) * 43758.5453123);
    darkCol = clamp(darkCol + (n - 0.5) * uNoise, 0.0, 1.0);
  }

  float dither = (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  float darkAlpha = clamp(a * uOpacity + dither, 0.0, 1.0);
  vec3 darkRgb = (uTransparent > 0) ? darkCol * darkAlpha : darkCol * uOpacity;
  vec4 darkOut = vec4(clamp(darkRgb + dither, 0.0, 1.0), darkAlpha);

  vec3 lightTint = cover > 0.0001 ? clamp(col / max(cover, 0.32), 0.0, 1.0) : vec3(0.0);
  lightTint = mix(lightTint, vec3(1.0), 0.16);
  float lightStrength = clamp(uIntensity * 0.72, 0.2, 1.15);
  float lightAlpha = clamp(
    cover * smoothstep(0.0, 0.3, cover) * uOpacity * 0.58 * lightStrength + dither,
    0.0,
    0.78
  );
  vec4 lightOut = vec4(clamp(lightTint * lightAlpha + dither, 0.0, 1.0), lightAlpha);

  outColor = mix(darkOut, lightOut, uLightMode);
}`;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const parseHexRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '').trim();
  if (h.length === 3) {
    const r = parseInt(h[0] + h[0], 16);
    const g = parseInt(h[1] + h[1], 16);
    const b = parseInt(h[2] + h[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r / 255, g / 255, b / 255];
    }
  } else if (h.length >= 6) {
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r / 255, g / 255, b / 255];
    }
  }
  return [1, 1, 1];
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
    if (info) {
      uniforms[info.name.replace('[0]', '')] = gl.getUniformLocation(
        program,
        info.name
      );
    }
  }
  return { program, uniforms };
};

export default function ColorBends({
  className = '',
  style,
  rotation = 45,
  speed = 0.2,
  colors = [],
  transparent = true,
  autoRotate = 0,
  scale = 1,
  frequency = 1,
  warpStrength = 1,
  mouseInfluence = 1,
  parallax = 0.5,
  noise = 0.08,
  iterations = 1,
  intensity = 1.25,
  bandWidth = 6,
  opacity = 1,
  lightMode = false,
  paused = false,
  onReady,
  initialTime = 0,
  clockRef,
  dpr,
}: ColorBendsProps) {
  const [unavailable, setUnavailable] = useState(false);
  const markReady = useBackgroundReady(onReady);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wakeRef = useRef<(() => void) | null>(null);

  const cleanColors = (Array.isArray(colors) ? colors : [])
    .filter(Boolean)
    .map(String)
    .slice(0, MAX_COLORS);

  const settings: Settings = {
    rotation,
    speed,
    colors: cleanColors,
    transparent,
    autoRotate,
    scale: Math.max(0.1, scale),
    frequency: Math.max(0.1, frequency),
    warpStrength: Math.max(0, warpStrength),
    mouseInfluence: Math.max(0, mouseInfluence),
    parallax: Math.max(0, parallax),
    noise: Math.max(0, noise),
    iterations: clamp(Math.round(iterations), 1, 5),
    intensity: Math.max(0, intensity),
    bandWidth: Math.max(0.5, bandWidth),
    opacity: clamp(opacity, 0, 1),
    lightMode,
    paused,
    initialTime,
    clockRef,
    dpr,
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
      stencil: false,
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
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduce = motionPreference.matches;

    const currentColors = new Float32Array(MAX_COLORS * 3);
    const targetColors = new Float32Array(MAX_COLORS * 3);
    let colorsInitialized = false;
    let lastColorsKey = '';
    let lastLightMode = settingsRef.current.lightMode;

    const init = settingsRef.current;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const state = {
      elapsed: init.initialTime,
      intensity: init.intensity,
      opacity: init.opacity,
      lightMode: init.lightMode ? 1 : 0,
    };

    let raf = 0;
    let last = 0;
    let visible = true;

    const computeTargetColors = (s: Settings) => {
      const key = s.colors.join('|');
      if (colorsInitialized && key === lastColorsKey) return;
      lastColorsKey = key;
      for (let i = 0; i < MAX_COLORS; i++) {
        const rgb =
          i < s.colors.length ? parseHexRgb(s.colors[i]) : ([0, 0, 0] as const);
        targetColors[i * 3] = rgb[0];
        targetColors[i * 3 + 1] = rgb[1];
        targetColors[i * 3 + 2] = rgb[2];
      }
      if (!colorsInitialized) {
        currentColors.set(targetColors);
        colorsInitialized = true;
      }
    };

    const render = () => {
      const s = settingsRef.current;
      computeTargetColors(s);
      const deg = (s.rotation % 360) + s.autoRotate * state.elapsed;
      const rad = (deg * Math.PI) / 180;

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program.program);
      gl.bindVertexArray(vao);
      gl.uniform2f(u.uCanvas, canvas.width, canvas.height);
      gl.uniform1f(u.uTime, state.elapsed);
      gl.uniform1f(u.uSpeed, s.speed);
      gl.uniform2f(u.uRot, Math.cos(rad), Math.sin(rad));
      gl.uniform1i(u.uColorCount, s.colors.length);
      gl.uniform3fv(u.uColors, currentColors);
      gl.uniform1i(u.uTransparent, s.transparent ? 1 : 0);
      gl.uniform1f(u.uScale, s.scale);
      gl.uniform1f(u.uFrequency, s.frequency);
      gl.uniform1f(u.uWarpStrength, s.warpStrength);
      gl.uniform2f(u.uPointer, pointer.x, pointer.y);
      gl.uniform1f(u.uMouseInfluence, s.mouseInfluence);
      gl.uniform1f(u.uParallax, s.parallax);
      gl.uniform1f(u.uNoise, s.noise);
      gl.uniform1i(u.uIterations, s.iterations);
      gl.uniform1f(u.uIntensity, state.intensity);
      gl.uniform1f(u.uBandWidth, s.bandWidth);
      gl.uniform1f(u.uOpacity, state.opacity);
      gl.uniform1f(u.uLightMode, state.lightMode);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      markReady();
    };

    const stepVisualLerp = (s: Settings, dt: number): boolean => {
      computeTargetColors(s);
      const k = reduce ? 1 : 1 - Math.exp(-dt / 0.24);
      let settling = false;

      const lerpVal = (cur: number, target: number) => {
        const diff = target - cur;
        if (Math.abs(diff) < 0.0008) return target;
        settling = true;
        return cur + diff * k;
      };

      state.intensity = lerpVal(state.intensity, s.intensity);
      state.opacity = lerpVal(state.opacity, s.opacity);
      state.lightMode = lerpVal(state.lightMode, s.lightMode ? 1 : 0);

      for (let i = 0; i < MAX_COLORS * 3; i++) {
        currentColors[i] = lerpVal(currentColors[i], targetColors[i]);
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
      if (s.clockRef) s.clockRef.current = state.elapsed;
      if (s.paused || reduce) {
        render();
        if (visualSettling) {
          raf = requestAnimationFrame(frame);
        } else {
          last = 0;
        }
        return;
      }

      state.elapsed += dt;
      if (s.clockRef) s.clockRef.current = state.elapsed;
      const ptrFollow = Math.min(1, dt * 6.5);
      pointer.x += (pointer.tx - pointer.x) * ptrFollow;
      pointer.y += (pointer.ty - pointer.y) * ptrFollow;

      render();
      raf = requestAnimationFrame(frame);
    };

    const wake = () => {
      if (!raf && visible && !document.hidden) {
        raf = requestAnimationFrame(frame);
      }
    };

    const resize = () => {
      const s = settingsRef.current;
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      const ratio = Math.min(s.dpr || window.devicePixelRatio || 1, 2);
      resizeCanvas(canvas, width, height, ratio);
      render();
      wake();
    };

    const onPointerMove = (event: PointerEvent) => {
      const s = settingsRef.current;
      if (!event.isPrimary || reduce || s.paused || (!s.mouseInfluence && !s.parallax)) return;
      const rect = container.getBoundingClientRect();
      const nx = ((event.clientX - rect.left) / (rect.width || 1)) * 2 - 1;
      const ny = -(((event.clientY - rect.top) / (rect.height || 1)) * 2 - 1);
      pointer.tx = clamp(nx, -1, 1);
      pointer.ty = clamp(ny, -1, 1);
      wake();
    };

    const onPointerLeave = () => {
      pointer.tx = 0;
      pointer.ty = 0;
    };

    const onPointerEnd = (event: PointerEvent) => {
      if (event.isPrimary && (event.pointerType === 'touch' || event.type === 'pointercancel')) {
        onPointerLeave();
      }
    };

    const onMotionPreference = () => {
      reduce = motionPreference.matches;
      if (reduce) {
        onPointerLeave();
        pointer.x = 0;
        pointer.y = 0;
      }
      last = 0;
      wake();
    };

    const onVisibility = () => {
      last = 0;
      wake();
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    const intersection = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (visible) {
        last = 0;
        wake();
      }
    });
    intersection.observe(container);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerEnd, { passive: true });
    window.addEventListener('pointercancel', onPointerEnd, { passive: true });
    window.addEventListener('blur', onPointerLeave);
    document.documentElement.addEventListener('pointerleave', onPointerLeave);
    motionPreference.addEventListener('change', onMotionPreference);
    document.addEventListener('visibilitychange', onVisibility);
    resize();

    let lastDpr = settingsRef.current.dpr;
    wakeRef.current = () => {
      const s = settingsRef.current;
      if (s.lightMode !== lastLightMode) {
        lastLightMode = s.lightMode;
        computeTargetColors(s);
        currentColors.set(targetColors);
        state.lightMode = s.lightMode ? 1 : 0;
        state.intensity = s.intensity;
        state.opacity = s.opacity;
      }
      if (s.dpr !== lastDpr) {
        lastDpr = s.dpr;
        resize();
      } else {
        render();
        wake();
      }
    };

    return () => {
      wakeRef.current = null;
      if (raf) cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      window.removeEventListener('blur', onPointerLeave);
      motionPreference.removeEventListener('change', onMotionPreference);
      document.documentElement.removeEventListener(
        'pointerleave',
        onPointerLeave
      );
      document.removeEventListener('visibilitychange', onVisibility);
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program.program);
      if (!canvas.isConnected) {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    };
  }, [markReady]);

  useLayoutEffect(() => {
    settingsRef.current = settings;
    wakeRef.current?.();
  });

  if (unavailable) return <BackgroundPreview type="color-bends" lightMode={lightMode} onReady={markReady} />;

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full overflow-hidden ${className}`}
      style={style}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
