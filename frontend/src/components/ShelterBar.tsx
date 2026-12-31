import { SHELTER_COLORS, SHELTER_LABELS, type Segment } from "../api";
import { toLegs } from "./legs";

/** The walk drawn start to finish. `scale` is the longest route, so bars compare. */
export function ShelterBar({ segments, scale }: { segments: Segment[]; scale: number }) {
  const legs = toLegs(segments);
  const total = legs.reduce((sum, l) => sum + l.length, 0);
  const summary = Object.keys(SHELTER_LABELS)
    .map((key) => [key, legs.filter((l) => l.shelter === key).reduce((n, l) => n + l.length, 0)] as const)
    .filter(([, m]) => m > 0)
    .map(([key, m]) => `${SHELTER_LABELS[key]} ${Math.round(m)} metres`)
    .join(", ");
  return (
    <span className="bar" style={{ width: `${(total / scale) * 100}%` }} role="img" aria-label={summary}>
      {legs.map((leg, i) => (
        <span
          key={i}
          className={`bar__leg bar__leg--${leg.shelter}`}
          style={{ flexGrow: leg.length, backgroundColor: SHELTER_COLORS[leg.shelter] }}
        />
      ))}
    </span>
  );
}
