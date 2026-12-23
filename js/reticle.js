// =========================================================================
// Hand pointers. A mouse has its own cursor, so nothing is drawn for it.
// =========================================================================

import { clamp01 } from "./layouts.js";

const HAND_BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

const RING_OPEN = 14;
const RING_CLOSED = 9;
let hasInk = false;

export function drawReticle(ctx, w, h, dpr, state) {
  if (hasInk) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    hasInk = false;
  }

  const { gesture, palette } = state;
  if (!gesture.running) return;
  const { zoomHand, actHand } = gesture;
  hasInk = true;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineCap = "round";
  ctx.strokeStyle = palette.accent;

  if (gesture.skeletonVisible) {
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.5;
    for (const { pts } of gesture.projectedHands) drawLines(ctx, HAND_BONES.map(([a, b]) => [pts[a], pts[b]]));
    ctx.globalAlpha = 1;
  }

  if (zoomHand.present) {
    ctx.lineWidth = 1.5;
    drawLines(ctx, [[zoomHand.tipThumb, zoomHand.tipIndex]]);
    drawHand(ctx, palette, zoomHand.x, zoomHand.y, 0);
  }
  if (actHand.present) {
    const closed = actHand.pinched ? 1 : 0.9 * clamp01((1.15 - actHand.pinchRatio) / Math.max(0.2, 1.15 - gesture.pinchDown));
    drawHand(ctx, palette, actHand.x, actHand.y, closed);
  }
}

// A ring with a dot. The ring tightens as the fingers close and fills when they pinch.
function drawHand(ctx, palette, x, y, closed) {
  const pinched = closed >= 1;
  ctx.lineWidth = 2;
  ctx.strokeStyle = ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.arc(x, y, RING_OPEN - (RING_OPEN - RING_CLOSED) * closed, 0, Math.PI * 2);
  if (pinched) ctx.fill();
  else ctx.stroke();

  ctx.fillStyle = pinched ? palette.onAccent : palette.accent;
  ctx.beginPath();
  ctx.arc(x, y, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawLines(ctx, pairs) {
  ctx.beginPath();
  for (const [a, b] of pairs) {
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();
}
