import { describe, expect, it } from 'vitest';
import { GROVES, houseShadow, sunlight, treeShadow } from '../src/city/landscape';
import { renderCity } from '../src/city/render';
import { STREETS } from '../src/city/streets';
import { HOUSE_PLOTS } from '../src/lib/events';
import { LANE_SHIFT } from '../src/lib/lanes';
import { townSkyAt } from '../src/lib/town-calendar';
import { getPlot, isRoad, plotCenter, WORLD_HEIGHT, WORLD_WIDTH } from '../src/lib/world';
import { AFTER_HOURS } from './fixtures';
import { recordingContext } from './recording-context';

describe('Town landscape', () => {
  it('keeps both outside walking lanes on the street and public grounds clear', () => {
    const paved = (x: number, y: number) =>
      STREETS.some((s) => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h);
    const mismatches = [];
    for (let x = 0; x < WORLD_WIDTH; x++)
      for (let y = 0; y < WORLD_HEIGHT; y++)
        for (const dx of [-LANE_SHIFT, LANE_SHIFT])
          for (const dy of [-LANE_SHIFT, LANE_SHIFT])
            if (paved(x + 0.5 + dx, y + 0.5 + dy) !== isRoad(x, y))
              mismatches.push({ x, y, dx, dy });
    expect(mismatches).toEqual([]);
    expect(STREETS.some((s) => s.main)).toBe(true);
    expect(STREETS.some((s) => !s.main)).toBe(true);
  });

  it('reserves groves for house plots and keeps crowns clear of plot addresses', () => {
    const homes = new Set(HOUSE_PLOTS.map((plot) => plot.id));
    const wooded = new Set(GROVES.map((tree) => tree.plot));
    expect(wooded.size).toBeGreaterThan(0);
    expect(wooded.size).toBeLessThan(homes.size);
    for (const tree of GROVES) {
      expect(homes.has(tree.plot)).toBe(true);
      const centre = plotCenter(getPlot(tree.plot)!);
      const dx = Math.abs(tree.point.x - centre.x);
      const dy = tree.point.y - centre.y;
      expect(dy < -8 || dx - 19 * tree.scale > 12).toBe(true);
      expect(dx + 2 * Math.abs(dy)).toBeLessThan(105);
    }
  });

  it('clears the grove when a house takes the plot', () => {
    const tree = GROVES[0];
    const painted = (occupied: boolean) => {
      const { ctx, calls } = recordingContext(320, 240);
      renderCity({
        ctx,
        width: 320,
        height: 240,
        camera: { x: 160 - tree.point.x, y: 120 - tree.point.y, zoom: 1 },
        places: occupied ? [{ ...AFTER_HOURS, plot: tree.plot }] : [],
        selectedPlot: null,
        hoveredPlot: null,
        showPlots: false,
        night: false,
        minutes: 720,
      });
      return calls.some(
        ({ name, args }) =>
          name === 'translate' && args[0] === tree.point.x && args[1] === tree.point.y,
      );
    };
    expect(painted(false)).toBe(true);
    expect(painted(true)).toBe(false);
  });

  it('casts long shadows away from the sun and drops them at night', () => {
    const at = (minute: number) => sunlight(townSkyAt(3, minute).sun);
    const morning = at(480),
      high = at(780),
      evening = at(1080);
    expect(morning.x).toBeGreaterThan(0);
    expect(high.x).toBeCloseTo(0);
    expect(evening.x).toBeCloseTo(-morning.x);
    expect(morning.y).toBeGreaterThan(high.y);
    expect(high.opacity).toBeGreaterThan(0);
    const { ctx, calls } = recordingContext();
    const foot = { x: 0, y: 0 };
    const paint = (minute: number) => {
      houseShadow(ctx, foot, at(minute), 30, 70);
      treeShadow(ctx, foot, at(minute), 1, 1);
      treeShadow(ctx, foot, at(minute), 1, 2);
    };
    paint(0);
    expect(calls).toHaveLength(0);
    ctx.globalAlpha = 0.5;
    paint(480);
    expect(calls.filter((call) => call.name === 'fill')).toHaveLength(3);
    expect(ctx.globalAlpha).toBe(0.5);
  });
});
