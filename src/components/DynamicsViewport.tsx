import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CirclePlay,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import type {
  DiscreteMapResult,
  EquilibriumInfo,
  OdeRunResult,
  VectorFieldResult,
} from '../utils/dynamicsSolvers';
import type { SystemKind } from '../utils/dynamicsPresets';

import type { view } from '../utils/graphProject';

export type DynamicsSubView = 'phase' | 'timeseries' | 'cobweb' | 'bifurcation' | 'basin' | 'recurrence' | 'diagnostics';
export type ColorMode = 'time' | 'speed' | 'var';

interface DynamicsViewportProps {
  kind: SystemKind;
  varNames: string[];
  projection: [number, number, number];
  viewSettings: typeof view;
  odeMain: OdeRunResult | null;
  odeExtras: OdeRunResult[];
  odePerturbed: OdeRunResult | null;
  divergence: Float64Array | null;
  mapResult: DiscreteMapResult | null;
  bifurcation: { points: Float32Array; count: number; paramName: string; varName: string } | null;
  lyapunov: {
    times: Float64Array;
    lambdas: Float64Array;
    largest: number;
    interpretation: string;
    spectrum?: number[];
    kaplanYorkeDim?: number;
  } | null;
  poincare: { crossings: Float64Array; returnMap: Float32Array; crossingCount: number } | null;
  equilibria: EquilibriumInfo[];
  vectorField: VectorFieldResult | null;
  manifolds: Array<{ kind: 'stable' | 'unstable'; states: Float64Array; dim: number; count: number }>;
  basin: { grid: Int16Array; size: number; attractorCount: number } | null;
  dimensions: { boxDim: number; corrDim: number; freqs: Float32Array; mags: Float32Array } | null;
  recurrence: { matrix: Uint8Array; size: number; recurrenceRate: number } | null;
  poincareSection: { varIdx: number; value: number };
  subView: DynamicsSubView;
  computing: boolean;
  error: string;
}

function hslColor(t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const hue = 225 - clamped * 215; // blue -> cyan -> green -> orange -> red
  return `hsl(${hue.toFixed(0)}, 82%, 50%)`;
}

function isDarkHex(hex: string): boolean {
  const m = /^#([a-f0-9]{2})([a-f0-9]{2})([a-f0-9]{2})$/i.exec(hex.trim());
  if (!m) return false;
  const lum = (0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16)) / 255;
  return lum < 0.5;
}

export function DynamicsViewport({
  kind,
  varNames,
  projection,
  viewSettings,
  odeMain,
  odeExtras,
  odePerturbed,
  divergence,
  mapResult,
  bifurcation,
  lyapunov,
  poincare,
  equilibria,
  vectorField,
  manifolds,
  basin,
  dimensions,
  recurrence,
  poincareSection,
  subView,
  computing,
  error,
}: DynamicsViewportProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [trailMode, setTrailMode] = useState<'fade' | 'persistent'>('persistent');
  const [trailLen, setTrailLen] = useState(600);
  const [colorMode, setColorMode] = useState<ColorMode>('time');
  const [playIndex, setPlayIndex] = useState(0);
  const [playbackOpen, setPlaybackOpen] = useState(false);

  // Camera for 2D/3D phase view
  const [cam, setCam] = useState({ yaw: 0.65, pitch: 0.52, zoom: 1, panX: 0, panY: 0 });
  const dragRef = useRef<{ x: number; y: number; yaw: number; pitch: number; panX: number; panY: number; pan: boolean } | null>(null);

  const is3D = kind === 'ode' && projection[2] >= 0 && varNames.length >= 3;
  const totalCount = kind === 'ode' ? odeMain?.count ?? 0 : mapResult?.count ?? 0;

  // Decoupled animation loop (never alters solver dt)
  useEffect(() => {
    if (!playing || totalCount <= 1 || subView !== 'phase') return;
    let raf = 0;
    let last = performance.now();
    const stepRate = Math.max(30, totalCount / 10) * speed;
    const tick = (now: number) => {
      const dtSec = Math.min(0.05, (now - last) / 1000);
      last = now;
      setPlayIndex((prev) => {
        const delta = Math.max(1, Math.round(stepRate * dtSec));
        if (reverse) {
          const next = prev - delta;
          return next <= 0 ? totalCount - 1 : next;
        }
        const next = prev + delta;
        return next >= totalCount - 1 ? 0 : next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, reverse, speed, totalCount, subView]);

  // Compute bounding box of primary trajectory for auto-framing
  const bounds = useMemo(() => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    const ix = Math.max(0, projection[0]);
    const iy = Math.max(0, projection[1]);
    const iz = projection[2];
    const scan = (states: Float64Array, dim: number, count: number) => {
      const stride = Math.max(1, Math.floor(count / 800));
      for (let i = 0; i < count; i += stride) {
        const x = states[i * dim + ix] ?? 0;
        const y = iy < dim ? states[i * dim + iy] : 0;
        const z = iz >= 0 && iz < dim ? states[i * dim + iz] : 0;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
    };
    if (kind === 'ode' && odeMain && odeMain.count > 0) {
      scan(odeMain.states, odeMain.dim, odeMain.count);
    } else if (kind === 'map' && mapResult && mapResult.count > 0) {
      scan(mapResult.states, mapResult.dim, mapResult.count);
    }
    if (!Number.isFinite(minX)) return { cx: 0, cy: 0, cz: 0, radius: 10 };
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const cz = is3D ? (minZ + maxZ) / 2 : 0;
    const radius = Math.max(1e-3, Math.max(maxX - minX, maxY - minY, is3D ? maxZ - minZ : 0) * 0.62);
    return { cx, cy, cz, radius };
  }, [kind, odeMain, mapResult, projection, is3D]);

  // Render active sub-view onto responsive canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const W = Math.max(320, Math.floor(rect.width));
    const H = Math.max(240, Math.floor(rect.height));
    if (canvas.width !== Math.floor(W * dpr) || canvas.height !== Math.floor(H * dpr)) {
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const bg = viewSettings.background || '#ffffff';
    const darkBg = isDarkHex(bg);
    const inkColor = darkBg ? '#f8fafc' : '#15294b';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const drawGrid = () => {
      if (!viewSettings.grid) return;
      ctx.strokeStyle = viewSettings.gridColor || '#dce5ef';
      ctx.globalAlpha = darkBg ? 0.35 : 0.75;
      ctx.lineWidth = 1;
      for (let x = 40; x < W; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let y = 40; y < H; y += 48) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };
    drawGrid();

    if (subView === 'phase') {
      const ix = Math.max(0, projection[0]);
      const iy = Math.max(0, projection[1]);
      const iz = projection[2];
      const baseScale = (Math.min(W, H) * 0.42) / bounds.radius;
      const sc = baseScale * cam.zoom;
      const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
      const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);

      const proj = (x: number, y: number, z: number): [number, number] => {
        const dx = x - bounds.cx;
        const dy = y - bounds.cy;
        const dz = z - bounds.cz;
        if (!is3D) {
          return [W / 2 + cam.panX + dx * sc, H / 2 + cam.panY - dy * sc];
        }
        const u = cy * dx - sy * dy;
        const t = sy * dx + cy * dy;
        const h = sp * t + cp * dz;
        return [W / 2 + cam.panX + u * sc, H / 2 + cam.panY - h * sc];
      };

      // Draw axes through center if enabled in Graph settings
      if (viewSettings.axes) {
        const axLen = bounds.radius * 0.9;
        const mono = viewSettings.axisColor || inkColor;
        const axCols = viewSettings.coloredAxes ? ['#b43342', '#067956', '#2259a9'] : [mono, mono, mono];
        const axList: Array<[number, number, number, string, string]> = [
          [axLen, 0, 0, axCols[0], viewSettings.xLabel || varNames[ix] || 'x'],
          [0, axLen, 0, axCols[1], viewSettings.yLabel || varNames[iy] || 'y'],
        ];
        if (is3D) axList.push([0, 0, axLen, axCols[2], viewSettings.zLabel || varNames[iz] || 'z']);
        for (const [ax, ay, az, col, lbl] of axList) {
          const p = proj(ax, ay, az);
          const pNeg = proj(-ax, -ay, -az);
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.4;
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.moveTo(pNeg[0], pNeg[1]);
          ctx.lineTo(p[0], p[1]);
          ctx.stroke();
          if (viewSettings.names) {
            ctx.fillStyle = col;
            ctx.font = `bold ${Math.max(11, Math.min(18, viewSettings.tickSize || 13))}px system-ui, sans-serif`;
            ctx.fillText(lbl, p[0] + 5, p[1] - 5);
          }
          if (viewSettings.numbers) {
            const pHalf = proj(ax * 0.5, ay * 0.5, az * 0.5);
            ctx.fillStyle = col;
            ctx.font = `${Math.max(10, Math.min(16, (viewSettings.tickSize || 12) - 1))}px system-ui, sans-serif`;
            ctx.fillText(Number((ax || ay || az) * 0.5).toPrecision(3), pHalf[0] + 4, pHalf[1] + 12);
          }
        }
        ctx.globalAlpha = 1;
      }

      // Vector field overlay
      if (vectorField && vectorField.count > 0) {
        const arrowScale = (bounds.radius * 0.14) / Math.max(1e-6, vectorField.maxMag);
        ctx.lineWidth = 1.1;
        for (let i = 0; i < vectorField.count; i++) {
          const ox = vectorField.origins[i * 3];
          const oy = vectorField.origins[i * 3 + 1];
          const oz = vectorField.origins[i * 3 + 2];
          const vx = vectorField.vectors[i * 3];
          const vy = vectorField.vectors[i * 3 + 1];
          const vz = vectorField.vectors[i * 3 + 2];
          const mag = Math.hypot(vx, vy, vz);
          if (mag < 1e-8) continue;
          const p0 = proj(ox, oy, is3D ? oz : 0);
          const p1 = proj(ox + vx * arrowScale, oy + vy * arrowScale, is3D ? oz + vz * arrowScale : 0);
          ctx.strokeStyle = hslColor(mag / vectorField.maxMag);
          ctx.globalAlpha = 0.52;
          ctx.beginPath();
          ctx.moveTo(p0[0], p0[1]);
          ctx.lineTo(p1[0], p1[1]);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      // Stable & unstable manifolds from saddle equilibria
      for (const mf of manifolds) {
        ctx.strokeStyle = mf.kind === 'stable' ? '#10b981' : '#f43f5e';
        ctx.lineWidth = 1.5;
        ctx.setLineDash(mf.kind === 'stable' ? [4, 3] : []);
        ctx.beginPath();
        for (let i = 0; i < mf.count; i++) {
          const p = proj(
            mf.states[i * mf.dim + ix],
            mf.states[i * mf.dim + iy],
            is3D ? mf.states[i * mf.dim + iz] : 0,
          );
          if (i === 0) ctx.moveTo(p[0], p[1]);
          else ctx.lineTo(p[0], p[1]);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (kind === 'ode' && odeMain && odeMain.count > 1) {
        const endIdx = !playing && playIndex === 0 ? odeMain.count - 1 : Math.min(odeMain.count - 1, playIndex);
        const startIdx = trailMode === 'fade' ? Math.max(0, endIdx - trailLen) : 0;

        // Extra ICs in muted cyan/violet
        odeExtras.forEach((ex, exIdx) => {
          const exEnd = Math.min(ex.count - 1, endIdx);
          ctx.strokeStyle = exIdx % 2 === 0 ? 'rgba(56, 189, 248, 0.55)' : 'rgba(192, 132, 252, 0.55)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          for (let i = 0; i <= exEnd; i++) {
            const p = proj(
              ex.states[i * ex.dim + ix],
              ex.states[i * ex.dim + iy],
              is3D ? ex.states[i * ex.dim + iz] : 0,
            );
            if (i === 0) ctx.moveTo(p[0], p[1]);
            else ctx.lineTo(p[0], p[1]);
          }
          ctx.stroke();
        });

        // Perturbed trajectory B
        if (odePerturbed && odePerturbed.count > 1) {
          const pEnd = Math.min(odePerturbed.count - 1, endIdx);
          ctx.strokeStyle = 'rgba(244, 63, 94, 0.78)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (let i = startIdx; i <= pEnd; i++) {
            const p = proj(
              odePerturbed.states[i * odePerturbed.dim + ix],
              odePerturbed.states[i * odePerturbed.dim + iy],
              is3D ? odePerturbed.states[i * odePerturbed.dim + iz] : 0,
            );
            if (i === startIdx) ctx.moveTo(p[0], p[1]);
            else ctx.lineTo(p[0], p[1]);
          }
          ctx.stroke();
        }

        // Primary trajectory with color gradient
        let maxSpeed = 1;
        if (colorMode === 'speed') {
          for (let i = 0; i < odeMain.count; i += 4) {
            if (odeMain.speeds[i] > maxSpeed) maxSpeed = odeMain.speeds[i];
          }
        }
        const segBatch = Math.max(1, Math.floor((endIdx - startIdx) / 900));
        ctx.lineWidth = 1.9;
        for (let i = startIdx; i < endIdx; i += segBatch) {
          const j = Math.min(endIdx, i + segBatch);
          const p0 = proj(
            odeMain.states[i * odeMain.dim + ix],
            odeMain.states[i * odeMain.dim + iy],
            is3D ? odeMain.states[i * odeMain.dim + iz] : 0,
          );
          const p1 = proj(
            odeMain.states[j * odeMain.dim + ix],
            odeMain.states[j * odeMain.dim + iy],
            is3D ? odeMain.states[j * odeMain.dim + iz] : 0,
          );
          const tNorm =
            colorMode === 'speed'
              ? odeMain.speeds[i] / maxSpeed
              : colorMode === 'var'
                ? (odeMain.states[i * odeMain.dim + (is3D ? iz : iy)] - bounds.cz + bounds.radius) / (2 * bounds.radius)
                : (i - startIdx) / Math.max(1, endIdx - startIdx);
          ctx.strokeStyle = hslColor(tNorm);
          ctx.globalAlpha = trailMode === 'fade' ? 0.25 + 0.75 * ((i - startIdx) / Math.max(1, endIdx - startIdx)) : 0.92;
          ctx.beginPath();
          ctx.moveTo(p0[0], p0[1]);
          ctx.lineTo(p1[0], p1[1]);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // Current head + directional arrow
        const cur = proj(
          odeMain.states[endIdx * odeMain.dim + ix],
          odeMain.states[endIdx * odeMain.dim + iy],
          is3D ? odeMain.states[endIdx * odeMain.dim + iz] : 0,
        );
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cur[0], cur[1], 4.5, 0, Math.PI * 2);
        ctx.fill();
        if (endIdx > 0) {
          const prev = proj(
            odeMain.states[(endIdx - 1) * odeMain.dim + ix],
            odeMain.states[(endIdx - 1) * odeMain.dim + iy],
            is3D ? odeMain.states[(endIdx - 1) * odeMain.dim + iz] : 0,
          );
          const ang = Math.atan2(cur[1] - prev[1], cur[0] - prev[0]);
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.moveTo(cur[0] + Math.cos(ang) * 9, cur[1] + Math.sin(ang) * 9);
          ctx.lineTo(cur[0] + Math.cos(ang + 2.5) * 6, cur[1] + Math.sin(ang + 2.5) * 6);
          ctx.lineTo(cur[0] + Math.cos(ang - 2.5) * 6, cur[1] + Math.sin(ang - 2.5) * 6);
          ctx.closePath();
          ctx.fill();
        }
      } else if (kind === 'map' && mapResult && mapResult.count > 0) {
        const endIdx = !playing && playIndex === 0 ? mapResult.count - 1 : Math.min(mapResult.count - 1, playIndex);
        for (let i = 0; i <= endIdx; i++) {
          const p = proj(
            mapResult.states[i * mapResult.dim + ix],
            mapResult.dim > 1 ? mapResult.states[i * mapResult.dim + iy] : 0,
            0,
          );
          ctx.fillStyle = hslColor(i / Math.max(1, endIdx));
          ctx.fillRect(p[0] - 1.5, p[1] - 1.5, 3, 3);
        }
      }

      // Poincare section plane & crossings overlay
      if (poincare && poincare.crossingCount > 0 && odeMain) {
        if (is3D) {
          const r = bounds.radius * 0.85;
          const sv = poincareSection.varIdx;
          const val = poincareSection.value;
          const corners: Array<[number, number, number]> =
            sv === ix
              ? [[val, bounds.cy - r, bounds.cz - r], [val, bounds.cy + r, bounds.cz - r], [val, bounds.cy + r, bounds.cz + r], [val, bounds.cy - r, bounds.cz + r]]
              : sv === iy
                ? [[bounds.cx - r, val, bounds.cz - r], [bounds.cx + r, val, bounds.cz - r], [bounds.cx + r, val, bounds.cz + r], [bounds.cx - r, val, bounds.cz + r]]
                : [[bounds.cx - r, bounds.cy - r, val], [bounds.cx + r, bounds.cy - r, val], [bounds.cx + r, bounds.cy + r, val], [bounds.cx - r, bounds.cy + r, val]];
          const pCorners = corners.map((c) => proj(c[0], c[1], c[2]));
          ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          pCorners.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = '#fbbf24';
        for (let i = 0; i < poincare.crossingCount; i++) {
          const p = proj(
            poincare.crossings[i * odeMain.dim + ix],
            poincare.crossings[i * odeMain.dim + iy],
            is3D ? poincare.crossings[i * odeMain.dim + iz] : 0,
          );
          ctx.beginPath();
          ctx.arc(p[0], p[1], 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Equilibrium points overlay
      for (const eq of equilibria) {
        const p = proj(eq.point[ix] ?? 0, eq.point[iy] ?? 0, is3D ? eq.point[iz] ?? 0 : 0);
        ctx.fillStyle = eq.classification.startsWith('Stable') ? '#22c55e' : '#f43f5e';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p[0], p[1], 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (subView === 'timeseries' && kind === 'map' && mapResult && mapResult.count > 1) {
      const pad = 42;
      const plotW = W - pad * 2;
      const plotH = H - pad * 2;
      const colors = ['#60a5fa', '#34d399'];
      const varsToShow = Math.min(2, mapResult.dim);
      let yMin = Infinity, yMax = -Infinity;
      for (let i = 0; i < mapResult.count; i++) {
        for (let d = 0; d < varsToShow; d++) {
          const v = mapResult.states[i * mapResult.dim + d];
          if (v < yMin) yMin = v;
          if (v > yMax) yMax = v;
        }
      }
      if (!Number.isFinite(yMin) || yMin === yMax) { yMin = -1; yMax = 1; }
      for (let d = 0; d < varsToShow; d++) {
        ctx.strokeStyle = colors[d];
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i < mapResult.count; i++) {
          const x = pad + (i / (mapResult.count - 1)) * plotW;
          const y = pad + plotH - ((mapResult.states[i * mapResult.dim + d] - yMin) / (yMax - yMin)) * plotH;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = colors[d];
        ctx.font = '600 12px system-ui, sans-serif';
        ctx.fillText(`${varNames[d]}ₙ`, pad + d * 48, 24);
      }
    } else if (subView === 'timeseries' && odeMain && odeMain.count > 1) {
      const pad = 42;
      const plotW = W - pad * 2;
      const plotH = divergence ? (H - pad * 3) * 0.56 : H - pad * 2;
      const colors = ['#60a5fa', '#34d399', '#f472b6', '#fbbf24'];
      const varsToShow = Math.min(4, odeMain.dim);
      let yMin = Infinity, yMax = -Infinity;
      for (let i = 0; i < odeMain.count; i += 4) {
        for (let d = 0; d < varsToShow; d++) {
          const v = odeMain.states[i * odeMain.dim + d];
          if (v < yMin) yMin = v;
          if (v > yMax) yMax = v;
        }
      }
      if (!Number.isFinite(yMin) || yMin === yMax) { yMin = -1; yMax = 1; }
      const tMin = odeMain.times[0];
      const tMax = odeMain.times[odeMain.count - 1];
      for (let d = 0; d < varsToShow; d++) {
        ctx.strokeStyle = colors[d];
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        const stride = Math.max(1, Math.floor(odeMain.count / 1200));
        for (let i = 0; i < odeMain.count; i += stride) {
          const x = pad + ((odeMain.times[i] - tMin) / Math.max(1e-6, tMax - tMin)) * plotW;
          const y = pad + plotH - ((odeMain.states[i * odeMain.dim + d] - yMin) / (yMax - yMin)) * plotH;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = colors[d];
        ctx.font = '600 12px system-ui, sans-serif';
        ctx.fillText(varNames[d], pad + d * 48, 24);
      }

      if (divergence && divergence.length > 1) {
        const top2 = pad * 2 + plotH;
        const h2 = H - top2 - pad * 0.7;
        let dMax = 1e-6;
        for (let i = 0; i < divergence.length; i++) if (divergence[i] > dMax) dMax = divergence[i];
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        const stride = Math.max(1, Math.floor(divergence.length / 800));
        for (let i = 0; i < divergence.length; i += stride) {
          const x = pad + (i / (divergence.length - 1)) * plotW;
          const y = top2 + h2 - (divergence[i] / dMax) * h2;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = '#fda4af';
        ctx.font = '600 12px system-ui, sans-serif';
        ctx.fillText(`Sensitivity ||Δ(t)|| (max ${dMax.toExponential(2)})`, pad, top2 - 8);
      }
    } else if (subView === 'cobweb' && mapResult) {
      const pad = 42;
      const size = Math.min(W, H) - pad * 2;
      const ox = (W - size) / 2;
      const oy = (H - size) / 2;
      if (mapResult.dim === 1 && mapResult.curveX.length > 1) {
        const xMin = mapResult.curveX[0];
        const xMax = mapResult.curveX[mapResult.curveX.length - 1];
        const mapX = (x: number) => ox + ((x - xMin) / Math.max(1e-6, xMax - xMin)) * size;
        const mapY = (y: number) => oy + size - ((y - xMin) / Math.max(1e-6, xMax - xMin)) * size;
        // Diagonal y = x
        ctx.strokeStyle = 'rgba(148, 175, 214, 0.45)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(mapX(xMin), mapY(xMin));
        ctx.lineTo(mapX(xMax), mapY(xMax));
        ctx.stroke();
        ctx.setLineDash([]);
        // Map curve y = f(x)
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < mapResult.curveX.length; i++) {
          const px = mapX(mapResult.curveX[i]);
          const py = mapY(mapResult.curveY[i]);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        // Cobweb path
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (let i = 0; i + 1 < mapResult.cobweb.length; i += 2) {
          const px = mapX(mapResult.cobweb[i]);
          const py = mapY(mapResult.cobweb[i + 1]);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      } else {
        // 2D map scatter
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let i = 0; i < mapResult.count; i++) {
          const x = mapResult.states[i * mapResult.dim];
          const y = mapResult.states[i * mapResult.dim + 1] ?? 0;
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
        for (let i = 0; i < mapResult.count; i++) {
          const x = ox + ((mapResult.states[i * mapResult.dim] - minX) / Math.max(1e-6, maxX - minX)) * size;
          const y = oy + size - (((mapResult.states[i * mapResult.dim + 1] ?? 0) - minY) / Math.max(1e-6, maxY - minY)) * size;
          ctx.fillStyle = hslColor(i / Math.max(1, mapResult.count));
          ctx.fillRect(x - 1.3, y - 1.3, 2.6, 2.6);
        }
      }
    } else if (subView === 'bifurcation' && bifurcation && bifurcation.count > 0) {
      const pad = 42;
      const plotW = W - pad * 2;
      const plotH = H - pad * 2;
      let pMin = Infinity, pMax = -Infinity, vMin = Infinity, vMax = -Infinity;
      for (let i = 0; i < bifurcation.count; i++) {
        const p = bifurcation.points[i * 2];
        const v = bifurcation.points[i * 2 + 1];
        if (p < pMin) pMin = p; if (p > pMax) pMax = p;
        if (v < vMin) vMin = v; if (v > vMax) vMax = v;
      }
      ctx.fillStyle = '#38bdf8';
      for (let i = 0; i < bifurcation.count; i++) {
        const x = pad + ((bifurcation.points[i * 2] - pMin) / Math.max(1e-6, pMax - pMin)) * plotW;
        const y = pad + plotH - ((bifurcation.points[i * 2 + 1] - vMin) / Math.max(1e-6, vMax - vMin)) * plotH;
        ctx.fillRect(x, y, 1.4, 1.4);
      }
      ctx.fillStyle = inkColor;
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText(`${bifurcation.varName} vs ${bifurcation.paramName} [${pMin.toFixed(2)}, ${pMax.toFixed(2)}]`, pad, 24);
    } else if (subView === 'basin' && basin) {
      const pad = 42;
      const box = Math.min(W, H) - pad * 2;
      const ox = (W - box) / 2;
      const oy = (H - box) / 2;
      const cell = box / basin.size;
      const palette = ['#2563eb', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#84cc16', '#f97316'];
      for (let r = 0; r < basin.size; r++) {
        for (let c = 0; c < basin.size; c++) {
          const id = basin.grid[r * basin.size + c];
          ctx.fillStyle = id < 0 ? '#1e293b' : palette[id % palette.length];
          ctx.fillRect(ox + c * cell, oy + r * cell, Math.ceil(cell), Math.ceil(cell));
        }
      }
      ctx.fillStyle = inkColor;
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText(`Basin of Attraction (${basin.attractorCount} attractors detected)`, ox, oy - 10);
    } else if (subView === 'recurrence' && recurrence) {
      const pad = 42;
      const box = Math.min(W, H) - pad * 2;
      const ox = (W - box) / 2;
      const oy = (H - box) / 2;
      const cell = box / recurrence.size;
      ctx.fillStyle = inkColor;
      for (let r = 0; r < recurrence.size; r++) {
        for (let c = 0; c < recurrence.size; c++) {
          if (recurrence.matrix[r * recurrence.size + c]) {
            ctx.fillRect(ox + c * cell, oy + (recurrence.size - 1 - r) * cell, Math.ceil(cell), Math.ceil(cell));
          }
        }
      }
      ctx.strokeStyle = viewSettings.gridColor || '#94a3b8';
      ctx.strokeRect(ox, oy, box, box);
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText(`Recurrence Plot (RR = ${(recurrence.recurrenceRate * 100).toFixed(1)}%)`, ox, oy - 10);
    } else if (subView === 'diagnostics') {
      const pad = 40;
      if (odeMain && odeMain.count > 2) {
        let n0 = 0, nMin = Infinity, nMax = -Infinity;
        for (let i = 0; i < odeMain.count; i++) {
          let s = 0;
          for (let d = 0; d < odeMain.dim; d++) s += odeMain.states[i * odeMain.dim + d] ** 2;
          const nrm = Math.sqrt(s);
          if (i === 0) n0 = nrm;
          if (nrm < nMin) nMin = nrm;
          if (nrm > nMax) nMax = nrm;
        }
        const drift = n0 > 1e-6 ? ((nMax - nMin) / n0) * 100 : nMax - nMin;
        ctx.fillStyle = inkColor;
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.fillText(`State Norm Range: [${nMin.toFixed(2)}, ${nMax.toFixed(2)}] | Relative Spread: ${drift.toFixed(1)}%`, pad, H - 14);
      }
      if (lyapunov && lyapunov.times.length > 1) {
        const plotW = W - pad * 2;
        const plotH = H * 0.36;
        let lMin = Math.min(0, ...lyapunov.lambdas);
        let lMax = Math.max(0.2, ...lyapunov.lambdas);
        if (lMin === lMax) { lMin -= 1; lMax += 1; }
        const t0 = lyapunov.times[0];
        const t1 = lyapunov.times[lyapunov.times.length - 1];
        const zeroY = pad + plotH - ((0 - lMin) / (lMax - lMin)) * plotH;
        ctx.strokeStyle = darkBg ? 'rgba(255,255,255,0.25)' : 'rgba(21,41,75,0.25)';
        ctx.beginPath();
        ctx.moveTo(pad, zeroY);
        ctx.lineTo(pad + plotW, zeroY);
        ctx.stroke();

        ctx.strokeStyle = lyapunov.largest > 0.01 ? '#fb7185' : '#10b981';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < lyapunov.times.length; i++) {
          const x = pad + ((lyapunov.times[i] - t0) / Math.max(1e-6, t1 - t0)) * plotW;
          const y = pad + plotH - ((lyapunov.lambdas[i] - lMin) / (lMax - lMin)) * plotH;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = inkColor;
        ctx.font = '600 12px system-ui, sans-serif';
        const specStr = lyapunov.spectrum
          ? ` | Spectrum: [${lyapunov.spectrum.map((v) => v.toFixed(3)).join(', ')}] | D_KY ≈ ${(lyapunov.kaplanYorkeDim ?? 0).toFixed(2)}`
          : '';
        ctx.fillText(`λ₁ ≈ ${lyapunov.largest.toFixed(4)}${specStr}`, pad, 22);
      }
      if (dimensions && dimensions.mags.length > 2) {
        const top = H * 0.52;
        const plotW = W - pad * 2;
        const plotH = H * 0.36;
        let mMax = 1e-6;
        for (let i = 1; i < dimensions.mags.length; i++) if (dimensions.mags[i] > mMax) mMax = dimensions.mags[i];
        ctx.fillStyle = '#38bdf8';
        const barW = Math.max(2, plotW / dimensions.mags.length);
        for (let i = 1; i < dimensions.mags.length; i++) {
          const x = pad + (i / dimensions.mags.length) * plotW;
          const h = (dimensions.mags[i] / mMax) * plotH;
          ctx.fillRect(x, top + plotH - h, barW * 0.85, h);
        }
        ctx.fillStyle = inkColor;
        ctx.font = '600 12px system-ui, sans-serif';
        ctx.fillText(
          `Power Spectrum (FFT) | Box Dim D₀ ≈ ${dimensions.boxDim.toFixed(2)} | Corr Dim D₂ ≈ ${dimensions.corrDim.toFixed(2)}`,
          pad,
          top - 8,
        );
      }
      if (poincare && poincare.returnMap.length >= 2) {
        const returnCount = Math.floor(poincare.returnMap.length / 2);
        const top = H * 0.54;
        const box = Math.min(W - pad * 2, H - top - pad);
        const ox = dimensions ? W - box - pad : pad;
        let uMin = Infinity, uMax = -Infinity;
        for (let i = 0; i < poincare.returnMap.length; i++) {
          if (poincare.returnMap[i] < uMin) uMin = poincare.returnMap[i];
          if (poincare.returnMap[i] > uMax) uMax = poincare.returnMap[i];
        }
        ctx.fillStyle = '#fbbf24';
        for (let i = 0; i < returnCount; i++) {
          const x = ox + ((poincare.returnMap[i * 2] - uMin) / Math.max(1e-6, uMax - uMin)) * box;
          const y = top + box - ((poincare.returnMap[i * 2 + 1] - uMin) / Math.max(1e-6, uMax - uMin)) * box;
          ctx.beginPath();
          ctx.arc(x, y, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = inkColor;
        ctx.font = '600 12px system-ui, sans-serif';
        ctx.fillText(`Poincaré Return Map (${poincare.crossingCount})`, ox, top - 8);
      }
    }
  }, [
    subView,
    kind,
    varNames,
    projection,
    odeMain,
    odeExtras,
    odePerturbed,
    divergence,
    mapResult,
    bifurcation,
    lyapunov,
    poincare,
    equilibria,
    vectorField,
    manifolds,
    basin,
    dimensions,
    recurrence,
    poincareSection,
    playing,
    playIndex,
    trailMode,
    trailLen,
    colorMode,
    bounds,
    cam,
    is3D,
    viewSettings,
  ]);

  const currentIdx = !playing && playIndex === 0
    ? Math.max(0, totalCount - 1)
    : Math.min(Math.max(0, playIndex), Math.max(0, totalCount - 1));
  const curTime = kind === 'ode' && odeMain && odeMain.count ? odeMain.times[currentIdx] : currentIdx;
  const curVec =
    kind === 'ode' && odeMain && odeMain.count
      ? Array.from(odeMain.states.subarray(currentIdx * odeMain.dim, (currentIdx + 1) * odeMain.dim))
      : kind === 'map' && mapResult && mapResult.count
        ? Array.from(mapResult.states.subarray(currentIdx * mapResult.dim, (currentIdx + 1) * mapResult.dim))
        : [];

  return (
    <div className="dyn-viewport">
      {error && <p className="worksheet-error dyn-error">{error}</p>}

      <div className="dyn-canvas-wrap">
        <canvas
          ref={canvasRef}
          className="dyn-canvas"
          onPointerDown={(e) => {
            dragRef.current = {
              x: e.clientX,
              y: e.clientY,
              yaw: cam.yaw,
              pitch: cam.pitch,
              panX: cam.panX,
              panY: cam.panY,
              pan: !is3D || e.shiftKey,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = dragRef.current;
            if (!d) return;
            const dx = e.clientX - d.x;
            const dy = e.clientY - d.y;
            if (d.pan) {
              setCam((c) => ({ ...c, panX: d.panX + dx, panY: d.panY + dy }));
            } else {
              setCam((c) => ({
                ...c,
                yaw: d.yaw + dx * 0.008,
                pitch: Math.max(-1.45, Math.min(1.45, d.pitch + dy * 0.008)),
              }));
            }
          }}
          onPointerUp={() => { dragRef.current = null; }}
          onWheel={(e) => {
            e.preventDefault();
            setCam((c) => ({ ...c, zoom: Math.max(0.2, Math.min(8, c.zoom * (e.deltaY < 0 ? 1.12 : 0.89))) }));
          }}
        />
        {(curVec.length > 0 || computing) && (
          <div className="dyn-hud">
            {computing && <span className="dyn-hud-badge">Simulating…</span>}
            {curVec.length > 0 && (
              <>
                <span>{kind === 'ode' ? `t = ${curTime.toFixed(2)}` : `n = ${currentIdx}`}</span>
                {curVec.slice(0, 4).map((val, i) => (
                  <span key={i}>
                    {varNames[i]} = {val.toFixed(3)}
                  </span>
                ))}
              </>
            )}
            {mapResult?.period && kind === 'map' && (
              <span className="dyn-hud-badge">Period {mapResult.period}</span>
            )}
          </div>
        )}
        <button
          type="button"
          className="dyn-cam-reset"
          title="Reset camera"
          onClick={() => setCam({ yaw: 0.65, pitch: 0.52, zoom: 1, panX: 0, panY: 0 })}
        >
          <RotateCcw size={14} aria-hidden="true" />
        </button>
      </div>

      {subView === 'phase' && (
        <div className={`dyn-playback-dock${playbackOpen ? ' is-open' : ''}`}>
          <button
            type="button"
            className="dyn-playback-toggle"
            aria-expanded={playbackOpen}
            title={playbackOpen ? 'Collapse playback controls' : 'Playback controls'}
            aria-label={playbackOpen ? 'Collapse playback controls' : 'Open playback controls'}
            onClick={() => setPlaybackOpen((o) => !o)}
          >
            <CirclePlay size={17} aria-hidden="true" />
          </button>
          <div className="dyn-playback-drawer" aria-hidden={!playbackOpen}>
            <button type="button" onClick={() => setPlaying((p) => !p)} title={playing ? 'Pause' : 'Play'}>
              {playing ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <button type="button" onClick={() => { setPlayIndex(0); setPlaying(true); }} title="Restart">
              <RotateCcw size={14} />
            </button>
            <button type="button" onClick={() => setReverse((r) => !r)} aria-pressed={reverse} title="Reverse direction">
              {reverse ? 'Rev' : 'Fwd'}
            </button>
            <button
              type="button"
              title="Cycle playback speed"
              onClick={() => {
                const speeds = [0.25, 0.5, 1, 2, 5];
                setSpeed(speeds[(speeds.indexOf(speed) + 1) % speeds.length]);
              }}
            >
              {speed}x
            </button>
            <button
              type="button"
              aria-pressed={trailMode === 'fade'}
              title="Toggle persistent or fading trail"
              onClick={() => setTrailMode((m) => (m === 'persistent' ? 'fade' : 'persistent'))}
            >
              {trailMode === 'fade' ? 'Fade' : 'Full'}
            </button>
            {trailMode === 'fade' && (
              <input
                type="range"
                min="50"
                max="2500"
                value={trailLen}
                aria-label="Trail length"
                onChange={(e) => setTrailLen(+e.target.value)}
              />
            )}
            <button
              type="button"
              title="Cycle color gradient mode"
              onClick={() => {
                const modes: ColorMode[] = ['time', 'speed', 'var'];
                setColorMode(modes[(modes.indexOf(colorMode) + 1) % modes.length]);
              }}
            >
              {colorMode === 'time' ? 'Time' : colorMode === 'speed' ? 'Vel' : 'State'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
