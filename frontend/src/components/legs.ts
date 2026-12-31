import type { Segment } from "../api";

/** Merge neighbouring segments of one shelter class, in walking order. */
export function toLegs(segments: Segment[]) {
  const legs: { shelter: string; length: number; verified: boolean }[] = [];
  for (const s of segments) {
    const last = legs[legs.length - 1];
    const verified = s.shelter_confidence === "verified";
    if (last && last.shelter === s.shelter_class) {
      last.length += s.length_m;
      last.verified &&= verified;
    } else {
      legs.push({ shelter: s.shelter_class, length: s.length_m, verified });
    }
  }
  return legs;
}
