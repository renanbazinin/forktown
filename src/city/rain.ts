import { groundFraction, type rainAt } from '../lib/seasons';
import { hash, isRoad, project, WORLD_HEIGHT, WORLD_WIDTH, type Point } from '../lib/world';
import { drawStreets } from './streets';
import { drawGlow, LIGHT } from './glow';

type Ctx = CanvasRenderingContext2D;
type Weather = ReturnType<typeof rainAt>;
type Visible = (point: Point, rx: number, above: number, below: number) => boolean;
const mod = (n: number, span: number) => ((n % span) + span) % span;

// Shallow hollows between crossings. Keeping them on the road centreline also keeps them
// clear of the plot labels and the little stones at each intersection.
const hollows: { point: Point; seed: number }[] = [];
for (let x = 0; x < WORLD_WIDTH; x++) {
  for (let y = 0; y < WORLD_HEIGHT; y++) {
    if (!isRoad(x, y)) continue;
    const alongX = isRoad(x + 1, y) || isRoad(x - 1, y);
    const alongY = isRoad(x, y + 1) || isRoad(x, y - 1);
    if (alongX === alongY) continue;
    const seed = hash(`puddle:${x},${y}`);
    if (groundFraction(seed, 0) > 0.19) continue;
    const shift = groundFraction(seed, 1) * 0.6 - 0.3;
    hollows.push({
      point: project(x + 0.5 + (alongX ? shift : 0), y + 0.5 + (alongY ? shift : 0)),
      seed,
    });
  }
}

// A short, broken ring flashes where a drop lands, then widens and fades.
function ripple(ctx: Ctx, x: number, y: number, phase: number, rain: number) {
  if (phase >= 0.45 || !rain) return;
  const r = Math.round(phase * 15);
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha *= rain * (1 - phase * 2);
  ctx.fillStyle = '#E7FAFF';
  if (r < 2) {
    ctx.fillRect(x - 2, y - r - 2, 1, 2);
    ctx.fillRect(x + 2, y - r - 1, 1, 2);
  }
  ctx.fillRect(x - r, y, 2, 1);
  ctx.fillRect(x + r, y, 2, 1);
  if (r > 1) ctx.fillRect(x - r + 2, y + Math.ceil(r / 3), 2 * r - 2, 1);
  ctx.globalAlpha = alpha;
}

/** Over the cached ground, below walkers. Puddles gather slowly and outlast the rain. */
export function drawWetStreets(
  ctx: Ctx,
  weather: Weather,
  minutes: number,
  night: boolean,
  visible: Visible,
) {
  const { wet, rain } = weather;
  if (!wet) return;
  ctx.save();
  ctx.globalAlpha *= wet * 0.34;
  drawStreets(ctx, night ? '#3D596C' : '#798F9D', night ? '#324F60' : '#68858E');
  ctx.restore();
  ctx.save();
  const alpha = ctx.globalAlpha;
  for (const { point, seed } of hollows) {
    if (!visible(point, 17, 6, 5)) continue;
    const level = Math.min(1, wet * 1.7 - groundFraction(seed, 3) * 0.7);
    if (level <= 0) continue;
    const { x, y } = point;
    const w = Math.round((8 + ((seed >>> 6) % 7)) * level);
    ctx.globalAlpha = alpha * level;
    ctx.fillStyle = night ? '#455D67' : '#8DA5B0';
    ctx.fillRect(x - w, y - 1, w * 2, 3);
    ctx.fillRect(x - w * 0.65, y - 3, w * 1.2, 7);
    ctx.fillStyle = night ? '#708D9B' : '#B5CDD0';
    ctx.fillRect(x - w + 1, y - 1, w * 1.5, 2);
    ctx.fillRect(x - w * 0.55, y + 1, w * 1.16, 2);
    ctx.fillStyle = night ? '#9FB4BB' : '#E2EDE6';
    ctx.fillRect(x - w * 0.5, y - 2, w * 0.62, 1);
    ctx.fillRect(x + w * 0.35, y + 2, w * 0.46, 1);
    ripple(ctx, x, y, mod(minutes * (0.58 + (seed % 7) * 0.11) + groundFraction(seed, 2), 1), rain);
  }
  ctx.restore();
}

/** Thin, broken reflections of lit lanterns and lamps on wet stone. */
export function reflectLight(ctx: Ctx, x: number, y: number, wet: number, minutes: number) {
  if (!wet) return;
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha *= wet;
  drawGlow(ctx, x, y, 19, 0.38);
  ctx.fillStyle = LIGHT.lit;
  for (let i = 0; i < 6; i++) {
    const w = 5 + 3 * Math.sin(x + y + i * 5);
    const wobble = Math.round(2 * Math.sin(minutes * 4 + x + i * 2));
    ctx.globalAlpha = alpha * wet * (0.8 - i * 0.1);
    ctx.fillRect(x - w / 2 + wobble, y - 6 + i * 3, w, i === 1 ? 2 : 1);
  }
  ctx.globalAlpha = alpha;
}

/** Broken bands of wall and roof colour on the street facing a house. */
export function reflectHome(
  ctx: Ctx,
  pt: Point,
  wall: string,
  roof: string,
  wet: number,
  night: boolean,
  minutes: number,
) {
  const alpha = ctx.globalAlpha;
  const seed = hash(`sheen:${pt.x}:${pt.y}`);
  const side = seed % 2 ? 1 : -1;
  for (let i = 0; i < 6; i++) {
    const width = 5 + groundFraction(seed, i) * 16;
    ctx.globalAlpha = alpha * wet * (night ? 0.15 : 0.28) * (1 - 0.09 * i);
    ctx.fillStyle = i < 3 ? wall : roof;
    const x = pt.x + side * (25 - i * 2) + Math.round(Math.sin(minutes * 3 + i + pt.y) * 3);
    ctx.fillRect(x - width / 2, pt.y + 58 + i * 3, width, 2);
  }
  ctx.globalAlpha = alpha;
}

export function reflectWalker(ctx: Ctx, pt: Point, outfit: string, wet: number, phase: number) {
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha *= wet * 0.38;
  ctx.fillStyle = '#324555';
  const stride = Math.round(2 * Math.sin(phase * 2 * Math.PI));
  ctx.fillRect(pt.x - 3 - stride, pt.y + 2, 3, 3);
  ctx.fillRect(pt.x + stride, pt.y + 2, 3, 3);
  ctx.fillStyle = outfit;
  ctx.fillRect(pt.x - 4, pt.y + 6, 9, 2);
  ctx.fillRect(pt.x - 3 + stride, pt.y + 9, 7, 2);
  ctx.globalAlpha = alpha;
}

// One or two drips from the outer eaves, after the house sprite so the sprite cache stays warm.
export function roofDrips(
  ctx: Ctx,
  foot: Point,
  scale: number,
  height: number,
  seed: number,
  minutes: number,
  rain: number,
) {
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha *= rain * 0.85;
  ctx.fillStyle = '#D3EFF3';
  for (const side of [-1, 1]) {
    const phase = mod(
      minutes * (0.8 + groundFraction(seed, side + 2)) + groundFraction(seed, side + 4),
      1,
    );
    if (phase > 0.65) continue;
    const x = foot.x + side * 32 * scale;
    const fall = (phase * phase) / (0.65 * 0.65);
    const y = foot.y + ((fall - 1) * (height - 4) + 3) * scale;
    ctx.fillRect(x, y - 2, 1.5 * scale, (2 + 3 * fall) * scale);
  }
  ctx.globalAlpha = alpha;
}

// Two layers of streaks. The screen-space density is capped on large monitors.
const drops = Array.from({ length: 680 }, (_, i) => {
  const seed = hash('shower:' + i);
  return {
    x: groundFraction(seed, 0),
    y: groundFraction(seed, 1),
    speed: 0.78 + groundFraction(seed, 2) * 0.44,
  };
});

/** A moving band of cloud shade is tied to the world while the rain crosses the lens. */
export function drawRain(
  ctx: Ctx,
  width: number,
  height: number,
  camera: Point & { zoom: number },
  weather: Weather,
  minutes: number,
  night: boolean,
) {
  const { clouds, rain } = weather;
  if (!clouds) return;
  ctx.save();
  const alpha = ctx.globalAlpha;
  // Repeat a whole number of bands past the far corner so wrapping never jumps.
  const slope = 0.34;
  const span = 990 * Math.max(0.1, camera.zoom);
  const start = mod(camera.x + slope * camera.y - minutes * 14 * camera.zoom, span) - span;
  const bands = Math.ceil((width + height * slope - start) / span);
  const dx = (bands * span) / (1 + slope * slope);
  const shade = ctx.createLinearGradient(start, 0, start + dx, dx * slope);
  const edge = night ? '#162B4526' : '#28476134';
  shade.addColorStop(0, edge);
  for (let i = 0; i < bands; i++) {
    shade.addColorStop((i + 0.52) / bands, night ? '#13283E55' : '#263E5F65');
    shade.addColorStop((i + 1) / bands, edge);
  }
  ctx.globalAlpha = alpha * clouds;
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
  if (rain > 0) {
    const count = Math.min(drops.length, (width * height) / 2250) * rain;
    for (let layer = 0; layer < 2; layer++) {
      ctx.beginPath();
      for (let i = layer; i < count; i += 2) {
        const drop = drops[i];
        const fall = minutes * (layer ? 334 : 228) * drop.speed;
        const x = mod(drop.x * (width + 16) - fall * 0.26, width + 16) - 8;
        const y = mod(drop.y * (height + 32) + fall, height + 32) - 16;
        const length = (layer ? 12 : 7) * drop.speed;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 0.26 * length, y + length);
      }
      ctx.lineWidth = layer ? 1.35 : 1;
      ctx.strokeStyle = '#E5FAFF';
      ctx.globalAlpha = alpha * Math.min(1, rain * 4) * (layer ? 0.53 : 0.31);
      ctx.stroke();
    }
  }
  ctx.restore();
}
