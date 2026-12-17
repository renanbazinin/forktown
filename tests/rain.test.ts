import { describe, expect, it } from 'vitest';
import { drawRain, drawWetStreets } from '../src/city/rain';
import { cityHit } from '../src/city/render';
import { rainAt, showerForDay, WINTER } from '../src/lib/seasons';
import type { ResidentState } from '../src/lib/simulation';
import { CALENDAR_EPOCH_DAY, DAYS_PER_YEAR } from '../src/lib/town-calendar';
import { project } from '../src/lib/world';
import { AFTER_HOURS } from './fixtures';
import { recordingContext } from './recording-context';

const clear = { clouds: 0, rain: 0, wet: 0 };
const year = Array.from({ length: DAYS_PER_YEAR }, (_, i) => CALENDAR_EPOCH_DAY + i);
const rainy = year.find((day) => showerForDay(day))!;
const { start, end } = showerForDay(rainy)!;

describe('Rain on the town clock', () => {
  it('keeps winter for snow and leaves the streets dry at midnight', () => {
    for (const [index, day] of year.entries()) {
      if (index >= WINTER) expect(showerForDay(day)).toBeUndefined();
      expect(rainAt(day, 0)).toEqual(clear);
      expect(rainAt(day, 1439.99)).toEqual(clear);
    }
    expect(year.slice(0, WINTER).some((day) => !showerForDay(day))).toBe(true);
  });

  it('brings clouds first and leaves the road wet after the last drops', () => {
    expect(rainAt(rainy, start - 5).clouds).toBeGreaterThan(0);
    expect(rainAt(rainy, start).rain).toBe(0);
    expect(rainAt(rainy, start + 4).wet).toBe(0);
    const middle = rainAt(rainy, start + 75);
    expect(middle.rain).toBeGreaterThan(0.5);
    expect(middle.wet).toBe(1);
    expect(rainAt(rainy - 1, 1440 + start + 75)).toEqual(middle);
    expect(rainAt(rainy, end).rain).toBe(0);
    expect(rainAt(rainy, end + 60).wet).toBeGreaterThan(0);
    expect(rainAt(rainy, end + 105)).toEqual(clear);
  });

  it('freezes drops, ripples and cloud shade while paused and skips dry frames', () => {
    const paint = (minutes: number) => {
      const { ctx, calls } = recordingContext(400, 300);
      const weather = rainAt(rainy, minutes);
      ctx.globalAlpha = 0.75;
      drawWetStreets(ctx, weather, minutes, false, (p) => Math.abs(p.x) < 200 && p.y < 300);
      drawRain(ctx, 400, 300, { x: 200, y: 0, zoom: 1 }, weather, minutes, false);
      expect(ctx.globalAlpha).toBe(0.75);
      // Each gradient has its own addColorStop function. Compare the recorded geometry
      // and colour strings without comparing that function's identity.
      return calls.map(({ name, args, fillStyle }) => ({
        name,
        args,
        fillStyle: typeof fillStyle === 'string' ? fillStyle : 'gradient',
      }));
    };
    const frame = paint(start + 70);
    expect(frame).toEqual(paint(start + 70));
    expect(frame).not.toEqual(paint(start + 70.1));
    expect(frame.some((c) => c.name === 'stroke')).toBe(true);
    expect(paint(end + 60).some((c) => c.name === 'stroke')).toBe(false);
    expect(paint(0)).toHaveLength(0);
  });

  it('lets a click on an open umbrella select its walker and keeps occupied hands free', () => {
    const walker: ResidentState = {
      id: AFTER_HOURS.id,
      resident: AFTER_HOURS.resident,
      home: AFTER_HOURS,
      position: { x: 5.5, y: 5.5 },
      activity: 'stroll',
      moving: true,
      facing: 'se',
      walkPhase: 0,
      greeting: false,
    };
    const p = project(walker.position.x, walker.position.y);
    const click = (minutes: number, person: ResidentState) =>
      cityHit({ x: p.x + 13, y: p.y - 36 }, [], [person], 1, {
        day: rainy,
        minutes,
        zoom: 1,
        night: false,
        hovered: null,
        selected: null,
      });
    expect(click(start + 70, walker)).toEqual({ kind: 'resident', id: walker.id });
    expect(click(0, walker)?.kind).not.toBe('resident');
    expect(click(start + 70, { ...walker, pose: 'read' })?.kind).not.toBe('resident');
  });
});
