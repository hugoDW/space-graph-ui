// =========================================================================
// Cards: how a building, room or object is written from small tag to full card
//
// Every size uses the same markup. css/cards.css shows more of it as the card grows.
// Reading order: what needs attention, its name, what is going on, why, what it is connected to.
// Pointer and drag handling lives in interaction.js.
// =========================================================================

import { BASIS } from "./data.js";
import { isSpectra, supportsBasisSort } from "./layouts.js";

const percent = (v) => `${Math.round(v * 100)}%`;
const capital = (text) => text[0].toUpperCase() + text.slice(1);
// Keeps a number and its unit on the same line
const withUnits = (text) => text.replace(/(\d) (?=°C|ppm|kW|Pa|m²|m³)/g, "$1\u00a0");
const alertDot = '<i class="alert-dot" role="img" aria-label="Needs attention"></i>';

export function mountScene(dom, graph, actions) {
  const { domains, nodes, edges } = graph;
  dom.domainLayer.innerHTML = "";
  dom.nodesLayer.innerHTML = "";
  dom.edgeLabelsLayer.innerHTML = "";

  const domainEls = new Map();
  const nodeEls = new Map();
  const relPillEls = [];

  for (const d of domains) {
    const el = document.createElement("div");
    el.className = "domain-anchor";
    el.textContent = d.label;
    dom.domainLayer.appendChild(el);
    domainEls.set(d.id, el);
  }

  for (const n of nodes) {
    const el = document.createElement("article");
    el.className = "sem-node" + (n.tension ? " is-tension" : "");
    el.dataset.id = n.id;
    el.innerHTML = tagHtml(n) + cardHtml(n, graph);
    dom.nodesLayer.appendChild(el);
    nodeEls.set(n.id, el);
  }

  for (let i = 0; i < edges.length; i++) {
    const pill = document.createElement("div");
    pill.className = "rel-pill";
    pill.style.display = "none";
    dom.edgeLabelsLayer.appendChild(pill);
    relPillEls.push(pill);
  }

  // One handler for every link and close button inside the cards
  dom.nodesLayer.addEventListener("click", (e) => {
    if (e.target.closest("[data-exit-full]")) {
      e.stopPropagation();
      actions.exitFullPanel();
      return;
    }
    const jumpBtn = e.target.closest("[data-jump-id]");
    if (jumpBtn) {
      e.stopPropagation();
      actions.jumpToFullNode(jumpBtn.dataset.jumpId);
    }
  });

  return { domainEls, nodeEls, relPillEls };
}

// Keeps the sort buttons and the right-hand side of the list rows in step with the view and the sorting.
export function syncBasisHighlights(dom, state, graph, nodeEls) {
  const sortActive = supportsBasisSort(state.layout);
  const isCustom =
    (state.layout === "grid" && Boolean(state.gridCustomOrder)) ||
    (isSpectra(state.layout) && Boolean(state.spectraCustomOrder));

  dom.basisGroup.classList.toggle("is-disabled", !sortActive);
  dom.basisHint.textContent = sortActive ? (isCustom ? "Your own order" : "") : "Grid and List";
  dom.basisBtns.forEach((b) => {
    b.disabled = !sortActive;
    b.setAttribute("aria-pressed", String(!isCustom && parseInt(b.dataset.basis, 10) === state.activeBasis));
  });

  dom.nodesLayer.classList.toggle("is-list", isSpectra(state.layout));
  const measure = sortActive ? state.activeBasis : -1;
  for (const n of graph.nodes) {
    const end = nodeEls.get(n.id).querySelector(".tag-end");
    end.classList.toggle("is-measure", measure >= 0);
    if (measure >= 0) {
      end.innerHTML = `<span class="m-bar"><i style="width:${percent(n.v[measure])}"></i></span><span class="tag-value">${percent(n.v[measure])}</span>`;
    } else {
      const links = graph.inDeg.get(n.id) + graph.outDeg.get(n.id);
      end.textContent = n.tension ? "Needs attention" : `${links} ${links === 1 ? "link" : "links"}`;
    }
  }
}

// ---- Markup ----

function tagHtml(n) {
  return `
    <div class="layer-tag">
      <span class="tag-short">${n.short}</span>
      <span class="tag-full">${n.title}</span>
      <span class="tag-place">${n.place}</span>
      ${n.tension ? alertDot : ""}
      <span class="tag-end"></span>
    </div>`;
}

function cardHtml(n, graph) {
  const measures = n.v.map((val, i) => ({ name: BASIS[i].name, val })).sort((a, b) => b.val - a.val);
  const causes = [...n.factors].sort((a, b) => b[1] - a[1]);

  return `
    <div class="layer-card">
      <div class="c-head">
        <span class="c-where">${n.kindName} <span class="c-code code">${n.id}</span>${n.place ? `<span class="c-place"> in ${n.place}</span>` : ""}</span>
        ${n.tension ? `<span class="c-alert">${alertDot}<span>Needs attention</span></span>` : ""}
        <button type="button" class="c-exit-btn" data-exit-full>Close <kbd>Esc</kbd></button>
      </div>
      <h3 class="c-title">
        <span class="c-name-short">${n.short}</span>
        <span class="c-name">${n.title}</span>
      </h3>
      <p class="c-claim">${withUnits(n.claim)}</p>
      <div class="c-body">
        <section class="c-now">
          <h4>Right now <span>100% means at its limit</span></h4>
          ${measures
            .map(
              ({ name, val }, i) => `
          <div class="m-row${i === 0 ? " is-top" : ""}">
            <span>${name}</span>
            <span class="m-bar"><i style="width:${percent(val)}"></i></span>
            <span class="m-value">${percent(val)}</span>
          </div>`,
            )
            .join("")}
        </section>
        <section class="c-why">
          <h4>Why</h4>
          <ol>
            ${causes.map(([cause], i) => `<li>${cause}${i === 0 ? ' <span class="c-main">Main cause</span>' : ""}</li>`).join("")}
          </ol>
        </section>
        <section class="c-links">
          <h4>Connected to</h4>
          <div class="link-list">${linkRowsHtml(n, graph)}</div>
        </section>
      </div>
      <p class="c-facts">${n.precedent}</p>
    </div>`;
}

// One sentence per link, problems first: "Air Valve, Seminar 2 chokes this room" or "Supplies Library".
function linkRowsHtml(n, { edges, nodeMap }) {
  return edges
    .filter(([from, to]) => from === n.id || to === n.id)
    .sort((a, b) => Number(b[3] < 0) - Number(a[3] < 0) || Math.abs(b[3]) - Math.abs(a[3]))
    .map(([from, to, verb, weight, note]) => {
      const isOut = from === n.id;
      const peer = nodeMap.get(isOut ? to : from);
      const name = `<strong>${peer.title}</strong>${peer.tension ? ` ${alertDot}` : ""}`;
      const text = isOut
        ? `<span class="l-verb">${capital(verb)}</span> ${name}`
        : `${name} <span class="l-verb">${verb}</span> this ${n.noun}`;
      return `
        <button type="button" class="link-row${weight < 0 ? " is-problem" : ""}" data-jump-id="${peer.id}">
          <span class="l-text">${text}</span>
          <span class="l-note">${capital(note)}</span>
        </button>`;
    })
    .join("");
}
