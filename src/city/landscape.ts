import { HOUSE_PLOTS } from '../lib/events';
import { hash, plotCenter, TILE_H, type Point } from '../lib/world';

// Leave room at the centre for the address, at the front left for the sprout stake and at
// the right corner for the street pine. A new house clears only its own grove.
const pockets = [
  [-55, -8],
  [-26, -23],
  [10, -28],
  [47, -13],
  [45, 11],
];
export const GROVES = HOUSE_PLOTS.flatMap((plot) => {
  const seed = hash('grove:' + plot.id);
  const count = [0, 0, 1, 1, 2, 2, 3, 4][seed % 8];
  const centre = plotCenter(plot);
  return Array.from({ length: count }, (_, i) => {
    const variant = hash('sapling:' + plot.id + ':' + i);
    const [dx, dy] = pockets[((seed >>> 8) + i) % pockets.length];
    const point = {
      x: centre.x + dx + (variant % 13) - 6,
      y: centre.y + dy + ((variant >>> 8) % 7) - 3,
    };
    return {
      plot: plot.id,
      point,
      depth: point.y / (TILE_H / 2) - 1,
      scale: 0.66 + ((variant >>> 12) % 7) * 0.1,
      seed: variant,
    };
  });
});

type Ctx = CanvasRenderingContext2D;
type Sun = { x: number; opacity: number };

/** The sun crosses the screen from left to right. At its highest only a short shadow remains. */
export function sunlight(sun: Sun) {
  const x = (0.5 - sun.x) * 2;
  return { x, y: 0.16 + 0.12 * Math.abs(x), opacity: sun.opacity * 0.26 };
}

export type Light = ReturnType<typeof sunlight>;

// The taller pines taper to a point. A broadleaf leaves a pool of shade under its crown.
export function treeShadow(ctx: Ctx, foot: Point, light: Light, scale: number, seed: number) {
  if (!light.opacity) return;
  const x = foot.x,
    y = foot.y + 2 * scale;
  const dx = light.x * 42 * scale,
    dy = light.y * 42 * scale;
  ctx.beginPath();
  if (seed % 2) {
    const r = 14 * scale;
    ctx.moveTo(x - r, y);
    ctx.lineTo(x, y - r / 2);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x + dx, y + dy);
    ctx.closePath();
  } else {
    ctx.ellipse(x + dx * 0.58, y + dy * 0.58, scale * 17, scale * 8, 0, 0, Math.PI * 2);
  }
  fillShade(ctx, light);
}

/** Sweep a diamond footprint along the sun vector, keeping just the six outside corners. */
export function houseShadow(ctx: Ctx, foot: Point, light: Light, width: number, height: number) {
  if (!light.opacity) return;
  const dx = Math.abs(light.x) * height;
  const dy = light.y * height;
  const w = light.x < 0 ? -width : width;
  const h = width / 2;
  const x = foot.x,
    y = foot.y + 3;
  const end = x + light.x * height;
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.lineTo(x, y - h);
  if (dx > 2 * dy) ctx.lineTo(end, y + dy - h);
  else ctx.lineTo(x + w, y);
  ctx.lineTo(end + w, y + dy);
  ctx.lineTo(end, y + dy + h);
  if (dx > 2 * dy) ctx.lineTo(x, y + h);
  else ctx.lineTo(end - w, y + dy);
  ctx.closePath();
  fillShade(ctx, light);
}

function fillShade(ctx: Ctx, light: Light) {
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * light.opacity;
  ctx.fillStyle = '#29483D';
  ctx.fill();
  ctx.globalAlpha = alpha;
}
