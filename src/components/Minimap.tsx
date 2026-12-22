import React, { useEffect, useRef } from 'react';
import type { RadarEntity } from '../game/types';

interface MinimapProps {
  roads: Array<{ x1: number; z1: number; x2: number; z2: number; width: number }>;
  culDeSac: { x: number; z: number; radius: number };
  playerX: number;
  playerZ: number;
  playerYaw: number;
  missionX: number;
  missionZ: number;
  missionDistance: number;
  entities: RadarEntity[];
  size?: number;
}

export const Minimap: React.FC<MinimapProps> = ({
  roads,
  culDeSac,
  playerX,
  playerZ,
  playerYaw,
  missionX,
  missionZ,
  missionDistance,
  entities,
  size = 148,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const half = size / 2;
    const scale = 0.46 * (size / 148); // pixels per world meter

    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 3, 0, Math.PI * 2);
    ctx.clip();

    // Base land color
    ctx.fillStyle = '#2e3830';
    ctx.fillRect(0, 0, size, size);

    // Transform world relative to player (north up)
    const toRadar = (wx: number, wz: number): [number, number] => [
      half + (wx - playerX) * scale,
      half + (wz - playerZ) * scale,
    ];

    // Beach & Ocean bands
    const [, beachY] = toRadar(0, 98);
    const [, oceanY] = toRadar(0, 134);
    ctx.fillStyle = '#c8b07d';
    ctx.fillRect(0, beachY, size, size);
    ctx.fillStyle = '#1f5e7d';
    ctx.fillRect(0, oceanY, size, size);

    // Pier
    const [pierX, pierY] = toRadar(-23, 98);
    ctx.fillStyle = '#8b6844';
    ctx.fillRect(pierX, pierY, 16 * scale, 74 * scale);

    // City roads
    ctx.strokeStyle = '#5a6069';
    ctx.lineCap = 'butt';
    roads.forEach((r) => {
      const [x1, y1] = toRadar(r.x1, r.z1);
      const [x2, y2] = toRadar(r.x2, r.z2);
      ctx.lineWidth = Math.max(2, r.width * scale);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    });

    // Cul-de-sac circle
    const [cx, cy] = toRadar(culDeSac.x, culDeSac.z);
    ctx.fillStyle = '#5a6069';
    ctx.beginPath();
    ctx.arc(cx, cy, culDeSac.radius * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b6b3a';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.8 * scale, 0, Math.PI * 2);
    ctx.fill();

    // Entities (cars, tokens, spray)
    for (const ent of entities) {
      if (ent.kind === 'mission') continue;
      const [ex, ey] = toRadar(ent.x, ent.z);
      if (ex < -10 || ex > size + 10 || ey < -10 || ey > size + 10) continue;
      if (ent.kind === 'bike') {
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#22d3ee';
        ctx.strokeStyle = '#083344';
        ctx.lineWidth = 1.5;
        ctx.fillRect(-3.8, -3.8, 7.6, 7.6);
        ctx.strokeRect(-3.8, -3.8, 7.6, 7.6);
        ctx.restore();
      } else if (ent.kind === 'car') {
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(ex - 2.5, ey - 2.5, 5, 5);
      } else if (ent.kind === 'traffic') {
        ctx.fillStyle = 'rgba(226,232,240,0.45)';
        ctx.fillRect(ex - 2, ey - 2, 4, 4);
      } else if (ent.kind === 'token') {
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.kind === 'spray') {
        ctx.fillStyle = '#22c55e';
        ctx.strokeStyle = '#052e16';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ex, ey, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Active Mission marker (clamped to edge if far away)
    let [mx, my] = toRadar(missionX, missionZ);
    const mdx = mx - half;
    const mdy = my - half;
    const mLen = Math.hypot(mdx, mdy);
    const maxR = half - 11;
    if (mLen > maxR) {
      mx = half + (mdx / mLen) * maxR;
      my = half + (mdy / mLen) * maxR;
    }
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx, my, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Player directional arrow
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(Math.PI - playerYaw);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Crisp outer rim
    ctx.strokeStyle = 'rgba(245, 240, 225, 0.42)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(half, half, half - 2.5, 0, Math.PI * 2);
    ctx.stroke();
  }, [roads, culDeSac, playerX, playerZ, playerYaw, missionX, missionZ, entities, size]);

  return (
    <div className="pointer-events-none flex flex-col items-start gap-1">
      <div className="relative rounded-full shadow-lg" style={{ width: size, height: size }}>
        <canvas
          ref={canvasRef}
          width={size}
          height={size}
          className="block rounded-full"
          style={{ width: size, height: size }}
        />
        <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 rounded bg-[#18161a] px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-stone-200 border border-white/15">
          N
        </div>
      </div>
      {size >= 120 && (
        <div className="flex items-center gap-2 rounded bg-[#141416]/85 px-2.5 py-1 text-[11px] text-stone-200 border border-white/10">
          <span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
          <span className="font-mono tabular-nums text-amber-300">{missionDistance}m</span>
          <span aria-hidden="true" className="text-stone-500">·</span>
          <span className="truncate max-w-[116px] text-stone-300">Goal</span>
        </div>
      )}
    </div>
  );
};
