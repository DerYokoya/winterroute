type Coordinate = [number, number];

interface PlaybackSegment {
  coords: Coordinate[];
  length_m: number;
  shelter_class: string;
}

export interface PlaybackStep {
  coords: Coordinate[];
  start: number;
  end: number;
  shelter: string;
  distances: number[];
}

export interface PlaybackRoute {
  name: string;
  minutes: number;
  steps: PlaybackStep[];
}

function distance(a: Coordinate, b: Coordinate): number {
  const radians = Math.PI / 180;
  const lat = (a[1] + b[1]) * radians / 2;
  return Math.hypot((b[0] - a[0]) * Math.cos(lat), b[1] - a[1]) * radians * 6371000;
}

export function buildPlaybackRoute(name: string, value: unknown, origin?: Coordinate): PlaybackRoute | null {
  if (!value || typeof value !== "object" || !("segments" in value)) return null;
  const route = value as { segments: PlaybackSegment[]; total_time_min?: number };
  if (!Array.isArray(route.segments)) return null;
  const segments = route.segments.filter((s) => Array.isArray(s.coords) && s.coords.length >= 2);
  let total = 0;
  let previous = origin;
  const steps = segments.map((segment): PlaybackStep => {
    let coords = [...segment.coords];
    if (previous && distance(previous, coords[0]) > distance(previous, coords[coords.length - 1])) {
      coords = coords.reverse();
    }
    previous = coords[coords.length - 1];
    const distances = [0];
    for (let i = 1; i < coords.length; i++) {
      distances.push(distances[i - 1] + distance(coords[i - 1], coords[i]));
    }
    const measured = distances[distances.length - 1];
    const weight = measured > 0 ? (segment.length_m > 0 ? segment.length_m : measured) : 0;
    const start = total;
    total += weight;
    return { coords, distances, start, end: total, shelter: segment.shelter_class };
  });
  if (!total) return null;
  const minutes = typeof route.total_time_min === "number" && route.total_time_min > 0
    ? route.total_time_min : total / 80;
  return {
    name,
    minutes,
    steps: steps.map((step) => ({ ...step, start: step.start / total, end: step.end / total })),
  };
}

export function samplePlayback(route: PlaybackRoute, minutes: number) {
  const progress = Math.min(1, Math.max(0, minutes / route.minutes));
  let exposed = 0;
  let current = route.steps[0];
  for (const step of route.steps) {
    const multiplier = step.shelter === "indoor" ? 0 : step.shelter === "partial" ? 0.5 : 1;
    exposed += multiplier * Math.max(0, Math.min(progress, step.end) - step.start);
    if (progress >= step.start) current = step;
  }
  const fraction = current.end > current.start
    ? Math.min(1, Math.max(0, (progress - current.start) / (current.end - current.start))) : 1;
  const lengths = current.distances;
  const target = fraction * lengths[lengths.length - 1];
  let index = 1;
  while (index < lengths.length - 1 && lengths[index] < target) index++;
  const span = lengths[index] - lengths[index - 1];
  const ratio = span > 0 ? (target - lengths[index - 1]) / span : 0;
  const a = current.coords[index - 1];
  const b = current.coords[index];
  const position: Coordinate = [a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio];
  return {
    position,
    coords: current.coords,
    shelter: current.shelter,
    exposedMinutes: exposed * route.minutes,
    arrived: progress >= 1,
  };
}

function sliceStep(step: PlaybackStep, from: number, to: number): Coordinate[] {
  const lengths = step.distances;
  const total = lengths[lengths.length - 1];
  const pointAt = (target: number): Coordinate => {
    let i = 1;
    while (i < lengths.length - 1 && lengths[i] < target) i++;
    const span = lengths[i] - lengths[i - 1];
    const fraction = span > 0 ? (target - lengths[i - 1]) / span : 0;
    const a = step.coords[i - 1];
    const b = step.coords[i];
    return [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction];
  };
  const start = from * total;
  const end = to * total;
  return [
    pointAt(start),
    ...step.coords.filter((_, i) => lengths[i] > start && lengths[i] < end),
    pointAt(end),
  ];
}

// Opacity bands work with ordinary GeoJSON lines and preserve separate route edges.
export function playbackTrail(route: PlaybackRoute, minutes: number) {
  const progress = Math.min(1, Math.max(0, minutes / route.minutes));
  const pieces: { coords: Coordinate[]; opacity: number }[] = [];
  if (!progress) return pieces;
  for (const step of route.steps) {
    if (step.end <= step.start) continue;
    for (let band = 0; band < 5; band++) {
      const start = Math.max(step.start, progress * band / 5);
      const end = Math.min(step.end, progress * (band + 1) / 5);
      if (end <= start) continue;
      const span = step.end - step.start;
      pieces.push({
        coords: sliceStep(step, (start - step.start) / span, (end - step.start) / span),
        opacity: 0.12 + band * 0.14,
      });
    }
  }
  return pieces;
}
