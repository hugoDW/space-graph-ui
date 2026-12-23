// =========================================================================
// What lies behind the cards: guides on the canvas and links as SVG lines
// =========================================================================

import { WORLD_H, WORLD_W } from "./data.js";
import { GRID_COL_W, GRID_ROW_H, GRID_START_X, GRID_START_Y, SUNBURST_RINGS, isSpectra, smoothstep } from "./layouts.js";

const ARRIVAL_MS = 395;
const SVG_NS = "http://www.w3.org/2000/svg";
const LABEL_H = 20;
const LINE_GAP = 5; // free space between a line and the tag it belongs to
const LABEL_SPOTS = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82];

export function readThemePalette() {
  const cs = getComputedStyle(document.documentElement);
  const read = (name) => cs.getPropertyValue(name).trim();
  return {
    accent: read("--accent"),
    onAccent: read("--fg-invert"),
    border: read("--border"),
    radius: parseFloat(read("--radius")) || 0,
    fontUi: read("--font-ui"),
  };
}

// The background itself is the flat colour from the stylesheet. Only Orbit and dragging in Grid draw anything here.
export function drawBackgroundAndGuides(ctx, w, h, dpr, state) {
  const { cam, palette, layout, dragNode, dragMoved, dragGridSlot, dragSunburstSnap } = state;
  const { panX, panY, zoom } = cam;
  const dragged = dragNode && dragMoved ? dragNode : null;

  ctx.save();
  ctx.scale(dpr, dpr);

  if (layout === "sunburst") {
    const cx = (WORLD_W / 2) * zoom + panX;
    const cy = (WORLD_H / 2) * zoom + panY;
    const snap = dragged && dragSunburstSnap;
    SUNBURST_RINGS.forEach(([rx, ry], i) => {
      const isTarget = Boolean(snap && !snap.isHub && snap.ring === i + 1);
      ctx.strokeStyle = isTarget ? palette.accent : palette.border;
      ctx.lineWidth = isTarget ? 1.5 : 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * zoom, ry * zoom, 0, 0, Math.PI * 2);
      ctx.stroke();
    });
  } else if (layout === "grid" && dragged && dragGridSlot) {
    const x = (GRID_START_X + dragGridSlot.col * GRID_COL_W) * zoom + panX;
    const y = (GRID_START_Y + dragGridSlot.row * GRID_ROW_H) * zoom + panY;
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x - dragged.curW / 2, y - dragged.curH / 2, dragged.curW, dragged.curH, palette.radius);
    ctx.stroke();
  }

  ctx.restore();
}

export function renderEdges(dom, relPillEls, state, graph, activeId, primaryNode, viewW, viewH, nowMs, audio, panForX) {
  const { nodes, edges, nodeMap } = graph;
  const { palette, fullBlend, dragNode, activeSinceMs, edgeFlashed } = state;
  const inList = isSpectra(state.layout);
  const lit = activeId ? (dragNode ? 1 : smoothstep((primaryNode.att - 0.48) / 0.32)) : 0;
  const arrived = nowMs - activeSinceMs >= ARRIVAL_MS;

  // At rest the map leaves out what a building contains, since the area names already say that. Problem links are coral.
  // Orbit shows only the links of the tag in the middle, and the grid shows none.
  const inMap = state.layout === "constellation";
  const centreId = state.layout === "sunburst" ? state.sunburstCenterId : null;
  const quiet = [];
  const trouble = [];
  const linked = [];
  const problems = [];
  const toLabel = [];

  for (let i = 0; i < edges.length; i++) {
    const [fromId, toId, verb, weight] = edges[i];
    const a = nodeMap.get(fromId);
    const b = nodeMap.get(toId);
    const isOut = activeId === fromId;
    const isLit = lit > 0.02 && (isOut || activeId === toId);

    if (isLit && arrived && !edgeFlashed[i]) {
      edgeFlashed[i] = 1;
      if (isOut) {
        b.surge = 0.95;
        const isAuto = state.tourEnabled && !state.pointerInside && !state.lockedNodeId && !dragNode;
        audio.playCapacitiveArrival(b, panForX(b.sx), isAuto);
      } else {
        b.surge = Math.max(b.surge, 0.55);
      }
    }

    // In the list the linked rows are marked instead. Lines would only run across the text.
    if (inList) continue;
    if (Math.max(a.sx, b.sx) < 0 || Math.min(a.sx, b.sx) > viewW || Math.max(a.sy, b.sy) < 0 || Math.min(a.sy, b.sy) > viewH) continue;

    const isResting = inMap ? a.kind !== "BUILDING" : centreId === fromId || centreId === toId;
    const line = isLit || isResting ? visibleLine(a, b) : null;
    if (!line) continue;
    const [x0, y0, x1, y1] = line;
    const path = `M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`;
    const isProblem = weight < 0;

    if (isResting) (isProblem ? trouble : quiet).push(path);
    if (!isLit) continue;
    (isProblem ? problems : linked).push(path);
    toLabel.push({ i, verb, isOut, isProblem, weight: Math.abs(weight), at: (u) => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u] });
  }

  const calm = 1 - 0.85 * lit;
  syncPath(dom.edgesSvg, "quiet", quiet, centreId ? "var(--border-strong)" : "var(--edge-dim)", 1, calm);
  syncPath(dom.edgesSvg, "trouble", trouble, "var(--tension)", 1, 0.5 * calm);
  syncPath(dom.edgesSvg, "linked", linked, "var(--accent)", 1.5, lit);
  syncPath(dom.edgesSvg, "problems", problems, "var(--tension)", 1.5, lit);

  syncDropHint(dom.edgesSvg, state.dropHint);

  // Labels: problems first, then the strongest links. One that finds no free spot is left out.
  const taken = inMap ? showFreeAreaNames(dom.domainLayer, graph, state.cam, palette.fontUi) : [];
  if (state.dropHint) taken.push(state.dropHint);
  const labelled = new Set();
  toLabel.sort((p, q) => q.isProblem - p.isProblem || q.weight - p.weight);
  for (const l of toLabel) {
    const pill = relPillEls[l.i];
    const w = textWidth(l.verb, "500 11px", palette.fontUi) + 18;
    const box = freeSpot(l.at, w, pill._u, nodes, taken, viewW, viewH);
    if (!box) continue;
    taken.push(box);
    labelled.add(l.i);
    pill._u = box.u;
    syncEdgePill(pill, l.verb, `rel-pill ${l.isProblem ? "is-tension" : l.isOut ? "is-out" : "is-in"}`, box.x, box.y, lit.toFixed(3));
  }
  for (let i = 0; i < relPillEls.length; i++) {
    if (labelled.has(i)) continue;
    relPillEls[i]._u = null;
    relPillEls[i].style.display = "none";
  }

  const edgeOp = (1 - smoothstep((fullBlend - 0.15) / 0.7)).toFixed(3);
  if (dom.edgesSvg._op !== edgeOp) dom.edgesSvg.style.opacity = dom.edgesSvg._op = edgeOp;
  const lblOp = (1 - smoothstep((fullBlend - 0.05) / 0.45)).toFixed(3);
  if (dom.edgeLabelsLayer._op !== lblOp) dom.edgeLabelsLayer.style.opacity = dom.edgeLabelsLayer._op = lblOp;
}

// ---- Links and their labels ----

// The part of a link that shows between its two tags, or null when they stand too close.
function visibleLine(a, b) {
  const dx = b.sx - a.sx;
  const dy = b.sy - a.sy;
  const start = shareInside(a, dx, dy);
  const end = 1 - shareInside(b, dx, dy);
  if ((end - start) * Math.hypot(dx, dy) < 4) return null;
  return [a.sx + dx * start, a.sy + dy * start, a.sx + dx * end, a.sy + dy * end];
}

// How much of the way to the other tag still lies within this one and the gap around it.
function shareInside(n, dx, dy) {
  return 1 / Math.max(Math.abs(dx) / (n.curW / 2 + LINE_GAP), Math.abs(dy) / (n.curH / 2 + LINE_GAP), 1e-6);
}

function syncPath(svg, name, parts, stroke, width, opacity) {
  svg._paths ||= {};
  let el = svg._paths[name];
  if (!el) {
    el = svg._paths[name] = document.createElementNS(SVG_NS, "path");
    el.style.fill = "none";
    el.style.strokeWidth = `${width}px`;
    svg.appendChild(el);
  }
  if (el._stroke !== stroke) el.style.stroke = el._stroke = stroke;
  const d = parts.join("");
  if (el._d !== d) el.setAttribute("d", (el._d = d));
  const op = opacity.toFixed(3);
  if (el._op !== op) el.style.opacity = el._op = op;
}

function syncDropHint(svg, box) {
  if (!svg._hint) {
    const el = (svg._hint = svg.appendChild(document.createElementNS(SVG_NS, "text")));
    el.textContent = "Drop to set as centre";
    // The outline in the background colour keeps links from running through the words.
    el.style.cssText =
      "font: 600 13px var(--font-ui); fill: var(--accent); stroke: var(--canvas-bg); stroke-width: 8px; stroke-linejoin: round; paint-order: stroke; text-anchor: middle; dominant-baseline: central";
  }
  svg._hint.style.display = box ? "" : "none";
  if (!box) return;
  svg._hint.setAttribute("x", box.x);
  svg._hint.setAttribute("y", box.y);
}

// Hides area names that a tag or card has moved on top of, so no half words stick out. Returns the ones still showing.
// The line of text is taller than its letters, so a tag may reach a few pixels into it.
function showFreeAreaNames(layer, graph, cam, fontUi) {
  const boxes = graph.domains.map((d) => ({ x: d.x * cam.zoom + cam.panX, y: d.y * cam.zoom + cam.panY, w: textWidth(d.label, "600 12px", fontUi) + 4, h: 16 }));
  return boxes.filter((box, i) => {
    const isFree = !graph.nodes.some((n) => Math.abs(n.sx - box.x) < (n.curW + box.w) / 2 - 3 && Math.abs(n.sy - box.y) < (n.curH + box.h) / 2 - 4.5);
    const el = layer.children[i];
    if (el._free !== isFree) {
      el.style.transition = "opacity 140ms";
      el.style.opacity = isFree ? 1 : 0;
      el._free = isFree;
    }
    return isFree;
  });
}

const textWidths = new Map();
let measureCtx = null;

function textWidth(text, style, fontUi) {
  const key = `${style} ${text}`;
  if (!textWidths.has(key)) {
    measureCtx ||= document.createElement("canvas").getContext("2d");
    measureCtx.font = `${style} ${fontUi}`;
    textWidths.set(key, Math.ceil(measureCtx.measureText(text).width));
  }
  return textWidths.get(key);
}

// First spot along the link where the label covers no card, no other text and no edge. Keeps its last spot if it can.
function freeSpot(at, w, lastU, nodes, taken, viewW, viewH) {
  for (const u of lastU ? [lastU, ...LABEL_SPOTS] : LABEL_SPOTS) {
    const [x, y] = at(u);
    if (x - w / 2 < 4 || x + w / 2 > viewW - 4 || y - LABEL_H / 2 < 4 || y + LABEL_H / 2 > viewH - 4) continue;
    if (nodes.some((n) => Math.abs(n.sx - x) < (n.curW + w) / 2 + 3 && Math.abs(n.sy - y) < (n.curH + LABEL_H) / 2 + 3)) continue;
    if (taken.some((t) => Math.abs(t.x - x) < (t.w + w) / 2 + 3 && Math.abs(t.y - y) < (t.h + LABEL_H) / 2 + 3)) continue;
    return { x, y, w, h: LABEL_H, u };
  }
  return null;
}

function syncEdgePill(pill, text, cls, lx, ly, opacity) {
  if (pill._txt !== text) pill.textContent = pill._txt = text;
  if (pill._cls !== cls) pill.className = pill._cls = cls;
  pill.style.display = "flex";
  pill.style.left = `${Math.round(lx)}px`;
  pill.style.top = `${Math.round(ly)}px`;
  pill.style.opacity = opacity;
}
