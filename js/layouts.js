// =========================================================================
// Where things go: the four views, tag placement, list geometry & camera bounds
// =========================================================================

import { TOUR_PATH, WORLD_H, WORLD_W } from "./data.js";

// A thing at rest is a tag. The one in focus opens into a card.
export const TAG_W = 112;
export const TAG_H = 28;
export const CARD_W = 296;
export const CARD_H = 236;
const TAG_GAP = 6;

const TALL_RINGS = [
  [134, 152],
  [198, 266],
  [206, 344],
];
export let SUNBURST_RINGS = TALL_RINGS;

export let [GRID_COLS, GRID_COL_W, GRID_ROW_H, GRID_START_X, GRID_START_Y] = [3, 156, 82, 84, 64];

// Orbit and Grid follow the shape of the world, see setWorldShape in data.js.
export function setLayoutShape(wide) {
  SUNBURST_RINGS = wide ? TALL_RINGS.map(([rx, ry, ...rest]) => [rx * 2.4, ry * 0.8, ...rest]) : TALL_RINGS;
  [GRID_COLS, GRID_COL_W, GRID_ROW_H, GRID_START_X, GRID_START_Y] = wide ? [6, 190, 112, 115, 96] : [3, 156, 82, 84, 64];
}

export const SPECTRA_BASE_H = 20;
export const SPECTRA_GAP = 2;
const LIST_MAX_W = 640;
const LIST_SIDE = 12;
const LIST_PAD = 6;

export const isSpectra = (layout) => layout === "spectra";
export const supportsBasisSort = (layout) => layout === "grid" || layout === "spectra";
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const relZoomOf = (cam, useTarget = false) => (useTarget ? cam.targetZoom : cam.zoom) / Math.max(0.01, cam.baseScale);

export function smoothstep(x) {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
}

// Sort -1 is "Attention": open issues first, then the ones with most links. The others sort by one measure.
export function sortNodes(nodes, activeBasis) {
  const rank = (n) => (activeBasis < 0 ? (n.tension ? 1 : 0) + n.sigma : n.v[activeBasis]);
  return [...nodes].sort((a, b) => rank(b) - rank(a) || b.sigma - a.sigma);
}

export function computeLayoutTargets(state, graph) {
  const { nodes, nodeMap, adjList } = graph;
  const targets = new Map();

  if (state.layout === "constellation") {
    for (const n of nodes) {
      targets.set(n.id, { wx: n.customX, wy: n.customY, listRow: false, deck: n.deck });
    }
    return separate(targets, state);
  }

  if (state.layout === "sunburst") {
    const hops = bfsHops(state.sunburstCenterId, adjList);
    const rings = [[], [], []];
    for (const n of nodes) {
      const h = hops.get(n.id) ?? 3;
      if (h === 0) continue;
      rings[Math.min(2, h - 1)].push(n);
    }

    const cx = WORLD_W / 2;
    const cy = WORLD_H / 2;
    targets.set(state.sunburstCenterId, { wx: cx, wy: cy, listRow: false, ring: 0 });

    const phases = [0, 0.25, 0.5];
    for (let rIdx = 0; rIdx < 3; rIdx++) {
      const arr = rings[rIdx];
      const [rx, ry] = SUNBURST_RINGS[rIdx];
      const len = Math.max(1, arr.length);
      for (let i = 0; i < arr.length; i++) {
        const id = arr[i].id;
        const custom = state.sunburstOrbits.get(id);
        if (custom) {
          const [crx, cry] = SUNBURST_RINGS[custom.ring - 1];
          targets.set(id, {
            wx: cx + Math.cos(custom.angle) * crx,
            wy: cy + Math.sin(custom.angle) * cry,
            listRow: false,
            ring: custom.ring,
          });
        } else {
          const ang = (i / len) * Math.PI * 2 - Math.PI / 2 + phases[rIdx];
          targets.set(id, {
            wx: cx + Math.cos(ang) * rx,
            wy: cy + Math.sin(ang) * ry,
            listRow: false,
            ring: rIdx + 1,
          });
        }
      }
    }
    return separate(targets, state);
  }

  if (state.layout === "grid") {
    const sorted = state.gridCustomOrder
      ? state.gridCustomOrder.map((id) => nodeMap.get(id))
      : sortNodes(nodes, state.activeBasis);
    for (let i = 0; i < sorted.length; i++) {
      const col = i % GRID_COLS;
      const row = Math.floor(i / GRID_COLS);
      targets.set(sorted[i].id, {
        wx: GRID_START_X + col * GRID_COL_W,
        wy: GRID_START_Y + row * GRID_ROW_H,
        listRow: false,
        col,
        row,
        rank: i,
      });
    }
    return targets;
  }

  // List: one column with a fixed total height, where the open row takes the room the others give up
  const sorted = state.spectraCustomOrder
    ? state.spectraCustomOrder.map((id) => nodeMap.get(id))
    : sortNodes(nodes, state.activeBasis);
  for (let i = 0; i < sorted.length; i++) {
    targets.set(sorted[i].id, {
      wx: WORLD_W / 2,
      wy: 44 + i * 27.5,
      listRow: true,
      rank: i,
    });
  }
  return targets;
}

// Height the rows share beyond their closed size. The open row takes it from the others,
// so the list keeps its total height and the pointer its place.
function listBudget(relZoom, viewH, nodeCount) {
  const closed = nodeCount * SPECTRA_BASE_H + (nodeCount - 1) * SPECTRA_GAP;
  const base = clamp(Math.round(viewH - closed - LIST_PAD * 2), 156, CARD_H - SPECTRA_BASE_H);
  if (relZoom <= 1.0) {
    const tOut = clamp01((relZoom - 0.65) / 0.35);
    return base * (0.28 + 0.72 * tOut);
  }
  return Math.min(Math.max(base + 260, viewH - SPECTRA_BASE_H), base + (relZoom - 1.0) * 240);
}

export function getListBox(viewW, viewH, relZoom, panY, nodeCount) {
  const cardW = Math.round(Math.min(LIST_MAX_W, viewW - LIST_SIDE * 2));
  const cardLeft = Math.round((viewW - cardW) / 2);
  const budget = listBudget(relZoom, viewH, nodeCount);
  const totalH = nodeCount * SPECTRA_BASE_H + (nodeCount - 1) * SPECTRA_GAP + budget;
  const centeredTop = (viewH - totalH) / 2;
  const listTop = centeredTop + panY;
  return { cardW, cardLeft, cardRight: cardLeft + cardW, colCenterX: cardLeft + cardW / 2, budget, totalH, centeredTop, listTop, listBottom: listTop + totalH };
}

export function getContentWorldBounds(targets) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const t of targets.values()) {
    if (t.wx < minX) minX = t.wx;
    if (t.wx > maxX) maxX = t.wx;
    if (t.wy < minY) minY = t.wy;
    if (t.wy > maxY) maxY = t.wy;
  }
  minX -= TAG_W / 2 + 15;
  maxX += TAG_W / 2 + 15;
  minY -= TAG_H / 2 + 23;
  maxY += TAG_H / 2 + 23;
  return { minX, maxX, minY, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, w: maxX - minX, h: maxY - minY };
}

export function computeBoundedPan(panX, panY, z, baseScale, layout, viewW, viewH, bounds, nodeCount, listT = 0) {
  const relZ = z / Math.max(0.01, baseScale);
  const pad = 22;

  if (isSpectra(layout)) {
    const maxOffY = Math.max(0, getListBox(viewW, viewH, relZ, 0, nodeCount).totalH - (viewH - LIST_PAD * 2)) / 2;
    const outY = relZ <= 1.03 ? maxOffY * (1 - 2 * listT) : clamp(panY, -maxOffY, maxOffY);
    return { panX: 0, panY: outY, idealX: 0, idealY: 0 };
  }

  const contentW = bounds.w * z;
  const contentH = bounds.h * z;
  const idealX = viewW / 2 - bounds.cx * z;
  const idealY = viewH / 2 - bounds.cy * z;

  const outX = relZ <= 1.03 || contentW <= viewW - pad * 2 ? idealX : clamp(panX, viewW - pad - bounds.maxX * z, pad - bounds.minX * z);

  const outY = relZ <= 1.03 || contentH <= viewH - pad * 2 ? idealY : clamp(panY, viewH - pad - bounds.maxY * z, pad - bounds.minY * z);

  return { panX: outX, panY: outY, idealX, idealY };
}

export function clampCardToViewport(tx, ty, w, h, padL, padR, padT, padB) {
  const cx = w >= padR - padL ? (padL + padR) / 2 : clamp(tx, padL + w / 2, padR - w / 2);
  const cy = h >= padB - padT ? (padT + padB) / 2 : clamp(ty, padT + h / 2, padB - h / 2);
  return [cx, cy];
}

export function sampleTour(nowMs, targets, cam, nodeCount, listBox = null) {
  const len = TOUR_PATH.length;
  const raw = (nowMs / 2900) % len;
  const i = Math.floor(raw);
  const j = (i + 1) % len;
  const f = raw - i;
  let u = 0;
  if (f > 0.5) {
    const g = (f - 0.5) / 0.5;
    u = g * g * g * (g * (g * 6 - 15) + 10);
  }
  const a = targets.get(TOUR_PATH[i]);
  const b = targets.get(TOUR_PATH[j]);
  if (listBox) {
    const fracA = (a.rank + 0.5) / nodeCount;
    const fracB = (b.rank + 0.5) / nodeCount;
    return { x: listBox.colCenterX, y: listBox.listTop + (fracA * (1 - u) + fracB * u) * listBox.totalH };
  }
  return {
    x: (a.wx * (1 - u) + b.wx * u) * cam.zoom + cam.panX,
    y: (a.wy * (1 - u) + b.wy * u) * cam.zoom + cam.panY,
  };
}

// ---- Low-level Helpers ----

// Moves tags that would cover each other at rest just far enough apart. Depends on the view only, never on the pointer.
function separate(targets, { cam, dragNode, dragMoved }) {
  const scale = Math.max(0.01, cam.baseScale);
  const needX = (TAG_W + TAG_GAP) / scale;
  const needY = (TAG_H + TAG_GAP) / scale;
  const edge = (TAG_W / 2 - 12) / scale;
  const spots = [...targets].filter(([id]) => !(dragMoved && dragNode?.id === id)).map(([, t]) => t);
  const keepInside = () => spots.forEach((t) => (t.wx = clamp(t.wx, edge, WORLD_W - edge)));
  keepInside();
  for (let pass = 0, moved = true; moved && pass < 30; pass++) {
    moved = false;
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        const [a, b] = [spots[i], spots[j]];
        const ox = needX - Math.abs(b.wx - a.wx);
        const oy = needY - Math.abs(b.wy - a.wy);
        if (ox <= 0.5 || oy <= 0.5) continue;
        moved = true;
        if (ox < oy) {
          const half = ((b.wx < a.wx ? -1 : 1) * ox) / 2;
          a.wx -= half;
          b.wx += half;
        } else {
          const half = ((b.wy < a.wy ? -1 : 1) * oy) / 2;
          a.wy -= half;
          b.wy += half;
        }
      }
    }
    keepInside();
  }
  return targets;
}


function bfsHops(startId, adjList) {
  const dist = new Map([[startId, 0]]);
  const q = [startId];
  while (q.length) {
    const cur = q.shift();
    const d = dist.get(cur);
    for (const nxt of adjList.get(cur) || []) {
      if (!dist.has(nxt)) {
        dist.set(nxt, d + 1);
        q.push(nxt);
      }
    }
  }
  return dist;
}
