// Map signed scores to the visual range only. A missing score has no position.
function position(score) {
  return Number.isFinite(score) ? Math.round((1 + Math.max(-1, Math.min(1, score))) * 500) / 10 : null;
}

export function typePositions(axes = {}) {
  return {
    reaction: position(axes?.reaction_score ?? axes?.yin_yang_score),
    reserve: position(axes?.reserve_score ?? axes?.drive_score),
  };
}
