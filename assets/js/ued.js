// <ued-viewer> : interactive ultrafast electron diffraction (UED) pump-probe schematic.
//
// Usage (no build step; Three.js comes from a CDN):
//   <script type="module" src="/assets/js/ued.js"></script>
//   <main class="ued-page"> ... <div class="ued-card"><ued-viewer></ued-viewer></div> </main>
//
// Shared by /en/projects/ued.html and /ko/projects/ued.html: all styles and the
// in-figure text live here; labels follow <html lang> (en or ko).
//
// A slider sets the pump-probe delay from -3 ps to +5 ps in 1 ps steps.
//  - Delay = (probe arrival) - (pump arrival). Positive: the pump laser reaches the
//    sample first; negative: the electron probe does; 0: they arrive together.
//  - The pump laser pulse is drawn at a fixed spot; the electron bunch sits |delay|
//    behind it (positive) or ahead of it (negative) along the beams, side by side at 0.
//  - The zoomed-in perovskite shows the structure the probe sees: fully tilted
//    (a-a-c+ octahedral tilt) up to 0 ps, then untilting linearly until straight at 5 ps.
//  - The detector shows a dummy ring pattern whose tilt-related superlattice rings
//    fade as the tilt relaxes.
// The perovskite uses the same look as <perovskite-cube> on the home page.
import * as THREE from "https://esm.sh/three@0.170.0";
import { OrbitControls } from "https://esm.sh/three@0.170.0/examples/jsm/controls/OrbitControls.js";

// ---------- physics of the viewer ----------
const T_MIN = -3, T_MAX = 5;
const TILT_MAX = 12;                 // degrees, as in the reference figures
const tiltAt = (t) => (t <= 0 ? TILT_MAX : Math.max(0, TILT_MAX * (1 - t / T_MAX)));

// ---------- scene geometry (SVG user units) ----------
const W = 1200, H = 720;
const Y0 = 42;                       // top of the visible area (the SVG viewBox starts here)
const G = [560, 480];                // sample (TEM grid) centre
const D = [985, 250];                // detector centre
const DET = 150;                     // detector half-width
const GRID_R = 55, GRID_IN = 46;
const INSET_R = 178;
const INSET_C = [255, D[1] - DET + INSET_R];   // circle top lines up with the detector top
const PX_PER_PS = 45;                // drawn separation per ps of delay
const LASER_PS = 4.8;                // fixed pump position, in ps upstream of the sample

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, s) => [a[0] * s, a[1] * s];
const norm = (a) => { const l = Math.hypot(a[0], a[1]); return [a[0] / l, a[1] / l]; };
const f = (v) => v.toFixed(2);
const pt = (p) => `${f(p[0])} ${f(p[1])}`;

const U = norm(sub(D, G));           // beam direction (towards detector)
const N = [-U[1], U[0]];             // perpendicular, pointing down-right
const E_START = sub(G, mul(U, 760));
const L_START = sub(sub(G, mul(U, 760)), mul(N, 95));   // pump comes in just above the e-beam
const L_DIR = norm(sub(G, L_START));
const ANG_U = Math.atan2(U[1], U[0]) * 180 / Math.PI;
const ANG_L = Math.atan2(L_DIR[1], L_DIR[0]) * 180 / Math.PI;

// positions (distance upstream of the sample) for a given delay
function distances(t) {
    const laser = LASER_PS * PX_PER_PS;
    return { laser, electron: laser + t * PX_PER_PS };
}

// ---------- perovskite look (same as perovskite-cube.js) ----------
const STYLE = {
    octa: { color: "#d3d5d9", back: 0.2, front: 0.3 },
    B: { color: "#8e8e94", r: 0.13 },   // Pb
    X: { color: "#5cc45a", r: 0.095 },  // Br
    A: { color: "#22d3ee", r: 0.2 }     // Cs
};

// ---------- text (follows <html lang>) ----------
const STRINGS = {
    en: {
        figure: "Ultrafast electron diffraction setup: a pump laser pulse and an electron bunch converge on a sample on a TEM grid; the diffracted electrons hit a detector.",
        detector: "Detector", sample: "Sample", grid: "TEM grid",
        pump: "Pump laser", probe: "Electron probe",
        photons: "Pump photons", electrons: "Probe electrons",
        play: "Play delay scan", pause: "Pause delay scan",
        slider: "Pump-probe delay in picoseconds", ps: "picoseconds"
    },
    ko: {
        figure: "초고속 전자 회절 장치: 펌프 레이저 펄스와 전자 묶음이 TEM 그리드 위의 시료에 모이고, 회절된 전자가 검출기에 도달합니다.",
        detector: "검출기", sample: "시료", grid: "TEM 그리드",
        pump: "펌프 레이저", probe: "전자 프로브",
        photons: "펌프 광자", electrons: "프로브 전자",
        play: "지연 시간 스캔 재생", pause: "지연 시간 스캔 일시정지",
        slider: "펌프-프로브 지연 시간 (피코초)", ps: "피코초"
    }
};
const T = STRINGS[(document.documentElement.lang || "en").slice(0, 2)] || STRINGS.en;

// ---------- styles (page layout + the viewer itself) ----------
const CSS = `
.ued-intro { color: var(--text-sub); max-width: 760px; }
.ued-card {
    background: var(--card-bg);
    border: 1px solid var(--card-border);
    border-radius: var(--radius-lg);
    box-shadow: 0 8px 28px var(--shadow);
    padding: clamp(0.75rem, 2vw, 1.5rem);
    margin-top: 1.5rem;
}
ued-viewer { display: block; }
.ued-scene { position: relative; width: 100%; aspect-ratio: 1200 / 678; }
.ued-scene > svg, .ued-scene > .ued-rays { position: absolute; inset: 0; width: 100%; height: 100%; overflow: hidden; }
.ued-inset {
    position: absolute; border-radius: 50%; overflow: hidden;
    touch-action: none; cursor: grab;
}
.ued-inset:active { cursor: grabbing; }
.ued-inset canvas, .ued-detector canvas { display: block; width: 100%; height: 100%; }
.ued-detector { position: absolute; }
.ued-rays { pointer-events: none; }
.ued-scene text { font-family: inherit; fill: var(--text-sub); font-size: 17px; }
.ued-scene .lbl-strong { fill: var(--text-main); font-weight: 600; }
.ued-outline { stroke: var(--text-main); }

.ued-controls { margin-top: 1rem; }
.ued-readout {
    display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.4rem 1.25rem;
    margin-bottom: 0.6rem;
}
.ued-delay { font-size: 1.6rem; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--text-main); }
.ued-delay small { font-size: 0.95rem; color: var(--text-sub); font-weight: 500; }

.ued-slider-row { display: flex; align-items: center; gap: 0.9rem; }
.ued-play {
    flex: none; width: 2.4rem; height: 2.4rem; border-radius: 50%;
    display: grid; place-items: center; cursor: pointer;
    color: var(--text-main); background: var(--card-hover);
    border: 1px solid var(--card-border);
    transition: border-color var(--fast), color var(--fast);
}
.ued-play:hover, .ued-play:focus-visible { border-color: var(--accent); color: var(--accent); }
.ued-play .i-pause { display: none; }
.ued-play[aria-pressed="true"] .i-play { display: none; }
.ued-play[aria-pressed="true"] .i-pause { display: block; }
.ued-slider { flex: 1; min-width: 0; }
.ued-slider input[type="range"] { width: 100%; margin: 0; accent-color: var(--accent); cursor: pointer; height: 1.4rem; }
.ued-ticks {
    display: flex; justify-content: space-between; padding: 0 0.55rem;
    font-size: 0.8rem; color: var(--text-sub); font-variant-numeric: tabular-nums;
}
.ued-ticks span { width: 0; display: flex; justify-content: center; white-space: nowrap; cursor: pointer; }
.ued-ticks span.on { color: var(--accent); font-weight: 600; }
.ued-legend { margin-top: 1rem; font-size: 0.85rem; color: var(--text-sub); display: flex; flex-wrap: wrap; gap: 0.3rem 1.2rem; }
.ued-legend i { display: inline-block; width: 0.7rem; height: 0.7rem; border-radius: 50%; margin-right: 0.35rem; vertical-align: -0.05rem; }`;

// ---------- small helpers ----------
function rng(seed) {                  // deterministic noise for the dummy pattern
    let s = seed >>> 0;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function electronBunchSVG() {
    // four electrons of equal size; (a, b) = offset along / across the beam
    const r = 7.5, sx = 20, sy = 9;
    const pts = [[18, 0], [0, -8.5], [1, 11.5], [-18, 3]].map(([a, b]) => add(mul(U, a), mul(N, b)));
    return `<ellipse rx="${sx * 2.2}" ry="${sy * 2.6}" transform="rotate(${f(ANG_U)})" fill="url(#ued-eglow)"/>` +
        pts.map((q) => `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="${r}" fill="url(#ued-esph)" stroke="#0B3F38" stroke-width="0.8"/>`).join("");
}

function photonPulseSVG() {
    const half = 58, wl = 9, amp = 15, sigma = 19, P = [];
    for (let i = 0; i <= 300; i++) {
        const s = -half + (2 * half * i) / 300;
        const y = amp * Math.exp(-0.5 * (s / sigma) ** 2) * Math.sin((2 * Math.PI * s) / wl);
        P.push([s, y]);                 // local frame: x along the beam
    }
    const d = "M " + P.map(pt).join(" L ");
    return `<path d="${d}" fill="none" stroke="#6FA0FF" stroke-width="5" stroke-opacity="0.55" filter="url(#ued-glow4)"/>` +
        `<path d="${d}" fill="none" stroke="#2F6BFF" stroke-width="2.2" stroke-linejoin="round"/>`;
}

function beamSVG(a, b, color, core, wGlow, wCore, opGlow, opCore) {
    return `<path d="M ${pt(a)} L ${pt(b)}" stroke="${color}" stroke-width="${wGlow}" stroke-opacity="${opGlow}" stroke-linecap="round" filter="url(#ued-glow4)"/>` +
        `<path d="M ${pt(a)} L ${pt(b)}" stroke="${core}" stroke-width="${wCore}" stroke-opacity="${opCore}" stroke-linecap="round"/>`;
}

// TEM grid geometry, in the grid's local frame (centre at 0,0): the mesh
// bars inside the window and the rim as an annulus, so the open squares
// stay see-through. Shared by the drawing and by the ray mask below.
const GRID_BACK = [1.3, -0.7];          // offset of the rim's back face
function gridBars() {
    const bars = [];
    const pitch = 9.5, bar = 1.7, k = Math.ceil(GRID_IN / pitch) + 1;
    for (let i = -k; i <= k; i++) {
        const c = (i + 0.5) * pitch;
        bars.push(`<rect x="${f(c - bar / 2)}" y="${-GRID_IN}" width="${bar}" height="${2 * GRID_IN}"/>`);
        bars.push(`<rect x="${-GRID_IN}" y="${f(c - bar / 2)}" width="${2 * GRID_IN}" height="${bar}"/>`);
    }
    return bars.join("");
}
function gridRing(x, y) {
    const ro = GRID_R, ri = GRID_IN;
    return `M ${x + ro} ${y} A ${ro} ${ro} 0 1 0 ${x - ro} ${y} A ${ro} ${ro} 0 1 0 ${x + ro} ${y} Z ` +
        `M ${x + ri} ${y} A ${ri} ${ri} 0 1 1 ${x - ri} ${y} A ${ri} ${ri} 0 1 1 ${x + ri} ${y} Z`;
}

// Mask shapes for the outgoing rays: they leave the sample behind the grid,
// so they are hidden only where copper (bars, rim) is in front of them and
// show through the open squares. Black = hidden.
function gridOccluderSVG() {
    return `<g transform="translate(${pt(G)})" fill="#000">` +
        `<path d="${gridRing(GRID_BACK[0], GRID_BACK[1])}" fill-rule="evenodd"/>` +
        `<path d="${gridRing(0, 0)}" fill-rule="evenodd" stroke="#000" stroke-width="1.3"/>` +
        `<g clip-path="url(#ued-gridwin)" stroke="#000" stroke-width="0.5">${gridBars()}</g>` +
        `</g>`;
}

function temGridSVG() {
    const ro = GRID_R, ri = GRID_IN;
    return `<path d="${gridRing(GRID_BACK[0], GRID_BACK[1])}" fill="url(#ued-cu-side)" fill-rule="evenodd"/>` +
        `<g clip-path="url(#ued-gridwin)" fill="#C47A45" stroke="#6E3517" stroke-width="0.5">${gridBars()}</g>` +
        `<path d="${gridRing(0, 0)}" fill="url(#ued-cu)" fill-rule="evenodd" stroke="#202326" stroke-width="1.3"/>` +
        `<circle r="${ro - 2}" fill="none" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="0.9"/>` +
        `<circle r="${ri}" fill="none" stroke="#202326" stroke-width="0.9"/>`;
}

function coneSVG() {
    const R = 110, d = Math.hypot(D[0] - G[0], D[1] - G[1]);
    const th = Math.acos(R / d), back = mul(U, -1), arc = [];
    for (let i = 0; i < 60; i++) {
        const phi = -th + (2 * th * i) / 59, c = Math.cos(phi), s = Math.sin(phi);
        arc.push(add(D, mul([c * back[0] - s * back[1], s * back[0] + c * back[1]], R)));
    }
    return `<path d="M ${pt(G)} L ${arc.map(pt).join(" L ")} Z" fill="url(#ued-cone)"/>` +
        `<path d="M ${pt(G)} L ${pt(arc[0])} M ${pt(G)} L ${pt(arc[arc.length - 1])}" stroke="#2BBFA3" stroke-opacity="0.55" stroke-width="1"/>` +
        `<circle cx="${D[0]}" cy="${D[1]}" r="${R}" fill="none" stroke="#7FF5DF" stroke-opacity="0.55" stroke-width="1.4" stroke-dasharray="4 4"/>`;
}

function calloutSVG() {
    const SRC_R = 10;
    const d = sub(INSET_C, G), L = Math.hypot(d[0], d[1]), e = [d[0] / L, d[1] / L];
    const nrm = [-e[1], e[0]];
    const ca = (INSET_R - SRC_R) / L, sa = Math.sqrt(1 - ca * ca);
    const lines = [1, -1].map((sg) => {
        const n = add(mul(e, -ca), mul(nrm, sg * sa));
        return `M ${pt(add(G, mul(n, SRC_R)))} L ${pt(add(INSET_C, mul(n, INSET_R)))}`;
    });
    return `<path d="${lines.join(" ")}" stroke="var(--text-sub)" stroke-width="1.2" stroke-dasharray="5 4" fill="none"/>` +
        `<circle cx="${G[0]}" cy="${G[1]}" r="${SRC_R}" fill="none" class="ued-outline" stroke-width="1.3"/>` +
        `<circle cx="${INSET_C[0]}" cy="${INSET_C[1]}" r="${INSET_R}" fill="var(--background)"/>`;
}

const DEFS = `
<linearGradient id="ued-cu" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#6E3517"/><stop offset="0.28" stop-color="#E8A06A"/><stop offset="0.42" stop-color="#FBD3AE"/>
  <stop offset="0.62" stop-color="#C27440"/><stop offset="0.88" stop-color="#8A4520"/><stop offset="1" stop-color="#5E2C12"/>
</linearGradient>
<linearGradient id="ued-cu-side" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#5A2A10"/><stop offset="0.5" stop-color="#8F4C24"/><stop offset="1" stop-color="#4A220C"/>
</linearGradient>
<radialGradient id="ued-esph" cx="0.36" cy="0.32" r="0.7">
  <stop offset="0" stop-color="#FFFFFF"/><stop offset="0.3" stop-color="#8FF7E0"/><stop offset="0.7" stop-color="#14A98F"/><stop offset="1" stop-color="#0A5A4E"/>
</radialGradient>
<radialGradient id="ued-eglow"><stop offset="0" stop-color="#3FE6C6" stop-opacity="0.55"/><stop offset="1" stop-color="#3FE6C6" stop-opacity="0"/></radialGradient>
<radialGradient id="ued-spot">
  <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.95"/><stop offset="0.3" stop-color="#BFE9FF" stop-opacity="0.8"/>
  <stop offset="0.65" stop-color="#4FA3FF" stop-opacity="0.35"/><stop offset="1" stop-color="#4FA3FF" stop-opacity="0"/>
</radialGradient>
<linearGradient id="ued-cone" gradientUnits="userSpaceOnUse" x1="${G[0]}" y1="${G[1]}" x2="${D[0]}" y2="${D[1]}">
  <stop offset="0" stop-color="#3FE6C6" stop-opacity="0.42"/><stop offset="1" stop-color="#3FE6C6" stop-opacity="0.08"/>
</linearGradient>
<filter id="ued-glow4" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
<clipPath id="ued-gridwin"><circle r="${GRID_IN}"/></clipPath>`;

// ---------- dummy diffraction pattern ----------
const DIFF_PX = 256;
const INFERNO = ["#000004", "#160b39", "#420a68", "#6a176e", "#932667", "#bc3754", "#dd513a", "#f37819", "#fca50a", "#f6d746", "#fcffa4"]
    .map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const LUT = new Uint8Array(256 * 3);
for (let i = 0; i < 256; i++) {
    const x = (i / 255) * (INFERNO.length - 1), k = Math.min(INFERNO.length - 2, Math.floor(x)), u = x - k;
    for (let c = 0; c < 3; c++) LUT[i * 3 + c] = Math.round(INFERNO[k][c] * (1 - u) + INFERNO[k + 1][c] * u);
}
function diffractionMaps() {
    // radii in the reference's 512 px units; main rings from the reference figure,
    // the weaker "superlattice" rings only exist while the octahedra are tilted
    const s = 512 / DIFF_PX, base = new Float32Array(DIFF_PX * DIFF_PX), sup = new Float32Array(DIFF_PX * DIFF_PX);
    const mask = new Float32Array(DIFF_PX * DIFF_PX);
    const r0 = rng(3);
    for (let j = 0; j < DIFF_PX; j++) for (let i = 0; i < DIFF_PX; i++) {
        const x = (i - DIFF_PX / 2 + 0.5) * s, y = (j - DIFF_PX / 2 + 0.5) * s, r = Math.hypot(x, y);
        let v = 1.6 * Math.exp(-r / 38) + 0.35 * Math.exp(-r / 120);
        for (const [rr, w, a] of [[62, 5, 0.9], [98, 6, 0.65], [122, 5, 0.42], [160, 8, 0.32], [190, 7, 0.22], [226, 9, 0.14]])
            v += a * Math.exp(-0.5 * ((r - rr) / w) ** 2);
        let q = 0;
        for (const [rr, w, a] of [[80, 3.5, 0.55], [111, 3.5, 0.45], [142, 4, 0.38], [176, 4, 0.26]])
            q += a * Math.exp(-0.5 * ((r - rr) / w) ** 2);
        const n = 1 + 0.015 * (r0() * 2 - 1) * 1.7;
        const idx = i + DIFF_PX * j;
        base[idx] = v * n;
        sup[idx] = q * n;
        mask[idx] = 1 / (1 + Math.exp((r - 236) / 3));
    }
    return { base, sup, mask };
}

// ---------- the element ----------
class UedViewer extends HTMLElement {
    connectedCallback() {
        if (this._started) return;
        this._started = true;
        if (!document.getElementById("ued-css")) {
            const style = document.createElement("style");
            style.id = "ued-css";
            style.textContent = CSS;
            document.head.appendChild(style);
        }
        this.innerHTML = this._markup();
        this._svg = this.querySelector("svg");
        this._eBunch = this.querySelector("#ued-ebunch");
        this._pulse = this.querySelector("#ued-pulse");
        this._input = this.querySelector("input[type=range]");
        this._ticks = [...this.querySelectorAll(".ued-ticks span")];
        this._delayEl = this.querySelector(".ued-delay");
        this._play = this.querySelector(".ued-play");

        this._reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        this._t = 0;           // shown (animated) delay
        this._target = 0;      // slider value

        this._initDiffraction();
        this._init3D();

        this._input.addEventListener("input", () => { this._stopPlay(); this._go(+this._input.value); });
        this._ticks.forEach((el) => el.addEventListener("click", () => {
            this._stopPlay(); this._input.value = el.dataset.t; this._go(+el.dataset.t);
        }));
        this._play.addEventListener("click", () => (this._timer ? this._stopPlay() : this._startPlay()));

        // optional starting delay, e.g. ued.html?t=2
        const t0 = parseInt(new URLSearchParams(location.search).get("t"), 10);
        this._go(Number.isFinite(t0) ? Math.min(T_MAX, Math.max(T_MIN, t0)) : T_MIN, true);
    }

    _markup() {
        const ticks = [];
        for (let t = T_MIN; t <= T_MAX; t++) ticks.push(`<span data-t="${t}">${t > 0 ? "+" + t : t}</span>`);
        const pct = (v, total) => (100 * v / total).toFixed(3) + "%";
        const VH = H - Y0;
        const insetStyle = `left:${pct(INSET_C[0] - INSET_R, W)};top:${pct(INSET_C[1] - INSET_R - Y0, VH)};width:${pct(2 * INSET_R, W)};height:${pct(2 * INSET_R, VH)}`;
        const detStyle = `left:${pct(D[0] - DET, W)};top:${pct(D[1] - DET - Y0, VH)};width:${pct(2 * DET, W)};height:${pct(2 * DET, VH)}`;
        const lblG = add(G, [0, GRID_R + 30]);
        const lblL = sub(sub(G, mul(L_DIR, 470)), mul(N, 26));
        const lblE = add(sub(G, mul(U, 250)), mul(N, 66));
        return `
<div class="ued-scene">
  <svg viewBox="0 ${Y0} ${W} ${H - Y0}" role="img" aria-label="${T.figure}">
    <defs>${DEFS}</defs>
    <rect x="${D[0] - DET}" y="${D[1] - DET}" width="${2 * DET}" height="${2 * DET}" fill="#000"/>
    <path d="M ${D[0] - DET} ${D[1] - DET} l 2.2 -1.2 L ${D[0] + DET + 2.2} ${D[1] - DET - 1.2} L ${D[0] + DET + 2.2} ${D[1] + DET - 1.2} L ${D[0] + DET} ${D[1] + DET} Z" fill="#3C4045"/>
    <g transform="translate(${pt(G)})">${temGridSVG()}</g>
    ${beamSVG(L_START, G, "#4F8BFF", "#9CC0FF", 16, 2, 0.22, 0.55)}
    ${beamSVG(E_START, G, "#3FE6C6", "#BFFFF2", 8, 2, 0.4, 0.85)}
    <circle cx="${G[0]}" cy="${G[1]}" r="10" fill="url(#ued-spot)"/>
    <g id="ued-pulse">${photonPulseSVG()}</g>
    <g id="ued-ebunch">${electronBunchSVG()}</g>
    ${calloutSVG()}
    <text x="${D[0]}" y="${D[1] + DET + 30}" text-anchor="middle" class="lbl-strong">${T.detector}</text>
    <text x="${lblG[0] + 18}" y="${lblG[1]}" text-anchor="middle" class="lbl-strong">${T.sample}</text>
    <text x="${lblG[0] + 18}" y="${lblG[1] + 21}" text-anchor="middle">${T.grid}</text>
    <text x="${f(lblL[0])}" y="${f(lblL[1])}" text-anchor="middle" class="lbl-strong" style="fill:#4F8BFF">${T.pump}</text>
    <text x="${f(lblE[0])}" y="${f(lblE[1])}" text-anchor="middle" class="lbl-strong" style="fill:#14A98F">${T.probe}</text>
  </svg>
  <div class="ued-inset" style="${insetStyle}"></div>
  <div class="ued-detector" style="${detStyle}"><canvas width="${DIFF_PX}" height="${DIFF_PX}"></canvas></div>
  <svg class="ued-rays" viewBox="0 ${Y0} ${W} ${H - Y0}" aria-hidden="true">
    <mask id="ued-raymask" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}">
      <rect width="${W}" height="${H}" fill="#fff"/>${gridOccluderSVG()}
    </mask>
    <g mask="url(#ued-raymask)">${coneSVG()}${beamSVG(G, D, "#3FE6C6", "#BFFFF2", 8, 2, 0.45, 0.9)}</g>
  </svg>
</div>
<div class="ued-controls">
  <div class="ued-readout">
    <span class="ued-delay" aria-live="polite"></span>
  </div>
  <div class="ued-slider-row">
    <button type="button" class="ued-play" aria-pressed="false" aria-label="${T.play}">
      <svg class="i-play" viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>
      <svg class="i-pause" viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><rect x="6" y="4.5" width="4" height="15" rx="1"/><rect x="14" y="4.5" width="4" height="15" rx="1"/></svg>
    </button>
    <div class="ued-slider">
      <input type="range" min="${T_MIN}" max="${T_MAX}" step="1" value="-3" aria-label="${T.slider}">
      <div class="ued-ticks">${ticks.join("")}</div>
    </div>
  </div>
  <div class="ued-legend">
    <span><i style="background:#2F6BFF"></i>${T.photons}</span>
    <span><i style="background:#14A98F"></i>${T.electrons}</span>
  </div>
</div>`;
    }

    // --- slider -> state ---
    _go(t, instant) {
        this._target = t;
        this._input.value = t;
        this._input.setAttribute("aria-valuetext", `${t} ${T.ps}`);
        this._ticks.forEach((el) => el.classList.toggle("on", +el.dataset.t === t));
        const sign = t > 0 ? "+" : t < 0 ? "−" : "";
        this._delayEl.innerHTML = `${sign}${Math.abs(t)} <small>ps</small>`;

        if (instant || this._reduced) { this._t = t; this._render(); return; }
        const from = this._t, start = performance.now(), dur = 520;
        cancelAnimationFrame(this._raf);
        const step = (now) => {
            const u = Math.min(1, (now - start) / dur);
            const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
            this._t = from + (t - from) * e;
            this._render();
            if (u < 1) this._raf = requestAnimationFrame(step);
        };
        this._raf = requestAnimationFrame(step);
    }

    _render() {
        const t = this._t;
        const d = distances(t);
        const e = sub(G, mul(U, d.electron));
        const l = sub(G, mul(L_DIR, d.laser));
        this._eBunch.setAttribute("transform", `translate(${pt(e)})`);
        this._pulse.setAttribute("transform", `translate(${pt(l)}) rotate(${f(ANG_L)})`);
        const tilt = tiltAt(t);
        this._setTilt(tilt);
        this._drawDiffraction(tilt / TILT_MAX);
    }

    _startPlay() {
        this._play.setAttribute("aria-pressed", "true");
        this._play.setAttribute("aria-label", T.pause);
        if (this._target >= T_MAX) this._go(T_MIN);
        this._timer = setInterval(() => {
            if (this._target >= T_MAX) return this._stopPlay();
            this._go(this._target + 1);
        }, 1000);
    }
    _stopPlay() {
        clearInterval(this._timer);
        this._timer = null;
        this._play.setAttribute("aria-pressed", "false");
        this._play.setAttribute("aria-label", T.play);
    }

    // --- detector ---
    _initDiffraction() {
        this._maps = diffractionMaps();
        this._ctx = this.querySelector(".ued-detector canvas").getContext("2d");
        this._img = this._ctx.createImageData(DIFF_PX, DIFF_PX);
    }
    _drawDiffraction(amount) {
        const { base, sup, mask } = this._maps, px = this._img.data, a = amount * amount;
        for (let i = 0; i < base.length; i++) {
            let v = (base[i] + a * sup[i]) * mask[i];
            v = Math.pow(Math.min(1, Math.max(0, v / 1.1)), 0.75);
            const k = Math.round(v * 255) * 3;
            px[i * 4] = LUT[k]; px[i * 4 + 1] = LUT[k + 1]; px[i * 4 + 2] = LUT[k + 2]; px[i * 4 + 3] = 255;
        }
        this._ctx.putImageData(this._img, 0, 0);
    }

    // --- perovskite (Three.js) ---
    _init3D() {
        const host = this.querySelector(".ued-inset");
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setClearColor(0x000000, 0);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        host.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
        scene.add(new THREE.AmbientLight(0xffffff, 0.9));
        const key = new THREE.DirectionalLight(0xffffff, 1.6);
        key.position.set(5, 8, 6);
        const fill = new THREE.DirectionalLight(0xffffff, 0.6);
        fill.position.set(-6, -3, -4);
        camera.add(key, fill);
        scene.add(camera);

        const group = new THREE.Group();
        scene.add(group);

        // octahedra
        this._octaPos = new Float32Array(8 * 8 * 3 * 3);
        const octaGeo = new THREE.BufferGeometry();
        octaGeo.setAttribute("position", new THREE.BufferAttribute(this._octaPos, 3));
        const octaBack = new THREE.MeshPhongMaterial({
            color: STYLE.octa.color, flatShading: true, transparent: true, opacity: STYLE.octa.back,
            side: THREE.BackSide, depthWrite: false, shininess: 40
        });
        const octaFront = octaBack.clone();
        octaFront.side = THREE.FrontSide;
        octaFront.opacity = STYLE.octa.front;
        const back = new THREE.Mesh(octaGeo, octaBack), front = new THREE.Mesh(octaGeo, octaFront);
        back.renderOrder = 1; front.renderOrder = 2;
        group.add(back, front);
        this._octaGeo = octaGeo;

        // atoms
        const sphere = new THREE.SphereGeometry(1, 24, 16);
        const inst = (style, n, onTop) => {
            const mat = new THREE.MeshStandardMaterial({ color: style.color, roughness: 0.35, metalness: 0.1 });
            if (onTop) { mat.transparent = true; mat.opacity = 1; }
            const m = new THREE.InstancedMesh(sphere, mat, n);
            if (onTop) m.renderOrder = 5;
            group.add(m);
            return m;
        };
        this._bMesh = inst(STYLE.B, 8, true);
        this._xMesh = inst(STYLE.X, 48, false);
        // A site: the one Cs fully enclosed by the 2x2x2 block of octahedra
        const aPos = [[0, 0, 0]];
        const aMesh = inst(STYLE.A, aPos.length, false);
        const m4 = new THREE.Matrix4();
        aPos.forEach((p, i) => aMesh.setMatrixAt(i, m4.makeScale(STYLE.A.r, STYLE.A.r, STYLE.A.r).setPosition(...toThree(p))));

        // camera: same framing rule as perovskite-cube
        const radius = Math.sqrt(6) + STYLE.A.r;
        const dist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.1;
        // straight down a pseudo-cubic axis: a 2x2 front of octahedra around the central Cs
        camera.position.set(0, 0, 1).multiplyScalar(dist);

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.enablePan = false;
        controls.enableZoom = false;
        controls.autoRotate = !this._reduced;
        controls.autoRotateSpeed = 1.0;
        let idle;
        controls.addEventListener("start", () => { clearTimeout(idle); controls.autoRotate = false; });
        controls.addEventListener("end", () => {
            if (this._reduced) return;
            idle = setTimeout(() => { controls.autoRotate = true; }, 2500);
        });

        const resize = () => {
            const w = host.clientWidth || 1, h = host.clientHeight || 1;
            renderer.setSize(w, h, false);
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
        };
        new ResizeObserver(resize).observe(host);
        resize();

        let visible = true;
        new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(host);
        renderer.setAnimationLoop(() => {
            if (!visible) return;
            controls.update();
            renderer.render(scene, camera);
        });
    }

    // Rebuild the 2x2x2 corner-sharing octahedra for a given tilt (a-a-c+ pattern:
    // out-of-phase about a and b, in-phase about c), as in the reference figures.
    _setTilt(deg) {
        const t = THREE.MathUtils.degToRad(deg);
        const AX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
        const verts = {}, centres = {};
        const m = new THREE.Matrix4(), rx = new THREE.Matrix4(), ry = new THREE.Matrix4(), rz = new THREE.Matrix4();
        for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) {
            const sab = (-1) ** (i + j + k), sc = (-1) ** (i + j);
            rx.makeRotationX(sab * t); ry.makeRotationY(sab * t); rz.makeRotationZ(sc * t);
            m.copy(rz).multiply(ry).multiply(rx);
            const c = new THREE.Vector3(2 * i - 1, 2 * j - 1, 2 * k - 1);
            const key = `${i}${j}${k}`;
            centres[key] = c;
            verts[key] = AX.map((a) => new THREE.Vector3(...a).applyMatrix4(m).add(c));
        }
        // shared corners coincide exactly (corner sharing)
        for (const key of Object.keys(verts)) for (let ax = 0; ax < 3; ax++) {
            const nb = key.split("").map(Number); nb[ax] += 1;
            const nk = nb.join("");
            if (!verts[nk]) continue;
            const mid = verts[key][2 * ax].clone().add(verts[nk][2 * ax + 1]).multiplyScalar(0.5);
            verts[key][2 * ax] = mid; verts[nk][2 * ax + 1] = mid.clone();
        }
        const P = this._octaPos, m4 = new THREE.Matrix4();
        let o = 0, b = 0, x = 0;
        for (const key of Object.keys(verts)) {
            const V = verts[key].map((v) => new THREE.Vector3(...toThree([v.x, v.y, v.z])));
            const c = new THREE.Vector3(...toThree([centres[key].x, centres[key].y, centres[key].z]));
            for (const sx of [0, 1]) for (const sy of [2, 3]) for (const sz of [4, 5]) {
                let p1 = V[sx], p2 = V[sy], p3 = V[sz];
                const n = p2.clone().sub(p1).cross(p3.clone().sub(p1));
                const mid = p1.clone().add(p2).add(p3).divideScalar(3).sub(c);
                if (n.dot(mid) < 0) [p2, p3] = [p3, p2];
                for (const p of [p1, p2, p3]) { P[o++] = p.x; P[o++] = p.y; P[o++] = p.z; }
            }
            this._bMesh.setMatrixAt(b++, m4.makeScale(STYLE.B.r, STYLE.B.r, STYLE.B.r).setPosition(c));
            for (const v of V) this._xMesh.setMatrixAt(x++, m4.makeScale(STYLE.X.r, STYLE.X.r, STYLE.X.r).setPosition(v));
        }
        this._octaGeo.attributes.position.needsUpdate = true;
        this._octaGeo.computeVertexNormals();
        this._bMesh.instanceMatrix.needsUpdate = true;
        this._xMesh.instanceMatrix.needsUpdate = true;
    }
}

// lattice (a, b, c) -> Three.js (x, y-up, z): c is drawn vertical
function toThree([a, b, c]) { return [a, c, -b]; }

if (!customElements.get("ued-viewer")) customElements.define("ued-viewer", UedViewer);
