"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import type { SkyScene } from "@/lib/weather-theme";

type Mote = {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
};

type Star = {
  x: number;
  y: number;
  r: number;
  alpha: number;
  speed: number;
  phase: number;
  cool: boolean;
};

type ShootingStar = {
  active: boolean;
  elapsed: number;
  duration: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  cooldown: number;
};

type Cloud = {
  x: number;
  y: number;
  scale: number;
  speed: number;
  alpha: number;
  spriteIndex: number;
  layer: number;
};

type FogBand = {
  x: number;
  y: number;
  widthFactor: number;
  height: number;
  speed: number;
  phase: number;
  direction: number;
};

type RainDrop = {
  x: number;
  y: number;
  depth: number;
  length: number;
  speed: number;
  alpha: number;
};

type BoltPoint = {
  x: number;
  y: number;
};

type LightningState = {
  active: boolean;
  elapsed: number;
  duration: number;
  cooldown: number;
  x: number;
  y: number;
  radius: number;
  peak: number;
  withBolt: boolean;
  boltPoints: BoltPoint[];
};

type Weights = {
  motes: number;
  stars: number;
  cloud: number;
  darkCloud: number;
  fog: number;
  rain: number;
  rainDensity: number;
  storm: number;
  wind: number;
  night: number;
  cloudDensity: number;
};

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lerp(current: number, target: number, t: number) {
  return current + (target - current) * t;
}

function targetWeights(scene: SkyScene): Weights {
  const { mood, night, rainIntensity, windFactor, cloudDensity } = scene;
  let motes = 0;
  let stars = 0;
  let cloud = 0;
  let fog = 0;
  let rain = 0;
  let rainDensity = 0;
  let storm = 0;

  if (mood === "clear") {
    motes = night ? 0 : 1;
    stars = night ? 1 : 0;
  } else if (mood === "partly") {
    motes = night ? 0 : 0.35;
    stars = night ? 0.65 : 0;
    cloud = 0.55;
  } else if (mood === "cloudy") {
    cloud = 0.95;
  } else if (mood === "fog") {
    cloud = 0.2;
    fog = 1;
  } else if (mood === "rain") {
    cloud = 0.85;
    rain = 1;
    rainDensity = rainIntensity === "heavy" ? 1 : 0.45;
  } else if (mood === "storm") {
    cloud = 1;
    rain = 1;
    rainDensity = 1;
    storm = 1;
  }

  return {
    motes,
    stars,
    cloud,
    darkCloud: night || mood === "storm" || mood === "rain" ? 1 : 0,
    fog,
    rain,
    rainDensity,
    storm,
    wind: windFactor,
    night: night ? 1 : 0,
    cloudDensity,
  };
}

const CLOUD_SHAPES: Array<Array<{ cx: number; cy: number; rx: number; ry: number; a: number }>> = [
  [
    { cx: 0.24, cy: 0.6, rx: 0.22, ry: 0.22, a: 0.52 },
    { cx: 0.42, cy: 0.44, rx: 0.26, ry: 0.28, a: 0.66 },
    { cx: 0.63, cy: 0.48, rx: 0.24, ry: 0.25, a: 0.6 },
    { cx: 0.78, cy: 0.62, rx: 0.2, ry: 0.2, a: 0.48 },
    { cx: 0.5, cy: 0.66, rx: 0.42, ry: 0.2, a: 0.42 },
  ],
  [
    { cx: 0.2, cy: 0.58, rx: 0.18, ry: 0.19, a: 0.46 },
    { cx: 0.36, cy: 0.48, rx: 0.25, ry: 0.24, a: 0.62 },
    { cx: 0.56, cy: 0.42, rx: 0.28, ry: 0.29, a: 0.64 },
    { cx: 0.76, cy: 0.54, rx: 0.22, ry: 0.23, a: 0.52 },
    { cx: 0.48, cy: 0.64, rx: 0.44, ry: 0.18, a: 0.38 },
  ],
  [
    { cx: 0.28, cy: 0.56, rx: 0.24, ry: 0.24, a: 0.56 },
    { cx: 0.5, cy: 0.46, rx: 0.3, ry: 0.28, a: 0.65 },
    { cx: 0.72, cy: 0.56, rx: 0.24, ry: 0.22, a: 0.54 },
    { cx: 0.5, cy: 0.64, rx: 0.38, ry: 0.17, a: 0.4 },
  ],
];

function createCloudSprite(
  shapeIndex: number,
  colorRgb: string,
  highlightRgb: string,
): HTMLCanvasElement {
  const width = 420;
  const height = 220;
  const offscreen = document.createElement("canvas");
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext("2d");
  if (!ctx) return offscreen;

  const puffs = CLOUD_SHAPES[shapeIndex % CLOUD_SHAPES.length];
  for (const puff of puffs) {
    const cx = puff.cx * width;
    const cy = puff.cy * height;
    const rx = puff.rx * width;
    const ry = puff.ry * height;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const gradient = ctx.createRadialGradient(0, -rx * 0.18, rx * 0.08, 0, 0, rx);
    gradient.addColorStop(0, `rgba(${highlightRgb}, ${puff.a})`);
    gradient.addColorStop(0.5, `rgba(${colorRgb}, ${puff.a * 0.62})`);
    gradient.addColorStop(1, `rgba(${colorRgb}, 0)`);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return offscreen;
}

function createBoltPoints(
  rand: () => number,
  startX: number,
  startY: number,
  endY: number,
): BoltPoint[] {
  const segments = 6;
  const points: BoltPoint[] = [{ x: startX, y: startY }];
  let x = startX;
  for (let i = 1; i <= segments; i += 1) {
    const progress = i / segments;
    x += (rand() - 0.5) * 0.05;
    points.push({ x, y: startY + (endY - startY) * progress });
  }
  return points;
}

export function WeatherBackdrop({ scene }: { scene: SkyScene }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<SkyScene>(scene);
  const snapAndDrawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    sceneRef.current = scene;
    snapAndDrawRef.current?.();
  }, [scene]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rand = mulberry32(20261221);
    const lightSprites = CLOUD_SHAPES.map((_, idx) =>
      createCloudSprite(idx, "230, 238, 248", "255, 252, 246"),
    );
    const darkSprites = CLOUD_SHAPES.map((_, idx) =>
      createCloudSprite(idx, "38, 50, 72", "96, 114, 142"),
    );

    const motes: Mote[] = Array.from({ length: 24 }, () => ({
      x: rand(),
      y: rand(),
      r: 0.8 + rand() * 1.4,
      vx: 0.004 + rand() * 0.007,
      vy: -(0.005 + rand() * 0.009),
      alpha: 0.08 + rand() * 0.1,
      phase: rand() * Math.PI * 2,
    }));

    const stars: Star[] = Array.from({ length: 112 }, () => ({
      x: rand(),
      y: Math.pow(rand(), 1.25) * 0.76,
      r: 0.5 + rand() * 1.4,
      alpha: 0.35 + rand() * 0.55,
      speed: 0.45 + rand() * 1.15,
      phase: rand() * Math.PI * 2,
      cool: rand() > 0.48,
    }));

    const clouds: Cloud[] = Array.from({ length: 15 }, (_, idx) => {
      const layer = idx < 5 ? 0 : idx < 10 ? 1 : 2;
      const baseScale = layer === 0 ? 0.95 : layer === 1 ? 1.25 : 1.55;
      const baseSpeed = layer === 0 ? 0.0045 : layer === 1 ? 0.008 : 0.0125;
      const baseY = layer === 0 ? 0.06 : layer === 1 ? 0.14 : 0.24;
      return {
        x: (idx / 15) * 1.4 - 0.2 + (rand() - 0.5) * 0.15,
        y: baseY + rand() * 0.26,
        scale: baseScale + rand() * 0.55,
        speed: baseSpeed + rand() * 0.004,
        alpha: layer === 0 ? 0.26 : layer === 1 ? 0.34 : 0.28,
        spriteIndex: idx % CLOUD_SHAPES.length,
        layer,
      };
    });

    const fogBands: FogBand[] = Array.from({ length: 5 }, (_, idx) => ({
      x: 0.1 + idx * 0.22,
      y: 0.36 + idx * 0.13,
      widthFactor: 1.3 + rand() * 0.45,
      height: 0.18 + rand() * 0.1,
      speed: 0.006 + rand() * 0.005,
      phase: rand() * Math.PI * 2,
      direction: idx % 2 === 0 ? 1 : -1,
    }));

    const rainDrops: RainDrop[] = Array.from({ length: 145 }, (_, idx) => {
      const depth = idx < 55 ? 0 : idx < 105 ? 1 : 2;
      return {
        x: rand(),
        y: rand(),
        depth,
        length: depth === 0 ? 14 + rand() * 8 : depth === 1 ? 22 + rand() * 12 : 30 + rand() * 16,
        speed: depth === 0 ? 0.62 + rand() * 0.18 : depth === 1 ? 0.92 + rand() * 0.24 : 1.28 + rand() * 0.32,
        alpha: depth === 0 ? 0.14 : depth === 1 ? 0.24 : 0.34,
      };
    });

    const shootingStar: ShootingStar = {
      active: false,
      elapsed: 0,
      duration: 0.8,
      startX: 0.2,
      startY: 0.1,
      dx: 0.2,
      dy: 0.08,
      cooldown: 7 + rand() * 6,
    };

    const lightning: LightningState = {
      active: false,
      elapsed: 0,
      duration: 0.38,
      cooldown: 4.5 + rand() * 5,
      x: 0.5,
      y: 0.16,
      radius: 0.45,
      peak: 0.28,
      withBolt: false,
      boltPoints: [],
    };

    let width = window.innerWidth;
    let height = window.innerHeight;
    let time = 0;
    let weights = targetWeights(sceneRef.current);

    function resize() {
      if (!canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawFrame(allowTransients: boolean) {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      // Night stars & subtle shooting star
      if (weights.stars > 0.01) {
        for (const star of stars) {
          const twinkle = 0.62 + 0.38 * Math.sin(time * star.speed + star.phase);
          const alpha = weights.stars * star.alpha * twinkle;
          ctx.fillStyle = star.cool
            ? `rgba(214, 232, 255, ${alpha.toFixed(3)})`
            : `rgba(255, 248, 236, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(star.x * width, star.y * height, star.r, 0, Math.PI * 2);
          ctx.fill();
        }

        if (allowTransients && shootingStar.active) {
          const p = shootingStar.elapsed / shootingStar.duration;
          const fade = Math.sin(p * Math.PI);
          const headX = (shootingStar.startX + shootingStar.dx * p) * width;
          const headY = (shootingStar.startY + shootingStar.dy * p) * height;
          const tailX = headX - shootingStar.dx * width * 0.16;
          const tailY = headY - shootingStar.dy * height * 0.16;
          const grad = ctx.createLinearGradient(headX, headY, tailX, tailY);
          grad.addColorStop(0, `rgba(255, 255, 255, ${(fade * weights.stars * 0.65).toFixed(3)})`);
          grad.addColorStop(1, "rgba(255, 255, 255, 0)");
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(headX, headY);
          ctx.lineTo(tailX, tailY);
          ctx.stroke();
        }
      }

      // Soft warm sunlit motes
      if (weights.motes > 0.01) {
        for (const mote of motes) {
          const pulse = 0.72 + 0.28 * Math.sin(time * 0.9 + mote.phase);
          const alpha = weights.motes * mote.alpha * pulse;
          ctx.fillStyle = `rgba(255, 247, 224, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(mote.x * width, mote.y * height, mote.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Distant sheet lightning glow & subtle cloud bolt
      if (allowTransients && weights.storm > 0.05 && lightning.active) {
        const p = lightning.elapsed / lightning.duration;
        const pulse1 = Math.exp(-Math.pow((p - 0.16) / 0.09, 2));
        const pulse2 = 0.7 * Math.exp(-Math.pow((p - 0.42) / 0.13, 2));
        const env = Math.max(pulse1, pulse2) * Math.max(0, 1 - p * 0.35);
        const flashAlpha = lightning.peak * weights.storm * env;

        const cx = lightning.x * width;
        const cy = lightning.y * height;
        const radius = lightning.radius * Math.max(width, height);
        const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        glow.addColorStop(0, `rgba(218, 228, 255, ${flashAlpha.toFixed(3)})`);
        glow.addColorStop(0.45, `rgba(182, 198, 238, ${(flashAlpha * 0.42).toFixed(3)})`);
        glow.addColorStop(1, "rgba(182, 198, 238, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, height);

        if (lightning.withBolt && lightning.elapsed <= 0.13 && lightning.boltPoints.length > 1) {
          const boltAlpha = Math.min(0.45, (1 - lightning.elapsed / 0.13) * 0.45 * weights.storm);
          ctx.strokeStyle = `rgba(232, 240, 255, ${boltAlpha.toFixed(3)})`;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(lightning.boltPoints[0].x * width, lightning.boltPoints[0].y * height);
          for (let i = 1; i < lightning.boltPoints.length; i += 1) {
            ctx.lineTo(lightning.boltPoints[i].x * width, lightning.boltPoints[i].y * height);
          }
          ctx.stroke();
        }
      }

      // Multi-depth volumetric clouds
      if (weights.cloud > 0.01) {
        const densityScale = 0.65 + 0.35 * weights.cloudDensity;
        const baseWidth = Math.max(300, Math.min(width * 0.56, 560));
        for (const cloud of clouds) {
          const drawW = baseWidth * cloud.scale;
          const drawH = drawW * (220 / 420);
          const x = cloud.x * width - drawW * 0.5;
          const y = cloud.y * height - drawH * 0.5;
          const combinedAlpha = weights.cloud * densityScale * cloud.alpha;

          if (weights.darkCloud < 0.99) {
            ctx.globalAlpha = combinedAlpha * (1 - weights.darkCloud);
            ctx.drawImage(lightSprites[cloud.spriteIndex], x, y, drawW, drawH);
          }
          if (weights.darkCloud > 0.01) {
            ctx.globalAlpha = combinedAlpha * weights.darkCloud;
            ctx.drawImage(darkSprites[cloud.spriteIndex], x, y, drawW, drawH);
          }
        }
        ctx.globalAlpha = 1;
      }

      // Drifting translucent fog bands
      if (weights.fog > 0.01) {
        for (const band of fogBands) {
          const wave = 0.5 + 0.5 * Math.sin(time * 0.35 + band.phase);
          const baseAlpha = lerp(0.1 + wave * 0.1, 0.07 + wave * 0.09, weights.night);
          const alpha = baseAlpha * weights.fog;
          const rx = (band.widthFactor * width) / 2;
          const ry = (band.height * height) / 2;
          const cx = band.x * width;
          const cy = band.y * height;

          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(1, ry / rx);
          const grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
          const rgb = weights.night > 0.5 ? "206, 218, 228" : "240, 246, 250";
          grad.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
          grad.addColorStop(0.55, `rgba(${rgb}, ${(alpha * 0.52).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, rx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Multi-depth angled rain streaks & soft bottom splash mist
      if (weights.rain > 0.01) {
        const activeCount = Math.max(
          20,
          Math.round(lerp(65, rainDrops.length, weights.rainDensity)),
        );
        const angleRad = ((4 + weights.wind * 10) * Math.PI) / 180;
        const sinA = Math.sin(angleRad);
        const cosA = Math.cos(angleRad);

        ctx.lineCap = "round";
        for (let i = 0; i < activeCount; i += 1) {
          const drop = rainDrops[i];
          const x1 = drop.x * width;
          const y1 = drop.y * height;
          const x2 = x1 - sinA * drop.length;
          const y2 = y1 - cosA * drop.length;
          const alpha = weights.rain * drop.alpha * (0.72 + 0.28 * weights.rainDensity);

          const grad = ctx.createLinearGradient(x1, y1, x2, y2);
          grad.addColorStop(0, `rgba(220, 236, 252, ${alpha.toFixed(3)})`);
          grad.addColorStop(1, "rgba(220, 236, 252, 0)");
          ctx.strokeStyle = grad;
          ctx.lineWidth = drop.depth === 2 ? 1.25 : 0.9;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }

        const mistAlpha = weights.rain * lerp(0.06, 0.14, weights.rainDensity);
        const mistGrad = ctx.createLinearGradient(0, height * 0.86, 0, height);
        mistGrad.addColorStop(0, "rgba(210, 228, 245, 0)");
        mistGrad.addColorStop(1, `rgba(210, 228, 245, ${mistAlpha.toFixed(3)})`);
        ctx.fillStyle = mistGrad;
        ctx.fillRect(0, height * 0.86, width, height * 0.14);
      }
    }

    function updateSimulation(dt: number) {
      const target = targetWeights(sceneRef.current);
      const ease = Math.min(1, dt * 2.4);

      weights.motes = lerp(weights.motes, target.motes, ease);
      weights.stars = lerp(weights.stars, target.stars, ease);
      weights.cloud = lerp(weights.cloud, target.cloud, ease);
      weights.darkCloud = lerp(weights.darkCloud, target.darkCloud, ease);
      weights.fog = lerp(weights.fog, target.fog, ease);
      weights.rain = lerp(weights.rain, target.rain, ease);
      weights.rainDensity = lerp(weights.rainDensity, target.rainDensity, ease);
      weights.storm = lerp(weights.storm, target.storm, ease);
      weights.wind = lerp(weights.wind, target.wind, ease);
      weights.night = lerp(weights.night, target.night, ease);
      weights.cloudDensity = lerp(weights.cloudDensity, target.cloudDensity, ease);

      time += dt;

      // Update motes
      if (weights.motes > 0.01) {
        for (const mote of motes) {
          mote.x += (mote.vx + weights.wind * 0.004) * dt;
          mote.y += mote.vy * dt;
          if (mote.y < -0.04) {
            mote.y = 1.04;
            mote.x = rand();
          }
          if (mote.x > 1.04) mote.x = -0.04;
        }
      }

      // Update occasional shooting star
      if (weights.stars > 0.25) {
        if (shootingStar.active) {
          shootingStar.elapsed += dt;
          if (shootingStar.elapsed >= shootingStar.duration) {
            shootingStar.active = false;
            shootingStar.cooldown = 9 + rand() * 7;
          }
        } else {
          shootingStar.cooldown -= dt;
          if (shootingStar.cooldown <= 0) {
            shootingStar.active = true;
            shootingStar.elapsed = 0;
            shootingStar.duration = 0.72 + rand() * 0.25;
            shootingStar.startX = 0.1 + rand() * 0.55;
            shootingStar.startY = 0.06 + rand() * 0.22;
            shootingStar.dx = 0.18 + rand() * 0.14;
            shootingStar.dy = 0.06 + rand() * 0.06;
          }
        }
      } else {
        shootingStar.active = false;
      }

      // Update clouds
      if (weights.cloud > 0.01) {
        const windSpeedBoost = 0.7 + weights.wind * 1.1;
        for (const cloud of clouds) {
          cloud.x += cloud.speed * windSpeedBoost * dt;
          if (cloud.x > 1.32) {
            cloud.x = -0.32;
          }
        }
      }

      // Update fog bands
      if (weights.fog > 0.01) {
        for (const band of fogBands) {
          band.x += band.speed * band.direction * (0.65 + weights.wind * 0.6) * dt;
          if (band.x > 0.85) band.direction = -1;
          if (band.x < 0.15) band.direction = 1;
        }
      }

      // Update rain streaks
      if (weights.rain > 0.01) {
        const angleRad = ((4 + weights.wind * 10) * Math.PI) / 180;
        const speedBoost = 0.85 + weights.rainDensity * 0.35;
        const driftX = Math.sin(angleRad);
        for (const drop of rainDrops) {
          drop.y += drop.speed * speedBoost * dt;
          drop.x += drop.speed * driftX * 0.45 * dt;
          if (drop.y > 1.08) {
            drop.y = -0.06 - rand() * 0.1;
            drop.x = rand();
          }
          if (drop.x > 1.08) {
            drop.x = -0.06;
          }
        }
      }

      // Update distant storm sheet lightning
      if (weights.storm > 0.25) {
        if (lightning.active) {
          lightning.elapsed += dt;
          if (lightning.elapsed >= lightning.duration) {
            lightning.active = false;
            lightning.cooldown = 6 + rand() * 6;
          }
        } else {
          lightning.cooldown -= dt;
          if (lightning.cooldown <= 0) {
            const startX = 0.18 + rand() * 0.64;
            const startY = 0.04 + rand() * 0.12;
            lightning.active = true;
            lightning.elapsed = 0;
            lightning.duration = 0.38;
            lightning.x = startX;
            lightning.y = startY + 0.08;
            lightning.radius = 0.38 + rand() * 0.2;
            lightning.peak = 0.24 + rand() * 0.12;
            lightning.withBolt = rand() > 0.42;
            lightning.boltPoints = lightning.withBolt
              ? createBoltPoints(rand, startX, startY, startY + 0.16 + rand() * 0.08)
              : [];
          }
        }
      } else {
        lightning.active = false;
      }
    }

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery.matches;
    let rafId = 0;
    let lastTs = 0;

    function stopLoop() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTs = 0;
    }

    function frame(ts: number) {
      if (document.hidden || reducedMotion) {
        stopLoop();
        return;
      }
      if (lastTs === 0) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      updateSimulation(dt);
      drawFrame(true);
      rafId = requestAnimationFrame(frame);
    }

    function startLoop() {
      if (reducedMotion || document.hidden || rafId) return;
      lastTs = 0;
      rafId = requestAnimationFrame(frame);
    }

    function handleResize() {
      resize();
      if (reducedMotion) {
        weights = targetWeights(sceneRef.current);
        drawFrame(false);
      }
    }

    function handleVisibility() {
      if (document.hidden) {
        stopLoop();
      } else if (reducedMotion) {
        weights = targetWeights(sceneRef.current);
        drawFrame(false);
      } else {
        startLoop();
      }
    }

    function handleMotionChange(event: MediaQueryListEvent) {
      reducedMotion = event.matches;
      if (reducedMotion) {
        stopLoop();
        weights = targetWeights(sceneRef.current);
        drawFrame(false);
      } else {
        startLoop();
      }
    }

    snapAndDrawRef.current = () => {
      if (reducedMotion) {
        weights = targetWeights(sceneRef.current);
        drawFrame(false);
      }
    };

    resize();
    weights = targetWeights(sceneRef.current);
    drawFrame(!reducedMotion);
    if (!reducedMotion) {
      startLoop();
    }

    window.addEventListener("resize", handleResize);
    document.addEventListener("visibilitychange", handleVisibility);
    motionQuery.addEventListener("change", handleMotionChange);

    return () => {
      stopLoop();
      snapAndDrawRef.current = null;
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibility);
      motionQuery.removeEventListener("change", handleMotionChange);
    };
  }, []);

  const sunOpacity =
    !scene.night && scene.mood === "clear"
      ? 1
      : !scene.night && scene.mood === "partly"
        ? 0.55
        : 0;
  const moonOpacity =
    scene.night && scene.mood === "clear"
      ? 0.9
      : scene.night && scene.mood === "partly"
        ? 0.5
        : 0;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div
        className="sky-gradient absolute inset-0"
        style={
          {
            "--sky-from": scene.colors.from,
            "--sky-via": scene.colors.via,
            "--sky-to": scene.colors.to,
          } as CSSProperties
        }
      />

      {/* Daytime sun corona & soft drifting light rays */}
      <div
        className="absolute inset-0 transition-opacity duration-1000"
        style={{ opacity: sunOpacity }}
      >
        <div
          className="sky-glow-breathe absolute -top-28 -right-24 h-[34rem] w-[34rem] rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(255,248,220,0.42) 0%, rgba(255,232,175,0.2) 32%, rgba(255,216,140,0.06) 58%, rgba(255,216,140,0) 76%)",
          }}
        />
        <div
          className="sky-rays-sway absolute -top-44 -right-40 h-[48rem] w-[48rem]"
          style={{
            background:
              "conic-gradient(from 195deg at 50% 50%, rgba(255,248,220,0) 0deg, rgba(255,248,220,0.08) 12deg, rgba(255,248,220,0) 26deg, rgba(255,244,210,0.055) 42deg, rgba(255,248,220,0) 58deg, rgba(255,244,210,0.065) 74deg, rgba(255,248,220,0) 92deg, rgba(255,248,220,0.03) 120deg, rgba(255,248,220,0) 160deg)",
            maskImage: "radial-gradient(circle, black 10%, transparent 68%)",
            WebkitMaskImage: "radial-gradient(circle, black 10%, transparent 68%)",
          }}
        />
      </div>

      {/* Nighttime lunar aura & soft glowing disc */}
      <div
        className="absolute inset-0 transition-opacity duration-1000"
        style={{ opacity: moonOpacity }}
      >
        <div
          className="sky-glow-breathe absolute -top-20 -right-16 h-[24rem] w-[24rem] rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(220,235,255,0.28) 0%, rgba(168,198,242,0.12) 38%, rgba(132,168,225,0) 72%)",
          }}
        />
        <div
          className="absolute top-12 right-14 size-10 rounded-full bg-blue-50/85"
          style={{
            boxShadow:
              "0 0 26px 8px rgba(210, 228, 255, 0.32), 0 0 60px 18px rgba(155, 190, 240, 0.16)",
          }}
        />
      </div>

      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      <div
        className={
          scene.mood === "fog" && !scene.night
            ? "absolute inset-0 bg-linear-to-b from-black/15 via-black/5 to-black/20"
            : "absolute inset-0 bg-linear-to-b from-black/10 via-transparent to-black/20"
        }
      />
    </div>
  );
}
