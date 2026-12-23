// =========================================================================
// Side Panel, Status Bar Buttons & Keyboard Shortcuts
// =========================================================================

import { LAYOUTS } from "./data.js";
import { clamp, supportsBasisSort } from "./layouts.js";

const MIN_ZOOM = 0.65;
const ZOOM_SLIDER_MAX = 300;
const SLIDER_TICKS = 8;

export function initControls({ state, dom, interaction, gesture, audio, onThemeChange, onUiSync }) {
  const sliderToZoom = (v) => MIN_ZOOM * Math.pow(2, v / 100);
  const zoomToSlider = (relZoom) => clamp(Math.round(Math.log2(Math.max(MIN_ZOOM, relZoom) / MIN_ZOOM) * 100), 0, ZOOM_SLIDER_MAX);

  function syncZoomUI(relZoom) {
    const v = zoomToSlider(relZoom);
    if (dom.zoomSlider._v === v) return;
    dom.zoomSlider._v = v;
    dom.zoomSlider.value = String(v);
    paintSlider(dom.zoomSlider);
  }

  // Browsers keep sound off until the first click or key press, so "on" means it can really be heard.
  const isSoundLive = () => Boolean(audio.enabled && audio.unlocked && audio.ctx && audio.ctx.state === "running");

  function syncAudioUI() {
    const live = isSoundLive();
    const label = live ? "Sound on" : "Sound off";
    setPressed(dom.audioToggle, live);
    setText(dom.audioIcon, live ? "volume_up" : "volume_off");
    setText(dom.audioLabel, label);
    setText(dom.hudAudioPill, label);
    dom.packBtns.forEach((b) => setPressed(b, b.dataset.soundPack === audio.pack));
  }

  function syncTourUI() {
    setPressed(dom.tourToggle, state.tourEnabled);
    setText(dom.tourIcon, state.tourEnabled ? "pause" : "play_arrow");
    setText(dom.tourLabel, state.tourEnabled ? "Auto tour on" : "Auto tour");
  }

  function syncLayoutButtons() {
    dom.layoutBtns.forEach((b) => setPressed(b, b.dataset.layout === state.layout));
    dom.basisGroup.hidden = !supportsBasisSort(state.layout);
  }

  function syncGestureUI() {
    const g = state.gesture;
    const zoomsWithLeft = g.zoomSide === "left";

    setPressed(dom.gestureToggle, g.running);
    setText(dom.gestureIcon, g.running ? "front_hand" : "pan_tool");
    setText(dom.gestureLabel, g.running ? "Hand tracking on" : "Hand tracking");
    dom.hudGesturePill.hidden = !g.running;
    dom.gestureConfig.hidden = !g.running;
    setPressed(dom.gestureSwap, !zoomsWithLeft);
    setPressed(dom.gestureSkeleton, g.skeletonVisible);

    let note = "";
    if (g.error) note = `Could not start hand tracking. ${g.error}`;
    else if (g.running) note = `Spread thumb and finger on your ${zoomsWithLeft ? "left" : "right"} hand to zoom. Pinch with your ${zoomsWithLeft ? "right" : "left"} hand to click or drag.`;
    else if (g.status !== "Standby") note = g.status;
    dom.gestureNote.hidden = !note;
    dom.gestureNote.classList.toggle("is-error", Boolean(g.error));
    setText(dom.gestureNote, note);
  }

  function setTheme(name) {
    document.documentElement.dataset.theme = name;
    dom.themeBtns.forEach((b) => setPressed(b, b.dataset.themeSet === name));
    onThemeChange(name);
  }

  // ---- Panel: beside the stage on wide screens, a drawer on narrow ones ----

  const narrowMq = window.matchMedia("(max-width: 820px)");
  const isDrawerOpen = () => document.body.classList.contains("is-mobile-rail-open");
  const isFullWindow = () => document.body.classList.contains("is-fullscreen");

  function syncMenuPill() {
    const panelShown = narrowMq.matches ? isDrawerOpen() : !document.body.classList.contains("is-clean");
    dom.hudMenuPill.setAttribute("aria-expanded", String(panelShown));
  }

  function setDrawerOpen(on) {
    const open = Boolean(on && narrowMq.matches);
    document.body.classList.toggle("is-mobile-rail-open", open);
    dom.railBackdrop.hidden = !open;
    syncMenuPill();
  }

  function togglePanel() {
    if (narrowMq.matches) {
      setDrawerOpen(!isDrawerOpen());
    } else {
      document.body.classList.toggle("is-clean");
      syncMenuPill();
      if (isFullWindow()) requestAnimationFrame(() => interaction.fitWorld(false));
    }
    audio.playUiTick(narrowMq.matches ? isDrawerOpen() : !document.body.classList.contains("is-clean"));
  }

  function setFullWindow(on) {
    document.body.classList.toggle("is-fullscreen", on);
    const label = on ? "Leave full window" : "Fill the window";
    setPressed(dom.fullBtn, on);
    dom.fullBtn.title = `${label} (F)`;
    dom.fullBtn.setAttribute("aria-label", label);
    setText(dom.fullIcon, on ? "close_fullscreen" : "open_in_full");
    requestAnimationFrame(() => interaction.fitWorld(false));
  }

  function toggleFullWindow() {
    setFullWindow(!isFullWindow());
    audio.playUiTick(isFullWindow());
  }

  // On a computer the app starts as a full window.
  if (!narrowMq.matches) setFullWindow(true);

  function toggleAudio() {
    if (!audio.enabled) {
      audio.setEnabled(true);
      audio.playUiTick(true);
    } else if (!isSoundLive()) {
      audio.ensureReady(true);
      setTimeout(() => audio.playPackPreview(), 30);
    } else {
      audio.setEnabled(false);
    }
  }

  function toggleTour() {
    state.tourEnabled = !state.tourEnabled;
    if (state.tourEnabled) state.lockedNodeId = null;
  }

  // ---- First-Gesture Silent Audio Unlock (Desktop + iOS Safari / Android Chrome) ----
  const unlockAudio = (e) => {
    if (e.key === "m" || e.target?.closest?.("#audio-toggle, #hud-audio-pill")) return; // these switch the sound themselves
    if (audio.enabled && (!audio.ctx || audio.ctx.state !== "running")) audio.ensureReady(true);
  };
  for (const type of ["pointerdown", "pointerup", "touchend", "keydown", "wheel"]) {
    window.addEventListener(type, unlockAudio, { capture: true, passive: true });
  }

  // ---- Buttons ----
  dom.layoutBtns.forEach((b) => b.addEventListener("click", () => interaction.setLayout(b.dataset.layout, true, true)));
  dom.basisBtns.forEach((b) => b.addEventListener("click", () => interaction.setBasis(parseInt(b.dataset.basis, 10))));
  dom.themeBtns.forEach((b) => b.addEventListener("click", () => setTheme(b.dataset.themeSet)));
  dom.packBtns.forEach((b) => b.addEventListener("click", () => audio.setPack(b.dataset.soundPack, true)));
  dom.audioToggle.addEventListener("click", toggleAudio);
  dom.hudAudioPill.addEventListener("click", toggleAudio);

  dom.tourToggle.addEventListener("click", () => {
    toggleTour();
    audio.playUiTick(state.tourEnabled);
    syncTourUI();
  });

  dom.gestureToggle.addEventListener("click", () => gesture.toggle());
  dom.hudGesturePill.addEventListener("click", () => gesture.toggle());
  dom.gestureSwap.addEventListener("click", () => {
    audio.playUiTick(true);
    gesture.swapHands();
  });
  dom.gestureSkeleton.addEventListener("click", () => {
    state.gesture.skeletonVisible = !state.gesture.skeletonVisible;
    audio.playUiTick(state.gesture.skeletonVisible);
    syncGestureUI();
  });

  dom.resetBtn.addEventListener("click", () => interaction.resetScene());
  dom.cleanBtn.addEventListener("click", togglePanel);
  dom.hudMenuPill.addEventListener("click", togglePanel);
  dom.railBackdrop.addEventListener("click", togglePanel);
  dom.fullBtn.addEventListener("click", toggleFullWindow);
  narrowMq.addEventListener("change", () => setDrawerOpen(false));

  // ---- Sliders ----
  bindSlider(dom.zoomSlider, (v) => interaction.zoomToMultiplier(sliderToZoom(v)));
  bindSlider(dom.volSlider, (v) => audio.setVolume(v / 100), audio);
  bindSlider(dom.radSlider, (v) => (state.lensRadius = v), audio);
  bindSlider(dom.dampSlider, (v) => (state.attSpeed = v), audio);
  bindSlider(dom.camDimSlider, (v) => document.documentElement.style.setProperty("--cam-opacity", (v / 100).toFixed(2)), audio);

  // ---- Keyboard Shortcuts ----
  window.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "1") setTheme("rex");
    else if (k === "2") setTheme("rex-light");
    else if (k === "4") audio.setPack("thock", true);
    else if (k === "5") audio.setPack("cream", true);
    else if (k === "6") audio.setPack("clack", true);
    else if (k === "p") audio.cyclePack(true);
    else if (k === "v") {
      const nxt = LAYOUTS[(LAYOUTS.indexOf(state.layout) + 1) % LAYOUTS.length];
      interaction.setLayout(nxt, true, true);
    } else if (k === "s") {
      if (supportsBasisSort(state.layout)) interaction.setBasis(state.activeBasis >= 4 ? -1 : state.activeBasis + 1);
    } else if (k === "m") {
      toggleAudio();
    } else if (e.code === "Space" || e.key === " ") {
      e.preventDefault();
      if (e.repeat || state.spaceHeld) return;
      state.spaceHeld = true;
      state.spaceUsedForPan = false;
      dom.viewport.classList.add("is-space-pan");
      audio.playSpacePan(true);
    } else if (k === "r") {
      interaction.resetScene();
    } else if (k === "h") {
      togglePanel();
    } else if (k === "f") {
      toggleFullWindow();
    } else if (e.key === "Escape") {
      if (isDrawerOpen()) setDrawerOpen(false);
      else if (state.fullBlend > 0.25 || state.immersionNodeId) interaction.exitFullPanel();
      else state.lockedNodeId = null;
    }
  });

  window.addEventListener("keyup", (e) => {
    if ((e.code !== "Space" && e.key !== " ") || !state.spaceHeld) return;
    e.preventDefault();
    state.spaceHeld = false;
    dom.viewport.classList.remove("is-space-pan");
    audio.playSpacePan(false);
    if (!state.spaceUsedForPan) {
      toggleTour();
      onUiSync();
    }
    state.spaceUsedForPan = false;
  });

  window.addEventListener("blur", () => {
    state.spaceHeld = false;
    state.spaceUsedForPan = false;
    dom.viewport.classList.remove("is-space-pan");
  });

  syncMenuPill();

  return { syncAudioUI, syncTourUI, syncLayoutButtons, syncGestureUI, syncZoomUI };
}

// ---- Helpers ----

const sliderPos = (input) => (parseFloat(input.value) - parseFloat(input.min)) / (parseFloat(input.max) - parseFloat(input.min));

function paintSlider(input) {
  input.style.setProperty("--f", sliderPos(input).toFixed(4));
}

// Pass audio to hear a few key taps along the way.
function bindSlider(input, onValue, audio = null) {
  let lastTick = -1;
  input.addEventListener("input", () => {
    onValue(parseFloat(input.value));
    paintSlider(input);
    const tick = Math.floor(sliderPos(input) * SLIDER_TICKS);
    if (audio && tick !== lastTick) audio.playUiTick();
    lastTick = tick;
  });
  paintSlider(input);
}

function setText(el, txt) {
  if (el._txt !== txt) el.textContent = el._txt = txt;
}

function setPressed(el, on) {
  const val = String(Boolean(on));
  if (el._pressed !== val) el.setAttribute("aria-pressed", (el._pressed = val));
}
