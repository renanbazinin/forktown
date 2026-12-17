import { FORK_PLOT } from '../lib/lanterns';
import {
  BLOCK_SIZE,
  getPlot,
  isRoad,
  ROAD_MAX_X,
  ROAD_MAX_Y,
  ROAD_MIN,
  TILE_H,
  TILE_W,
} from '../lib/world';

const fork = getPlot(FORK_PLOT)!;

// A wider street every four blocks, and on the two approaches meeting just south of the Fork.
// Even a side path has room for walkers in both outside lanes.
const MAIN_WIDTH = 0.94;
function streetWidth(line: number, forkLine: number) {
  return line === forkLine || (line - ROAD_MIN) % (4 * BLOCK_SIZE) === 0 ? MAIN_WIDTH : 0.68;
}

// Join road tiles into continuous strips. Stop at holes in the street grid (the pitch, pond,
// market, etc.) and finish each strip flush with the far edge of its last crossing.
function streetsAlong(horizontal: boolean) {
  const streets = [];
  const across = horizontal ? ROAD_MAX_Y : ROAD_MAX_X;
  const along = horizontal ? ROAD_MAX_X : ROAD_MAX_Y;
  const forkLine = (horizontal ? fork.y : fork.x) + BLOCK_SIZE / 2;
  const crossLine = (horizontal ? fork.x : fork.y) + BLOCK_SIZE / 2;
  for (let line = ROAD_MIN; line <= across; line += BLOCK_SIZE) {
    const width = streetWidth(line, forkLine);
    const side = line + (1 - width) / 2;
    let start = ROAD_MIN;
    for (let i = ROAD_MIN; i <= along + 1; i++) {
      if (horizontal ? isRoad(i, line) : isRoad(line, i)) continue;
      if (i > start) {
        const from = start + (1 - streetWidth(start, crossLine)) / 2;
        const to = i - (1 - streetWidth(i - 1, crossLine)) / 2;
        streets.push({
          main: width === MAIN_WIDTH,
          x: horizontal ? from : side,
          y: horizontal ? side : from,
          w: horizontal ? to - from : width,
          h: horizontal ? width : to - from,
        });
      }
      start = i + 1;
    }
  }
  return streets;
}

export const STREETS = [...streetsAlong(true), ...streetsAlong(false)].sort(
  (a, b) => Number(a.main) - Number(b.main),
);

export function drawStreets(ctx: CanvasRenderingContext2D, road: string, lane: string) {
  ctx.save();
  ctx.transform(TILE_W / 2, TILE_H / 2, -TILE_W / 2, TILE_H / 2, 0, 0);
  for (const { main, x, y, w, h } of STREETS) {
    ctx.fillStyle = main ? road : lane;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}
