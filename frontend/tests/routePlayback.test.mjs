import test from "node:test";
import assert from "node:assert/strict";
import { buildPlaybackRoute, playbackTrail, samplePlayback } from "../src/components/routePlayback.ts";

const route = {
  total_time_min: 10,
  segments: [
    { coords: [[0.001, 0], [0, 0]], length_m: 100, shelter_class: "exposed" },
    { coords: [[0.002, 0], [0.001, 0]], length_m: 100, shelter_class: "partial" },
    { coords: [[0.002, 0], [0.003, 0]], length_m: 200, shelter_class: "indoor" },
  ],
};

test("orients segments and accumulates equivalent exposure", () => {
  const playback = buildPlaybackRoute("fastest", route, [0, 0]);
  assert.ok(playback);
  assert.deepEqual(samplePlayback(playback, 0).position, [0, 0]);
  const halfway = samplePlayback(playback, 5);
  assert.deepEqual(halfway.position, [0.002, 0]);
  assert.equal(halfway.exposedMinutes, 3.75);
  const end = samplePlayback(playback, 20);
  assert.equal(end.arrived, true);
  assert.deepEqual(end.position, [0.003, 0]);
  assert.equal(end.exposedMinutes, 3.75);
});

test("ignores empty routes and treats unknown shelter conservatively", () => {
  assert.equal(buildPlaybackRoute("fastest", { segments: [] }), null);
  const playback = buildPlaybackRoute("balanced", {
    total_time_min: 4,
    segments: [{ coords: [[0, 0], [1, 0]], length_m: 100, shelter_class: "unknown" }],
  });
  assert.ok(playback);
  assert.equal(samplePlayback(playback, 2).exposedMinutes, 2);
});

test("trails stop at the traveler and brighten toward the front", () => {
  const playback = buildPlaybackRoute("fastest", route, [0, 0]);
  assert.ok(playback);
  assert.deepEqual(playbackTrail(playback, 0), []);
  const trail = playbackTrail(playback, 5);
  assert.ok(trail.length > 1);
  assert.ok(trail[0].opacity < trail[trail.length - 1].opacity);
  const end = trail[trail.length - 1].coords.at(-1);
  assert.deepEqual(end, samplePlayback(playback, 5).position);
});
