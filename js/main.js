// =========================================================================
// Space Graph: Main Loop
// =========================================================================

import { HeliosAudioEngine } from "./audio.js";
import { mountScene, syncBasisHighlights } from "./cards.js";
import { initControls } from "./controls.js";
import { LAYOUT_NAMES, createGraphData } from "./data.js";
import { createGestureController } from "./gesture.js";
import { createInteractionController } from "./interaction.js";
import { computeLayoutTargets, getContentWorldBounds, isSpectra, relZoomOf, smoothstep } from "./layouts.js";
import { stepPhysics } from "./physics.js";
import { drawBackgroundAndGuides, readThemePalette, renderEdges } from "./renderer.js";
import { drawReticle } from "./reticle.js";

const dom = collectDom();
const bgCtx = dom.bgCanvas.getContext("2d", { alpha: true });
const retCtx = dom.retCanvas.getContext("2d", { alpha: true });

const graph = createGraphData();
const state = createInitialState(graph.edges.length);

let controls = null;
const audio = new HeliosAudioEngine({ onStateChange: () => controls?.syncAudioUI() });

let interaction = null;
const scene = mountScene(dom, graph, {
  exitFullPanel: () => interaction.exitFullPanel(),
  jumpToFullNode: (id) => interaction.jumpToFullNode(id),
});

function syncAllUi() {
  controls?.syncLayoutButtons();
  controls?.syncTourUI();
  syncBasisHighlights(dom, state, graph, scene.nodeEls);
}

interaction = createInteractionController({ state, dom, scene, graph, audio, onUiSync: syncAllUi });

const gesture = createGestureController({
  videoEl: dom.camBg,
  viewportEl: dom.viewport,
  state,
  interaction,
  audio,
  onTelemetry: () => controls?.syncGestureUI(),
});

controls = initControls({
  state,
  dom,
  interaction,
  gesture,
  audio,
  onThemeChange: (name) => {
    state.palette = readThemePalette();
    audio.setTheme(name, true);
  },
  onUiSync: syncAllUi,
});

// ---- Main Animation Frame Loop ----

let lastMs = 0;

function frame(nowMs) {
  const dt = Math.min(0.04, (nowMs - (lastMs || nowMs)) / 1000);
  lastMs = nowMs;

  const { width: viewW, height: viewH } = interaction.syncViewRect();
  const dpr = window.devicePixelRatio || 1;
  const targetW = Math.max(1, Math.round(viewW * dpr));
  const targetH = Math.max(1, Math.round(viewH * dpr));

  if (dom.bgCanvas.width !== targetW || dom.bgCanvas.height !== targetH) {
    dom.bgCanvas.width = dom.retCanvas.width = targetW;
    dom.bgCanvas.height = dom.retCanvas.height = targetH;
  }

  gesture.step(nowMs);

  const targets = computeLayoutTargets(state, graph);
  const contentBounds = getContentWorldBounds(targets);
  const { relZoom, listRails, primaryNode, growProgress, sizeBlend, centerBlend } = stepPhysics({
    dt,
    nowMs,
    viewW,
    viewH,
    targets,
    contentBounds,
    state,
    graph,
    interaction,
    audio,
  });

  if (state.dragNode && state.dragMoved) interaction.syncActiveDrag();

  const activeId = (state.dragNode && state.dragMoved ? state.dragNode.id : null) || (primaryNode && primaryNode.att > 0.48 ? primaryNode.id : null);
  if (activeId) interaction.triggerActivationWave(activeId, nowMs);
  else if (!primaryNode || primaryNode.att < 0.2) state.lastActiveId = null;

  bgCtx.setTransform(1, 0, 0, 1, 0, 0);
  bgCtx.clearRect(0, 0, targetW, targetH);
  drawBackgroundAndGuides(bgCtx, targetW, targetH, dpr, state);

  const showDomains = state.layout === "constellation";
  for (const d of graph.domains) {
    const el = scene.domainEls.get(d.id);
    el.style.display = showDomains ? "flex" : "none";
    if (showDomains) {
      el.style.left = `${Math.round(d.x * state.cam.zoom + state.cam.panX)}px`;
      el.style.top = `${Math.round(d.y * state.cam.zoom + state.cam.panY)}px`;
    }
  }

  renderEdges(dom, scene.relPillEls, state, graph, activeId, primaryNode, viewW, viewH, nowMs, audio, interaction.panForX);

  syncCardDom(activeId, viewW, viewH, growProgress, sizeBlend, centerBlend, nowMs);

  drawReticle(retCtx, targetW, targetH, dpr, state);
  syncStatusBar(primaryNode);
  controls.syncZoomUI(relZoomOf(state.cam, true));

  requestAnimationFrame(frame);
}

function syncCardDom(activeId, viewW, viewH, growProgress, sizeBlend, centerBlend, nowMs) {
  const inSpectra = isSpectra(state.layout);
  const activeNbrs = activeId ? graph.neighbors.get(activeId) : null;
  const bgNodeOpacity = 1 - smoothstep((state.fullBlend - 0.12) / 0.65);

  for (const n of graph.nodes) {
    const el = scene.nodeEls.get(n.id);
    const isImmersing = state.immersionNodeId === n.id && growProgress > 0.001;
    const w = Math.round(n.curW);
    const h = Math.round(n.curH);
    const x = Math.round(n.sx - w / 2);
    const y = Math.round(n.sy - h / 2);

    if (!isImmersing && (bgNodeOpacity < 0.02 || x + w < -50 || x > viewW + 50 || y + h < -50 || y > viewH + 50)) {
      if (el._vis !== false) {
        el.style.display = "none";
        el._vis = false;
      }
      continue;
    }

    if (el._vis !== true) {
      el.style.display = "block";
      el._vis = true;
    }

    const geoKey = `${x},${y},${w},${h}`;
    if (el._geo !== geoKey) {
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      if (el._w !== w) el.style.width = `${(el._w = w)}px`;
      if (el._h !== h) el.style.height = `${(el._h = h)}px`;
      el._geo = geoKey;
    }

    const depthFade = inSpectra && !isImmersing && n.listDepthT ? 0.92 : 1;
    const opStr = isImmersing ? "1" : (bgNodeOpacity * depthFade).toFixed(3);
    if (el._op !== opStr) el.style.opacity = el._op = opStr;

    const peStr = !isImmersing && state.fullBlend > 0.35 ? "none" : "auto";
    if (el._pe !== peStr) el.style.pointerEvents = el._pe = peStr;

    const zSortBoost = n.sortVel && n.sortVel < -4 ? 14 : 0;
    const zStr = isImmersing ? "109" : state.dragNode === n && state.dragMoved ? "108" : n.isBlooming ? "96" : String(Math.round(10 + n.att * 82 + zSortBoost));
    if (el._z !== zStr) el.style.zIndex = el._z = zStr;



    const isPrim = n.id === activeId || isImmersing;
    if (el._prim !== isPrim) el.classList.toggle("is-primary", (el._prim = isPrim));
    const isNbr = Boolean(activeNbrs && activeNbrs.has(n.id));
    if (el._nbr !== isNbr) el.classList.toggle("is-neighbor", (el._nbr = isNbr));
    const isBloom = Boolean(n.isBlooming);
    if (el._bloom !== isBloom) el.classList.toggle("is-bloom", (el._bloom = isBloom));
    const isFull = isImmersing && (inSpectra ? centerBlend > 0.92 : sizeBlend > 0.92);
    if (el._full !== isFull) el.classList.toggle("is-fullscreen-panel", (el._full = isFull));

  }
}

const openIssues = graph.nodes.filter((n) => n.tension).length;
const REST_HTML = `<b>${openIssues} of ${graph.nodes.length} need attention</b>`;

function describePlace(n) {
  const kind = n.kind[0] + n.kind.slice(1).toLowerCase();
  const place = graph.domains[n.deck]?.label;
  return kind === "Building" || !place ? kind : `${kind} in ${place}`;
}

function syncStatusBar(primaryNode) {
  const viewName = LAYOUT_NAMES[state.layout];
  if (dom.hudView._txt !== viewName) dom.hudView.textContent = dom.hudView._txt = viewName;

  const n = (state.dragNode && state.dragMoved ? state.dragNode : null) || (primaryNode && primaryNode.att > 0.42 ? primaryNode : null);
  const html = n ? `<b>${n.title}</b>${n.tension ? "<em>Needs attention</em>" : ""}<span>${describePlace(n)}</span>` : REST_HTML;
  if (dom.focusLine._html !== html) dom.focusLine.innerHTML = dom.focusLine._html = html;
}

// ---- Boot ----

syncAllUi();
controls.syncAudioUI();
controls.syncGestureUI();
new ResizeObserver(() => interaction.fitWorld(true)).observe(dom.viewport);
interaction.fitWorld(true);
requestAnimationFrame(frame);

// ---- State & DOM Factories ----

function createInitialState(edgeCount) {
  return {
    layout: "constellation",
    activeBasis: -1,
    sunburstCenterId: "BMS-1",
    lensRadius: 162,
    attSpeed: 17,
    tourEnabled: false,

    view: { left: 0, top: 0, width: 480, height: 780 },
    cam: { panX: 0, panY: 0, zoom: 1, baseScale: 1, targetZoom: 1, targetPanX: 0, targetPanY: 0 },
    lens: { x: 240, y: 320, tx: 240, ty: 320, strength: 0, targetStrength: 0 },
    zoomPivot: { x: 240, y: 320 },
    palette: readThemePalette(),

    pointerInside: false,
    pointerSource: null,
    activePressSource: null,
    panning: false,
    panLast: { x: 0, y: 0 },
    spaceHeld: false,
    spaceUsedForPan: false,

    lockedNodeId: null,
    listActiveId: null,
    immersionNodeId: null,
    hoveredNodeId: null,
    zoomFocusId: null,
    zoomFocusUntil: 0,
    zoomPtr: { x: 0, y: 0 },
    fullBlend: 0,
    wasImmersed: false,

    lastActiveId: null,
    activeSinceMs: 0,
    edgeFlashed: new Uint8Array(edgeCount),

    prevFluidRank: -1,
    layoutChangedMs: 0,
    basisChangedMs: 0,

    dragNode: null,
    dragStartPtr: { x: 0, y: 0 },
    dragOffset: { x: 0, y: 0 },
    dragMoved: false,
    gridCustomOrder: null,
    spectraCustomOrder: null,
    sunburstOrbits: new Map(),
    dragGridSlot: null,
    dragSpectraSlot: -1,
    dragSunburstSnap: null,

    gesture: {
      running: false,
      zoomSide: "left",
      skeletonVisible: false,
      maxZoom: 5.2,
      pinchDown: 0.5,
      smoothing: 3.0,
      status: "Standby",
      error: null,
      fps: 0,
      latencyMs: 0,
      handPresent: false,
      zoomHand: {
        present: false,
        x: 160,
        y: 320,
        tipThumb: { x: 145, y: 330 },
        tipIndex: { x: 175, y: 310 },
        committedOpen: 0,
        zoomDir: 0,
        targetNodeId: null,
      },
      actHand: {
        present: false,
        x: 320,
        y: 320,
        pinched: false,
        pinchRatio: 1.2,
      },
      projectedHands: [],
    },
  };
}

function collectDom() {
  const byId = (id) => document.getElementById(id);
  return {
    viewport: byId("viewport"),
    camBg: byId("cam-bg"),
    bgCanvas: byId("bg-canvas"),
    retCanvas: byId("reticle-canvas"),
    domainLayer: byId("domain-layer"),
    edgesSvg: byId("edges-svg"),
    edgeLabelsLayer: byId("edge-labels-layer"),
    nodesLayer: byId("nodes-layer"),

    hudView: byId("hud-view"),
    hudMenuPill: byId("hud-menu-pill"),
    focusLine: byId("focus-line"),
    hudGesturePill: byId("hud-gesture-pill"),
    hudAudioPill: byId("hud-audio-pill"),

    railBackdrop: byId("rail-backdrop"),
    resetBtn: byId("reset-btn"),
    cleanBtn: byId("clean-btn"),
    fullBtn: byId("full-btn"),
    fullIcon: byId("full-icon"),

    layoutBtns: [...document.querySelectorAll("[data-layout]")],
    basisGroup: byId("basis-group"),
    basisHint: byId("basis-hint"),
    basisBtns: [...document.querySelectorAll("[data-basis]")],
    themeBtns: [...document.querySelectorAll("[data-theme-set]")],

    audioToggle: byId("audio-toggle"),
    audioIcon: byId("audio-icon"),
    audioLabel: byId("audio-label"),
    volSlider: byId("vol-slider"),
    packBtns: [...document.querySelectorAll("[data-sound-pack]")],

    tourToggle: byId("tour-toggle"),
    tourIcon: byId("tour-icon"),
    tourLabel: byId("tour-label"),
    gestureToggle: byId("gesture-toggle"),
    gestureIcon: byId("gesture-icon"),
    gestureLabel: byId("gesture-label"),
    gestureNote: byId("gesture-note"),
    gestureConfig: byId("gesture-config"),
    gestureSwap: byId("gesture-swap"),
    gestureSkeleton: byId("gesture-skeleton"),
    camDimSlider: byId("cam-dim-slider"),
    zoomSlider: byId("zoom-slider"),
    radSlider: byId("rad-slider"),
    dampSlider: byId("damp-slider"),
  };
}
