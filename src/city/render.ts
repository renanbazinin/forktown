import { drawZoo, zooSignHit, ZOO_SIGN_DEPTH } from './zoo';
import { drawSky } from './sky';
import { GROVES, houseShadow, sunlight, treeShadow } from './landscape';
import { drawStreets } from './streets';
import { drawFarm, drawFarmGround, drawUfo } from './farm';
import { FARM, insideFarm, isFarmPlot } from '../lib/farm';
import { insideZoo, isZooPlot, ZOO_VENUE } from '../lib/zoo';
import { insideMillpond, isMillpondPlot, MILLPOND_VENUE } from '../lib/millpond';
import {
  drawMillpond,
  drawMillpondGround,
  drawMillpondSurface,
  millpondSignHit,
  MILLPOND_SIGN_DEPTH,
} from './millpond';
import {
  drawPorchEave,
  HOUSE_SCALE,
  houseHit,
  houseReach,
  PERCH_HIPS_BEHIND,
  STEPPING_STONES,
  underPorchRoof,
} from './houses';
import { housePainter } from './house-sprites';
import { drawResident, drawResidentSpeech, residentReach, UMBRELLA_LIFT } from './residents';
import { drawSeasonalErrandProps, seasonalErrandProps } from './seasonal-errands';
import { drawVenue, venueBounds } from './venues';
import { drawBirds, drawMeadow, drawVerge } from './ambience';
import { drawTownTree } from './trees';
import { drawFireflies, drawSeasonLight, drawSnowfall } from './weather';
import { groundTuft, riverGlint } from './season-ground';
import { SNOW, pick } from './season-palette';
import { rainAt, seedFraction, snowAt, townSeasonAt } from '../lib/seasons';
import {
  drawRain,
  drawWetStreets,
  reflectHome,
  reflectLight,
  reflectWalker,
  roofDrips,
} from './rain';
import { paintGroundLayer, type GroundArea } from './ground-cache';
import {
  drawFootball,
  footballFurnitureHit,
  lampBlocksGoal,
  scoreboardHit,
  spectatorAlpha,
} from './football';
import { drawTownCat } from './cat';
import { drawDuck } from './ducks';
import { drawCinema, cinemaScreenHit } from './cinema';
import { drawSquare, drawSquareGround, squareObjectHit } from './square';
import {
  drawTubeGround,
  drawTubeTraffic,
  drawTubes,
  inTubeGlass,
  tubeHit,
  tubeCrowdOffsets,
  tubeMarkArea,
} from './tubes';
import { isRiversideTreeGap, isTubePlot, isTubeTreeGap } from '../lib/tubes';
import { isDistrictPlot } from '../lib/district-places';
import { DISTRICT_PAINTERS, type DistrictPainter, type DistrictScene } from './district-art';
import { residentTrips, type ResidentTrip } from '../lib/resident-trips';
import { tubeParcelsAt, type TubeParcelState } from '../lib/tube-traffic';
import { insideCinema, isCinemaPlot, CINEMA_VENUE } from '../lib/cinema';
import { insideSquare, isSquarePlot, SQUARE_VENUE } from '../lib/square';
import { ducksAt } from '../lib/ducks';
import { townCatAt, TOWN_CAT_ID } from '../lib/town-cat';
import {
  footballAt,
  insideFootball,
  isFootballPlot,
  FOOTBALL_VENUE,
  type FootballState,
} from '../lib/football';
import { VENUES, venueAt, eventAtVenue, type TownEvent } from '../lib/events';
import {
  eveningDayAt,
  FORK_PLOT,
  lanternRegister,
  lanternsLit,
  taleOfTheEvening,
  type EveningTale,
  type LanternRegister,
} from '../lib/lanterns';
import { townArrivals } from '../lib/arrivals';
import { drawForkPlaza, drawLanternFork } from './lantern-fork';
import { drawSproutStake } from './lantern-post';
import { drawGlow } from './glow';
import { LAMPS, lampFoot, lampLift, lampOn } from './lamplight';
import { drawCommitStone, drawFarFields, drawGoldenHour } from './horizon';
import type { ResidentState } from '../lib/simulation';
import { residentGround } from '../lib/lanes';
export { drawHouse as drawBuilding } from './houses';
import type { Place } from '../lib/schema';
import {
  PLOTS,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  ROAD_MAX_X,
  ROAD_MAX_Y,
  BLOCK_SIZE,
  getPlot,
  hash,
  isRoad,
  plotCenter,
  project,
  unproject,
  type Plot,
  type Point,
} from '../lib/world';

type Ctx = CanvasRenderingContext2D;
type Palette = {
  grass: string;
  grassAlt: string;
  earth: string;
  edge: string;
  road: string;
  lane: string;
  roadEdge: string;
  water: string;
  waterLight: string;
  leaf: string;
  leafLight: string;
  ink: string;
  night: boolean;
};
export type Camera = { x: number; y: number; zoom: number };
const houseDepth = (plot: Plot) => plot.x + plot.y + 0.8;
/** Walkers are drawn at 1.25 times their preview size. */
const RESIDENT_SCALE = 1.25;
const venueDepth = (plot: Plot) => plot.x + plot.y + 0.1;
export const forkPlot = getPlot(FORK_PLOT)!;
const forkPt = plotCenter(forkPlot);
// Brass commit stones mark the four crossings around the Fork, the town's HEAD.
const FORK_CORNERS = new Set(
  [
    [-2, -2],
    [2, -2],
    [-2, 2],
    [2, 2],
  ].map(([dx, dy]) => `${forkPlot.x + dx},${forkPlot.y + dy}`),
);
// The register only changes with the published roster or the arrival order, never per frame.
const registers = new WeakMap<
  readonly Place[],
  { arrivals: readonly string[]; register: LanternRegister }
>();
function registerFor(roster: readonly Place[], arrivals: readonly string[]) {
  const cached = registers.get(roster);
  if (cached?.arrivals === arrivals) return cached.register;
  const register = lanternRegister(roster, arrivals);
  registers.set(roster, { arrivals, register });
  return register;
}
const tales = new WeakMap<readonly Place[], { eveningDay: number; tale?: EveningTale }>();
function taleFor(roster: readonly Place[], eveningDay: number) {
  const cached = tales.get(roster);
  if (cached?.eveningDay === eveningDay) return cached.tale;
  const tale = taleOfTheEvening(roster, eveningDay);
  tales.set(roster, { eveningDay, tale });
  return tale;
}
// Where a walker's feet are drawn, sorted and clicked: their position, moved sideways of the way
// they walk by their lane (src/lib/lanes.ts, shared with the greeting bubbles).
export { LANE_SHIFT, residentGround } from '../lib/lanes';
/** Below this, a neighbor stepping through their front door is not drawn or clicked at all. */
export const MIN_FADE = 0.02;
/** Whether a neighbor is out to be drawn and clicked: walking, and not faded out in the doorway. */
export const residentShown = (resident: Pick<ResidentState, 'activity' | 'fade'>) =>
  resident.activity === 'stroll' && (resident.fade ?? 1) >= MIN_FADE;
// Each free-handed walker opens an umbrella at a slightly different point in the shower.
// Use the same decision for the drawing and for clicks on the canopy.
function umbrellaFor(resident: ResidentState, rain: number) {
  if (
    !rain ||
    resident.pose ||
    resident.lot ||
    resident.carry ||
    resident.errand ||
    resident.transit
  )
    return undefined;
  return rain > 0.06 + 0.34 * seedFraction(resident.id) ? hash(resident.id) : undefined;
}
const residentDepth = (resident: ResidentState) => {
  const ground = residentGround(resident);
  return ground.x + ground.y;
};
/** How far a figure itself (no speech) reaches from its feet on the map, in world px. */
const FIGURE_REACH = {
  x: 18 * RESIDENT_SCALE,
  above: 48 * RESIDENT_SCALE,
  below: 5 * RESIDENT_SCALE,
};
// A figure fading in their doorway or at the touchline is drawn whole into this layer, then
// copied at its opacity, so its own overlapping parts (hair under a hat, an arm over the body)
// never show through each other. One per map canvas, reused and grown as needed.
const ghosts = new WeakMap<Ctx, { canvas: HTMLCanvasElement; ctx: Ctx }>();
/**
 * Paints `paint`'s marks, around (x, y) within `reach` world px, at `alpha` as one see-through
 * layer. Without a canvas to draw on (tests), or under a skewed transform, each mark takes the
 * alpha instead.
 */
function seeThrough(
  ctx: Ctx,
  x: number,
  y: number,
  reach: { x: number; above: number; below: number },
  alpha: number,
  paint: (target: Ctx) => void,
) {
  if (alpha >= 1) return paint(ctx);
  const t =
    typeof document !== 'undefined' && typeof ctx.getTransform === 'function'
      ? ctx.getTransform()
      : undefined;
  const plain = !!t && !t.b && !t.c && t.a > 0 && t.d > 0;
  let ghost = plain ? ghosts.get(ctx) : undefined;
  if (plain && !ghost) {
    const canvas = document.createElement('canvas');
    const layer = canvas.getContext('2d');
    if (layer) ghosts.set(ctx, (ghost = { canvas, ctx: layer }));
  }
  if (!t || !ghost) {
    const before = ctx.globalAlpha;
    ctx.globalAlpha = before * alpha;
    paint(ctx);
    ctx.globalAlpha = before;
    return;
  }
  // The feet land on the same sub-pixel in the layer as on the map, so the copy is pixel exact.
  const X = t.e + x * t.a,
    Y = t.f + y * t.d;
  const px = Math.floor(X),
    py = Math.floor(Y);
  const left = Math.ceil(reach.x * t.a) + 1,
    top = Math.ceil(reach.above * t.d) + 1;
  const w = left + Math.ceil(reach.x * t.a) + 2,
    h = top + Math.ceil(reach.below * t.d) + 2;
  const { canvas, ctx: layer } = ghost;
  if (canvas.width < w || canvas.height < h) {
    canvas.width = Math.max(canvas.width, w);
    canvas.height = Math.max(canvas.height, h);
  }
  layer.setTransform(1, 0, 0, 1, 0, 0);
  layer.clearRect(0, 0, w, h);
  layer.setTransform(t.a, 0, 0, t.d, left + X - px - x * t.a, top + Y - py - y * t.d);
  paint(layer);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha *= alpha;
  ctx.drawImage(canvas, 0, 0, w, h, px - left, py - top, w, h);
  ctx.restore();
}
/**
 * The centre of this neighbor's own home when they stand in its doorway or sit on its porch
 * chair, under the porch roof, whose front edge is then painted again over them.
 */
function porchOver(resident: ResidentState): Point | undefined {
  if (!resident.lot) return;
  const plot = getPlot(resident.home.plot);
  if (!plot) return;
  // A perched sitter's body rests over the seat, behind the feet.
  const perched = resident.pose === 'perch' || resident.pose === 'tea';
  const body = {
    x: resident.position.x - plot.x,
    y: resident.position.y - plot.y - (perched ? PERCH_HIPS_BEHIND : 0),
  };
  return underPorchRoof(resident.home, body) ? plotCenter(plot) : undefined;
}
/** Each streetlamp's snow schedule, fixed by where it stands. */
const LAMP_SNOW = LAMPS.map(({ x, y }) => seedFraction(`lamp:${x},${y}`));
/** Where each streetlamp's pole stands, on a corner of its crossing, and how much taller it is. */
const LAMP_FEET = LAMPS.map(lampFoot);
const LAMP_LIFTS = LAMPS.map(lampLift);
// World geometry and seeds are fixed between builds; only their palette changes.
const terrain = Array.from({ length: WORLD_WIDTH * WORLD_HEIGHT }, (_, i) => {
  const x = Math.floor(i / WORLD_HEIGHT),
    y = i % WORLD_HEIGHT;
  return { x, y, point: project(x + 0.5, y + 0.5), seed: hash(`${x},${y}`), road: isRoad(x, y) };
});
const venuePlots = VENUES.map((venue) => PLOTS.find((plot) => plot.id === venue.plot)!);
/** Every plot a venue or the Riverside holds, for keeping the block trees off them. */
const reservedPlots = [...venuePlots, ...PLOTS.filter((plot) => isDistrictPlot(plot.id))];
/** The plan day a town minute reads: before 06:00 the night belongs to yesterday. */
const planDayAt = (minutes: number, day: number) =>
  ((minutes % 1440) + 1440) % 1440 < 360 ? day - 1 : day;
/** The Riverside's painters (district-art.ts), in the registry's order. */
const PAINTERS: readonly DistrictPainter[] = Object.values(DISTRICT_PAINTERS);
/**
 * The tree the edge tile (x, y) grows, if it grows one: the west and north edges, the two front
 * rows and the far bank below the river's head, two tiles in three by hash. Its foot in world px,
 * swayed up to 7 px either way, its depth, its size and its look (drawTownTree's variant). Never
 * where a Treeline spur crosses the edge (TUBE_TREE_GAPS), nor in front of a bank pier or the
 * Boat Landing's stage (RIVERSIDE_TREE_GAPS).
 */
export function edgeTree(x: number, y: number) {
  const seed = hash(`tree${x},${y}`);
  if (
    !(x === 0 || y === 0 || y >= WORLD_HEIGHT - 2 || (x === WORLD_WIDTH - 1 && y >= 9)) ||
    seed % 3 === 0 ||
    isTubeTreeGap(x, y) ||
    isRiversideTreeGap(x, y)
  )
    return undefined;
  const point = project(x + 0.5, y + 0.5);
  return {
    point: { x: point.x + (seed % 15) - 7, y: point.y },
    depth: x + y,
    scale: 1 + (seed % 5) * 0.12,
    seed,
  };
}
const trees = terrain.flatMap(({ x, y, point }) => {
  const seed = hash(`tree${x},${y}`);
  const result: { point: Point; depth: number; scale: number; seed: number }[] = [];
  const edge = edgeTree(x, y);
  if (edge) result.push(edge);
  if (
    x < ROAD_MAX_X &&
    y < ROAD_MAX_Y &&
    !isRoad(x, y) &&
    !insideFootball({ x, y }) &&
    !insideCinema({ x, y }) &&
    !insideZoo({ x, y }) &&
    !insideFarm({ x, y }) &&
    !insideMillpond({ x, y }) &&
    !insideSquare({ x, y }) &&
    !reservedPlots.some((plot) => Math.abs(plot.x - x) <= 1 && Math.abs(plot.y - y) <= 1) &&
    x % BLOCK_SIZE === 0 &&
    y % BLOCK_SIZE === 2 &&
    seed % 2
  )
    result.push({ point, depth: x + y, scale: 0.65, seed });
  return result;
});
export const DAY: Palette = {
  grass: '#B0CA91',
  grassAlt: '#ABC78D',
  earth: '#A99C70',
  edge: '#879B68',
  road: '#E7D6AF',
  lane: '#D9D1A8',
  roadEdge: '#C3BD95',
  water: '#A1C9C9',
  waterLight: '#C1DCDC',
  leaf: '#688F59',
  leafLight: '#87A66A',
  ink: '#4C6445',
  night: false,
};
export const NIGHT: Palette = {
  grass: '#526E63',
  grassAlt: '#4D685E',
  earth: '#3B514B',
  edge: '#344C43',
  road: '#839287',
  lane: '#748979',
  roadEdge: '#596F63',
  water: '#466E7B',
  waterLight: '#668F9B',
  leaf: '#365A4F',
  leafLight: '#507569',
  ink: '#C3D4C2',
  night: true,
};

function poly(ctx: Ctx, points: number[][], fill: string, stroke?: string) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}
export function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  // Keep the result in hex: night colors receive another shading pass on roof faces.
  return (
    '#' +
    [n >> 16, (n >> 8) & 255, n & 255]
      .map((v) =>
        Math.max(0, Math.min(255, v + amount))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
function diamond(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string) {
  poly(
    ctx,
    [
      [x, y - ry],
      [x + rx, y],
      [x, y + ry],
      [x - rx, y],
    ],
    fill,
  );
}
export type RenderOptions = {
  ctx: Ctx;
  width: number;
  height: number;
  camera: Camera;
  places: Place[];
  /** The published roster: lanterns, tales and UFO visits never include a local draft. */
  ufoPlaces?: readonly Place[];
  /** Arrival order, newest first; the build's Git history by default. */
  arrivals?: readonly string[];
  selectedPlot: string | null;
  hoveredPlot: string | null;
  night: boolean;
  /**
   * The ink of the plot outlines and labels: `night` unless said otherwise. Through dusk and dawn
   * both looks take the lights' 20:00 and 06:00, so the marks never blend away (twilight.ts).
   */
  marksNight?: boolean;
  showPlots: boolean;
  residents?: ResidentState[];
  followed?: string | null;
  events?: TownEvent[];
  minutes?: number;
  day?: number;
  football?: FootballState;
};
export function renderCity({
  ctx,
  width,
  height,
  camera,
  places,
  ufoPlaces = places,
  arrivals = townArrivals,
  selectedPlot,
  hoveredPlot,
  night,
  marksNight = night,
  showPlots,
  residents = [],
  followed,
  events = [],
  minutes = 0,
  day = 0,
  football = footballAt(minutes, day),
}: RenderOptions) {
  ctx.clearRect(0, 0, width, height);
  const weather = rainAt(day, minutes);
  const sun = drawSky(ctx, width, height, day, minutes, weather.clouds);
  const light = sunlight(sun);
  // The Riverside's sky extras (the summer meteors), in screen space over the sky.
  for (const painter of PAINTERS) painter.sky?.(ctx, { day, minutes, night, width, height });
  const p = night ? NIGHT : DAY;
  // The turning year: one snapshot per frame, from the same day and minute as the sky.
  const season = townSeasonAt(day, minutes);
  // Every light on the map reads the same lantern-hour clock, so the Fork, the windows, the
  // posts and the lamps can never disagree.
  const register = registerFor(ufoPlaces, arrivals);
  const tale = taleFor(ufoPlaces, eveningDayAt(minutes, day));
  const litCount = lanternsLit(register.total, minutes);
  ctx.save();
  ctx.translate(camera.x, camera.y);
  ctx.scale(camera.zoom, camera.zoom);
  const byPlot = new Map(places.map((place) => [place.plot, place]));
  const residentsByHome = new Map(residents.map((resident) => [resident.id, resident]));
  const paintHouse = housePainter(ctx);
  const view = {
    left: -camera.x / camera.zoom,
    right: (width - camera.x) / camera.zoom,
    top: -camera.y / camera.zoom,
    bottom: (height - camera.y) / camera.zoom,
  };
  const within = (area: GroundArea) => (point: Point, rx: number, above: number, below: number) =>
    point.x + rx >= area.left &&
    point.x - rx <= area.right &&
    point.y + below >= area.top &&
    point.y - above <= area.bottom;
  const visible = within(view);
  const groundKey = [
    night,
    marksNight,
    showPlots,
    width,
    height,
    [...byPlot.keys()].sort().join(','),
    // Seasonal ground art reads the whole day of the year, so the layer repaints once a town day.
    season.groundDay,
  ].join(':');
  // The hover and selection marks stay out of the key: moving the pointer to another plot
  // repaints just the plots it leaves and reaches. A Treeline halt marks itself in its own
  // tubeMarkArea; the venues with their own art mark themselves outside it.
  const mark = (id: string | null) => {
    const plot = getPlot(id ?? '');
    if (
      !plot ||
      isFootballPlot(plot.id) ||
      isCinemaPlot(plot.id) ||
      isZooPlot(plot.id) ||
      isFarmPlot(plot.id) ||
      isMillpondPlot(plot.id) ||
      isSquarePlot(plot.id) ||
      isDistrictPlot(plot.id)
    )
      return '';
    return isTubePlot(plot.id) ? `tube:${plot.id}` : plot.id;
  };
  const marks = {
    key: `${mark(selectedPlot)} ${mark(hoveredPlot)}`,
    areas: (key: string) =>
      key
        .split(' ')
        .filter(Boolean)
        .map((id) => {
          if (id.startsWith('tube:')) return tubeMarkArea(id.slice('tube:'.length));
          const pt = plotCenter(getPlot(id)!);
          return { left: pt.x - 112, right: pt.x + 112, top: pt.y - 58, bottom: pt.y + 58 };
        }),
  };
  // The Treeline: a hover or a selection marks one halt, the selected one before the hovered one,
  // and its parcels are read at most once a frame, only if some of the line is in view.
  const station = isTubePlot(selectedPlot ?? '')
    ? selectedPlot
    : isTubePlot(hoveredPlot ?? '')
      ? hoveredPlot
      : null;
  const emphasis = !station ? 'none' : station === selectedPlot ? 'selected' : 'hover';
  let parcels: TubeParcelState[] | undefined;
  const tube = {
    minutes,
    day,
    night,
    season,
    zoom: camera.zoom,
    emphasis,
    station,
    visible,
    residents,
    followed,
    parcels: () => (parcels ??= tubeParcelsAt(places, minutes, day)),
  } as const;
  // What the Riverside's painters see: the moment, the view, the marks and, read only when one
  // asks, the plan day's trips (before 06:00 the night belongs to yesterday, as in the town).
  let plan: ReadonlyMap<string, readonly ResidentTrip[]> | undefined;
  const district: DistrictScene = {
    day,
    minutes,
    night,
    season,
    zoom: camera.zoom,
    visible,
    selected: selectedPlot,
    hovered: hoveredPlot,
    places,
    residents,
    plan: () => (plan ??= residentTrips(places, planDayAt(minutes, day))),
  };
  const paintGround = (ctx: Ctx, area?: GroundArea) => {
    // A partial repaint culls tiles and plots to its own area; the canvas clips the rest.
    const near = area ? within(area) : visible;
    drawFarFields(ctx, night, season);
    const terrainPoint = (x: number, y: number) => project(x, y);
    const b = terrainPoint(WORLD_WIDTH, 0),
      c = terrainPoint(WORLD_WIDTH, WORLD_HEIGHT),
      d = terrainPoint(0, WORLD_HEIGHT);
    poly(
      ctx,
      [
        [d.x, d.y],
        [c.x, c.y],
        [c.x, c.y + 16],
        [d.x, d.y + 16],
      ],
      p.earth,
    );
    poly(
      ctx,
      [
        [b.x, b.y],
        [c.x, c.y],
        [c.x, c.y + 16],
        [b.x, b.y + 16],
      ],
      p.edge,
    );
    poly(
      ctx,
      [
        [0, 0],
        [b.x, b.y],
        [c.x, c.y],
        [d.x, d.y],
      ],
      p.grass,
    );
    drawStreets(ctx, p.road, p.lane);
    for (const { x, y, point: pt, seed, road } of terrain) {
      if (!near(pt, 60, 24, 24)) continue;
      if (insideMillpond({ x, y })) continue;
      if (!road && seed % 4 === 0) diamond(ctx, pt.x, pt.y, 38, 19, p.grassAlt);
      if (x === WORLD_WIDTH - 2 || (x === WORLD_WIDTH - 1 && y < 8)) {
        diamond(ctx, pt.x, pt.y, 38, 19, p.water);
        const glint = riverGlint(p.waterLight, night, season, seed);
        rect(ctx, pt.x - 12 + (seed % 16), pt.y, 12, 1, glint);
        if (y % 3 === 0) rect(ctx, pt.x + 3, pt.y + 6, 7, 1, glint);
      } else if (road) {
        const gx = pt.x + (seed % 17) - 8;
        const gy = pt.y + ((seed >>> 8) % 9) - 4;
        rect(ctx, gx, gy, 2 + (seed % 4), 1.5, p.roadEdge);
        if (seed % 3 === 0) rect(ctx, gx - 4, gy + 2, 3, 1.5, night ? '#94A396' : '#EEE3C4');
        if (x % BLOCK_SIZE === 1 && y % BLOCK_SIZE === 1)
          drawCommitStone(ctx, pt.x, pt.y, night, FORK_CORNERS.has(`${x},${y}`));
      } else if (seed % 2) {
        for (let k = 0; k < 3; k++) {
          const gx = pt.x - 19 + ((seed >>> (k * 3)) % 35),
            gy = pt.y - 5 + ((seed >>> (k * 2)) % 10);
          const tuft = groundTuft(seed, k, night, season);
          rect(ctx, gx, gy, tuft.w, tuft.h, tuft.fill);
        }
      }
    }
    // Stable plot IDs keep existing contributions in place as the town grows.
    for (const plot of PLOTS) {
      if (
        isFootballPlot(plot.id) ||
        isCinemaPlot(plot.id) ||
        isZooPlot(plot.id) ||
        isFarmPlot(plot.id) ||
        isMillpondPlot(plot.id) ||
        isSquarePlot(plot.id) ||
        isDistrictPlot(plot.id)
      )
        continue;
      const pt = plotCenter(plot);
      if (!near(pt, 110, 60, 60)) continue;
      const occupied = byPlot.has(plot.id) || !!venueAt(plot.id);
      // A tube station keeps its meadow and loses only the stake, label and outline; a hover or a
      // selection lights that halt's plot alone.
      const tubePlot = isTubePlot(plot.id);
      const active = selectedPlot === plot.id;
      const hover = hoveredPlot === plot.id;
      if (occupied) {
        diamond(ctx, pt.x, pt.y, 105, 52.5, night ? '#577468' : '#B7D097');
        if (plot.id === FORK_PLOT) drawForkPlaza(ctx, pt.x, pt.y, night);
        // A short footpath connects the front of the lawn to the street. A home's own stepping
        // stones run from its door, so the path carries on in the same line and step, two more
        // stones past the lawn to the kerb; the venues keep theirs down the middle.
        if (byPlot.has(plot.id))
          for (let step = 3; step < 5; step++) {
            const { x, y, dx, dy, rx, ry } = STEPPING_STONES;
            diamond(
              ctx,
              pt.x + (x + step * dx) * HOUSE_SCALE,
              pt.y + (y + step * dy) * HOUSE_SCALE,
              rx * HOUSE_SCALE,
              ry * HOUSE_SCALE,
              night ? '#899483' : '#E3DABF',
            );
          }
        else
          for (let step = 0; step < 5; step++) {
            const stone = project(plot.x + 0.5, plot.y + 1.02 + step * 0.25);
            diamond(ctx, stone.x, stone.y, 7, 3.5, night ? '#899483' : '#E3DABF');
          }
      }
      if (!occupied) drawMeadow(ctx, plot, night, season);
      if (!tubePlot && (!occupied || byPlot.has(plot.id)))
        drawVerge(ctx, plot, night, season.groundDay);
      if (active || hover) diamond(ctx, pt.x, pt.y, 108, 54, night ? '#B5C59B40' : '#F4EDCD80');
      if (!occupied && !tubePlot && (showPlots || hover || active)) {
        const corners = [
          [pt.x, pt.y - 49],
          [pt.x + 98, pt.y],
          [pt.x, pt.y + 49],
          [pt.x - 98, pt.y],
        ];
        ctx.save();
        ctx.setLineDash([4, 5]);
        const ink = (marksNight ? NIGHT : DAY).ink;
        ctx.strokeStyle = active || hover ? ink : marksNight ? '#ABC6B850' : '#69885A55';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = ink;
        ctx.font = '10px "Space Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(plot.id, pt.x, pt.y + 4);
      }
      // An empty plot waits for its lantern: the stake stands where the post will go.
      if (!occupied && !tubePlot) drawSproutStake(ctx, pt.x, pt.y, night, hash(`stake:${plot.id}`));
    }
    drawFarmGround(ctx, night, season);
    // The Riverside's ground art (the harvest's stubble patch first): cached, so by the day only.
    for (const painter of PAINTERS)
      painter.ground?.(ctx, { night, season, groundDay: season.groundDay, visible: near });
    // Fountain Square's paving, its shadows and the season's litter: by the day only.
    drawSquareGround(ctx, night, season.groundDay, camera.zoom, near);
    drawMillpondGround(ctx, night, season, p.water, p.waterLight);
    drawTubeGround(ctx, tube);
  };
  paintGroundLayer(ctx, groundKey, paintGround, marks);
  drawWetStreets(ctx, weather, minutes, night, visible);
  // Riders in the glass behind the tree line: every edge tree stands in front of them.
  drawTubeTraffic(ctx, tube);
  // The Riverside's floor paint (rugs, wakes, the stubble shadow): under everything sorted.
  for (const painter of PAINTERS) painter.floor?.(ctx, district);
  const objects = drawFootball(
    ctx,
    football,
    night,
    isFootballPlot(selectedPlot ?? '') || isFootballPlot(hoveredPlot ?? ''),
    minutes,
    visible,
  );
  objects.push(...drawFarm(ctx, minutes, day, night));
  objects.push(
    ...drawZoo(ctx, {
      minutes,
      day,
      night,
      season,
      selected: isZooPlot(selectedPlot ?? '') || isZooPlot(hoveredPlot ?? ''),
      visible,
    }),
  );
  // Rugs are floor paint: they must never be drawn over seated guests.
  objects.push(
    ...drawCinema(
      ctx,
      minutes,
      day,
      night,
      isCinemaPlot(selectedPlot ?? '') || isCinemaPlot(hoveredPlot ?? ''),
      season,
      visible,
    ),
  );
  // Fountain Square: its outline now, its fountain, benches and planters in the sort.
  objects.push(
    ...drawSquare(ctx, {
      minutes,
      night,
      season,
      selected: isSquarePlot(selectedPlot ?? '') || isSquarePlot(hoveredPlot ?? ''),
      visible,
      foliage: p,
    }),
  );
  // The Millpond: flat water art now, under everyone on its banks; its uprights join the sort.
  const pond = {
    minutes,
    day,
    night,
    season,
    visible,
    litCount,
    total: register.total,
    selected: isMillpondPlot(selectedPlot ?? '') || isMillpondPlot(hoveredPlot ?? ''),
  };
  drawMillpondSurface(ctx, pond);
  objects.push(...drawMillpond(ctx, pond));
  // The Riverside's stalls, stand, boats, tables and props join the sort before the residents.
  for (const painter of PAINTERS) objects.push(...painter.objects(ctx, district));
  for (const venue of VENUES) {
    // Only the green and the stage are drawn here; every other venue has its own painter.
    if (venue.kind !== 'green' && venue.kind !== 'stage') continue;
    const plot = PLOTS.find((plot) => plot.id === venue.plot)!;
    const point = plotCenter(plot);
    drawVenue(
      ctx,
      venue,
      point.x,
      point.y,
      night,
      eventAtVenue(events, venue.id, minutes),
      minutes,
      'ground',
    );
  }
  const plantTree = ({ point, depth, scale, seed }: (typeof trees)[number]) => {
    if (!visible(point, 74, 80, 32)) return;
    treeShadow(ctx, point, light, scale, seed);
    objects.push({
      depth,
      paint: () => drawTownTree(ctx, point.x, point.y, scale, p, seed, season),
    });
  };
  for (const tree of trees) plantTree(tree);
  for (const tree of GROVES) if (!byPlot.has(tree.plot)) plantTree(tree);
  for (const venue of VENUES) {
    // Only the green and the stage are drawn here; every other venue has its own painter.
    if (venue.kind !== 'green' && venue.kind !== 'stage') continue;
    const plot = PLOTS.find((plot) => plot.id === venue.plot)!;
    const pt = plotCenter(plot);
    objects.push({
      depth: venueDepth(plot),
      paint: () =>
        drawVenue(ctx, venue, pt.x, pt.y, night, eventAtVenue(events, venue.id, minutes), minutes),
    });
  }
  if (visible(forkPt, 90, 140, 50))
    objects.push(
      ...drawLanternFork(ctx, {
        x: forkPt.x,
        y: forkPt.y,
        depth: forkPlot.x + forkPlot.y,
        register,
        lit: litCount,
        light,
        taleId: tale?.placeId,
        night,
        leaf: p.leaf,
        leafLight: p.leafLight,
        season,
      }),
    );
  for (const place of places) {
    const plot = getPlot(place.plot);
    if (!plot) continue;
    const pt = plotCenter(plot);
    // Like the trees, a house off screen is skipped: its box holds the roof, the sign, the
    // lantern post and the chimney smoke.
    const reach = houseReach(place);
    if (visible(pt, 140, 20, 50))
      houseShadow(ctx, pt, light, 29 * HOUSE_SCALE, (reach.height + 16) * HOUSE_SCALE);
    const entry = register.byId.get(place.id);
    if (weather.wet && visible(pt, 70, 0, 80)) {
      reflectHome(ctx, pt, place.design.wall, place.color, weather.wet, night, minutes);
      if (night && entry && entry.index < litCount)
        reflectLight(ctx, pt.x - 50, pt.y + 51, weather.wet, minutes);
    }
    if (
      !visible(pt, reach.right * HOUSE_SCALE, reach.top * HOUSE_SCALE, reach.bottom * HOUSE_SCALE)
    )
      continue;
    // Drafts are not on the register, so a local preview gets no lantern post.
    const lantern = entry && {
      lit: entry.index < litCount,
      tale: tale?.placeId === place.id,
      newest: register.newest === place.id,
    };
    // Their neighbor's routine lights the windows; stepping in or out, they open the front door.
    const home = residentsByHome.get(place.id);
    objects.push({
      depth: houseDepth(plot),
      paint: () => {
        paintHouse(place, pt.x, pt.y, night, HOUSE_SCALE, {
          minutes,
          activity: home?.activity,
          lantern,
          season,
          door: home?.door,
        });
        if (weather.rain)
          roofDrips(ctx, pt, HOUSE_SCALE, reach.height, hash(place.id), minutes, weather.rain);
      },
    });
  }
  // After the lanterns, the lamps carry the light outward from the Fork. Each pole stands on a
  // corner of its crossing, clear of the walkers, and sorts by where its foot really is.
  LAMPS.forEach(({ x, y, distance }, i) => {
    const foot = LAMP_FEET[i];
    const pt = project(foot.x, foot.y);
    // The head hangs `up` px higher on a tall lamp, and its glow with it.
    const up = LAMP_LIFTS[i];
    if (!visible(pt, 26, 57 + up, 18) || lampBlocksGoal(x + 0.5, y + 0.5)) return;
    const lit = night && lampOn(distance, minutes);
    if (lit && weather.wet) reflectLight(ctx, pt.x + 1, pt.y + 7, weather.wet, minutes);
    const snow = snowAt(season.yearDay, LAMP_SNOW[i]);
    objects.push({
      depth: foot.x + foot.y,
      paint: () => {
        rect(ctx, pt.x, pt.y - 29 - up, 2, 30 + up, night ? '#637266' : '#8B9073');
        rect(ctx, pt.x - 3, pt.y - 33 - up, 8, 6, lit ? '#F4D79A' : night ? '#7C8272' : '#EDE5C1');
        rect(ctx, pt.x - 4, pt.y - 35 - up, 10, 2, night ? '#7A8C7D' : '#748269');
        if (snow > 0) {
          // A line of snow on the hood, settling and thawing with the roofs around it.
          const alpha = ctx.globalAlpha;
          ctx.globalAlpha = alpha * snow;
          rect(ctx, pt.x - 3, pt.y - 36 - up, 8, 1, pick(SNOW.top, night));
          ctx.globalAlpha = alpha;
        }
        if (lit) drawGlow(ctx, pt.x + 1, pt.y - 30 - up, 24, 0.19);
      },
    });
  });
  // The line's glass, stacks and sign, pushed before the residents so walkers win ties.
  objects.push(...drawTubes(ctx, tube));
  if (residents.length)
    objects.push(...drawSeasonalErrandProps(ctx, seasonalErrandProps(places, minutes, day), night));
  // Neighbors walking in lockstep to or from a stack stand side by side.
  const offsets = tubeCrowdOffsets(residents);
  for (const resident of residents) {
    if (!residentShown(resident)) continue;
    // Riders in the glass and figures in a stack are the tube's to draw.
    if (inTubeGlass(resident.transit)) continue;
    const feet = residentGround(resident);
    const ground = project(feet.x, feet.y);
    const pt = { x: ground.x + (offsets.get(resident.id) ?? 0), y: ground.y };
    // Walkers off screen are skipped too. The ring round a followed one, 10px either way and 7px
    // below the feet, gets the same 2px to spare.
    const reach = residentReach(ctx, resident.resident, resident);
    const umbrella = umbrellaFor(resident, weather.rain);
    const speechLift = umbrella === undefined ? 0 : UMBRELLA_LIFT;
    if (
      !visible(
        pt,
        Math.max(reach.x * RESIDENT_SCALE, 12),
        (reach.above + speechLift) * RESIDENT_SCALE,
        Math.max(reach.below * RESIDENT_SCALE, 12),
      )
    )
      continue;
    if (weather.wet && isRoad(Math.floor(feet.x), Math.floor(feet.y)))
      reflectWalker(ctx, pt, resident.resident.outfit, weather.wet, resident.walkPhase);
    objects.push({
      depth: residentDepth(resident),
      paint: () => {
        if (followed === resident.id)
          diamond(ctx, pt.x, pt.y + 2, 10, 5, night ? '#F0DBA575' : '#FFF7D5');
        // Spectators at the football fade while play near the touchline is behind them, and a
        // neighbor fades in or out on their own threshold.
        const seen =
          (resident.event?.id === 'football' ? spectatorAlpha(football, pt) : 1) *
          Math.min(1, resident.fade ?? 1);
        // Under their own porch roof, its front edge hangs in front of them; words stay on top.
        const eave = porchOver(resident);
        // At night a figure is dimmed like the houses around it; its words stay bright.
        if (seen >= 1 && !eave)
          return drawResident(ctx, resident.resident, pt.x, pt.y, RESIDENT_SCALE, resident, {
            night,
            umbrella,
          });
        seeThrough(ctx, pt.x, pt.y, FIGURE_REACH, seen, (target) =>
          drawResident(target, resident.resident, pt.x, pt.y, RESIDENT_SCALE, resident, {
            speech: false,
            night,
            umbrella,
          }),
        );
        if (eave)
          drawPorchEave(ctx, resident.home, eave.x, eave.y, night, HOUSE_SCALE, {
            minutes,
            season,
          });
        if (resident.greeting || resident.duckLove) {
          const alpha = ctx.globalAlpha;
          ctx.globalAlpha = alpha * seen;
          drawResidentSpeech(
            ctx,
            resident.resident,
            pt.x,
            pt.y - speechLift * RESIDENT_SCALE,
            RESIDENT_SCALE,
            resident,
          );
          ctx.globalAlpha = alpha;
        }
      },
    });
  }
  const cat = townCatAt(places, minutes, day);
  for (const duck of ducksAt(minutes))
    objects.push({
      depth: duck.position.x + duck.position.y,
      paint: () => drawDuck(ctx, duck, night),
    });
  if (cat.outside)
    objects.push({
      depth: cat.position.x + cat.position.y,
      paint: () => drawTownCat(ctx, cat, night, followed === TOWN_CAT_ID),
    });
  // Summer fireflies hover among the houses and trees, so they take part in the depth sort.
  objects.push(...drawFireflies(ctx, season, night, visible));
  objects.sort((a, b) => a.depth - b.depth).forEach((object) => object.paint());
  drawBirds(ctx, minutes, night);
  drawUfo(ctx, minutes, day, ufoPlaces);
  ctx.restore();
  drawSnowfall(ctx, width, height, season, night);
  drawGoldenHour(ctx, width, height, minutes, weather.clouds);
  drawSeasonLight(ctx, width, height, season, night);
  drawRain(ctx, width, height, camera, weather, minutes, night);
}

/** Each roster's houses, frontmost first (worked out once per list, not on every pointer move). */
const frontToBack = new WeakMap<Place[], { place: Place; plot: Plot }[]>();
export function buildingHit(point: Point, places: Place[]): string | undefined {
  // Frontmost buildings win when their silhouettes overlap.
  let ordered = frontToBack.get(places);
  if (!ordered) {
    ordered = places
      .flatMap((place) => {
        const plot = getPlot(place.plot);
        return plot ? [{ place, plot }] : [];
      })
      .sort((a, b) => b.plot.x + b.plot.y - (a.plot.x + a.plot.y));
    frontToBack.set(places, ordered);
  }
  for (const { place, plot } of ordered) {
    const p = plotCenter(plot);
    // Only the painted house counts: a walker seen beside its walls or roof stays clickable.
    if (houseHit(place, (point.x - p.x) / HOUSE_SCALE, (point.y - p.y) / HOUSE_SCALE))
      return plot.id;
  }
}

type CityHit = { kind: 'place' | 'resident'; id: string };
/** The moment and the marks a click is judged at, for the Riverside's painters' hit tests. */
export type HitMoment = Pick<
  DistrictScene,
  'day' | 'minutes' | 'night' | 'zoom' | 'selected' | 'hovered'
>;

export function cityHit(
  point: Point,
  places: Place[],
  residents: ResidentState[],
  cinemaScreenReveal = 1,
  moment: HitMoment = {
    day: 0,
    minutes: 720,
    night: false,
    zoom: 1,
    selected: null,
    hovered: null,
  },
): CityHit | undefined {
  const plotId = buildingHit(point, places);
  const plot = plotId ? getPlot(plotId) : undefined;
  let depth = plot ? houseDepth(plot) : -Infinity;
  let target: CityHit | undefined = plot ? { kind: 'place', id: plot.id } : undefined;
  if (insideFarm(unproject(point.x, point.y)) && depth < 0) {
    target = { kind: 'place', id: FARM.plot };
    depth = -1;
  }
  // The pond and its mill, under any roof in front; the gate sign rises over the south road.
  if (insideMillpond(unproject(point.x, point.y)) && depth < 0) {
    target = { kind: 'place', id: MILLPOND_VENUE.plot };
    depth = -1;
  }
  if (millpondSignHit(point) && MILLPOND_SIGN_DEPTH >= depth) {
    target = { kind: 'place', id: MILLPOND_VENUE.plot };
    depth = MILLPOND_SIGN_DEPTH;
  }
  // Fountain Square's paving, under any roof in front; its fountain, benches and planters by
  // their own depth, so a neighbor behind the fountain is the fountain's.
  if (insideSquare(unproject(point.x, point.y)) && depth < 0) {
    target = { kind: 'place', id: SQUARE_VENUE.plot };
    depth = -1;
  }
  const squareDepth = squareObjectHit(point);
  if (squareDepth !== undefined && squareDepth >= depth) {
    target = { kind: 'place', id: SQUARE_VENUE.plot };
    depth = squareDepth;
  }
  const hitsZooSign = zooSignHit(point);
  if (insideZoo(unproject(point.x, point.y)) || hitsZooSign) {
    const zooDepth = hitsZooSign ? ZOO_SIGN_DEPTH : -1;
    if (zooDepth >= depth) {
      depth = zooDepth;
      target = { kind: 'place', id: ZOO_VENUE.plot };
    }
  }
  const hitsBoard = scoreboardHit(point);
  if (insideFootball(unproject(point.x, point.y)) || hitsBoard) {
    depth = -1;
    target = { kind: 'place', id: FOOTBALL_VENUE.plot };
  } else {
    // Dugout roofs, masts and the scoreboard's legs rise over the roads and houses behind.
    const furniture = footballFurnitureHit(point);
    if (furniture > -Infinity && furniture >= depth) {
      depth = furniture;
      target = { kind: 'place', id: FOOTBALL_VENUE.plot };
    }
  }
  for (const venue of VENUES) {
    // Only the green, the stage and the Fork's crown are hit here; the cinema and the zoo have
    // their own shapes above, and the Riverside's venues their painters' hit tests below.
    if (venue.kind !== 'green' && venue.kind !== 'stage' && venue.kind !== 'fork') continue;
    const plot = PLOTS.find((plot) => plot.id === venue.plot)!;
    const p = plotCenter(plot),
      bounds = venueBounds(venue);
    if (
      venueDepth(plot) >= depth &&
      point.x >= p.x + bounds.left &&
      point.x <= p.x + bounds.right &&
      point.y >= p.y + bounds.top &&
      point.y <= p.y + bounds.bottom
    ) {
      depth = venueDepth(plot);
      target = { kind: 'place', id: plot.id };
    }
  }
  // The Riverside's stalls, stand and props, each by its painter's own shape and depth.
  let plan: ReadonlyMap<string, readonly ResidentTrip[]> | undefined;
  const scene: DistrictScene = {
    ...moment,
    season: townSeasonAt(moment.day, moment.minutes),
    visible: () => true,
    places,
    residents,
    plan: () => (plan ??= residentTrips(places, planDayAt(moment.minutes, moment.day))),
  };
  for (const painter of PAINTERS) {
    const hit = painter.hit?.(point, scene);
    if (hit && hit.depth >= depth) {
      depth = hit.depth;
      target = { kind: 'place', id: hit.plot };
    }
  }
  // Match the painter's order: residents follow houses at equal depth, and
  const hitsCinemaScreen = cinemaScreenHit(point, cinemaScreenReveal);
  if (insideCinema(unproject(point.x, point.y)) || hitsCinemaScreen) {
    const cinemaDepth = hitsCinemaScreen ? 40.2 : -1;
    if (cinemaDepth >= depth || !target) {
      depth = cinemaDepth;
      target = { kind: 'place', id: CINEMA_VENUE.plot };
    }
  }
  // The Treeline's stacks, sign and glass select the line; its glass behind the tree line is at
  // depth -1, under everything else.
  const tube = tubeHit(point);
  if (tube && tube.depth >= depth) {
    depth = tube.depth;
    target = { kind: 'place', id: tube.id };
  }
  const { rain } = rainAt(moment.day, moment.minutes);
  // The last resident in the input wins ties (the drawing sort is stable). Riders in the glass
  // and figures in a stack are never hit: clicking them selects the line.
  for (const resident of residents) {
    if (
      !residentShown(resident) ||
      residentDepth(resident) < depth ||
      inTubeGlass(resident.transit)
    )
      continue;
    const feet = residentGround(resident);
    const p = project(feet.x, feet.y);
    const dx = point.x - p.x,
      rise = (p.y - point.y) / RESIDENT_SCALE;
    const left = resident.facing === 'sw' || resident.facing === 'nw';
    const canopy =
      rise >= 24 &&
      rise <= 37 &&
      Math.abs(dx / RESIDENT_SCALE - (left ? -3 : 3)) <= (rise > 32 ? 8 : 14) &&
      umbrellaFor(resident, rain) !== undefined;
    if (canopy || (Math.abs(dx) < 9 && point.y > p.y - 28 && point.y < p.y + 5)) {
      target = { kind: 'resident', id: resident.id };
      depth = residentDepth(resident);
    }
  }
  return target;
}
