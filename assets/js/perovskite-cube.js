// <perovskite-cube> : interactive 3D view of a perovskite built from a cube file,
// with an optional isosurface of the cube's volumetric data (e.g. a wavefunction).
//
// Usage (no build step; Three.js comes from a CDN):
//   <script type="module" src="/assets/js/perovskite-cube.js"></script>
//   <perovskite-cube src="/assets/data/cspbbr3-homo/" style="width:520px;height:520px"></perovskite-cube>
//
// `src` is a folder made by tools/cube_to_web.py (structure.json + field.bin).
// B-site atoms (Pb, Sn) get BX6 octahedra drawn from their six nearest halides.
// Drag to rotate; it spins slowly on its own and resumes a few seconds after you let go.
//
// The octahedra are hidden while the isosurface is shown.
//
// Optional attributes:
//   isosurface         start with the isosurface shown
//   no-toggle          hide the isosurface button
//   isovalue="0.0036"  override the suggested isovalue from structure.json
//   label="HOMO"       text on the toggle button (default "Isosurface")
//   zoom, no-autorotate, speed="1.2"   as in <perovskite-viewer>
import * as THREE from "https://esm.sh/three@0.170.0";
import { OrbitControls } from "https://esm.sh/three@0.170.0/examples/jsm/controls/OrbitControls.js";
import { MarchingCubes } from "https://esm.sh/three@0.170.0/examples/jsm/objects/MarchingCubes.js";

// Same look as <perovskite-viewer>; sizes are fractions of the mean B-X distance.
const STYLE = {
    octa:  { color: "#d3d5d9", back: 0.2, front: 0.3 },
    B:     { color: "#8e8e94", r: 0.13 },   // Pb / Sn
    X:     { color: "#5cc45a", r: 0.095 },  // Br / I / Cl
    A:     { color: "#22d3ee", r: 0.2 },    // Cs (smaller than the 2x2x2 viewer: there are many)
    pos:   "#f0605d",                       // isosurface, positive lobe
    neg:   "#4f7cff",                       // isosurface, negative lobe
    isoOpacity: 0.55
};
const B_SITE = new Set(["Pb", "Sn", "Ge"]);
const X_SITE = new Set(["Br", "I", "Cl", "F"]);

const CSS = `
perovskite-cube { display: block; position: relative; touch-action: none; cursor: grab; }
perovskite-cube canvas { display: block; width: 100%; height: 100%; }
perovskite-cube .pc-toggle {
    position: absolute; right: 0.75rem; bottom: 0.75rem;
    display: inline-flex; align-items: center; gap: 0.45rem;
    font: 600 0.8rem/1 inherit; font-family: inherit;
    padding: 0.45rem 0.9rem; border-radius: 2rem; cursor: pointer;
    color: var(--text-main, #222); background: var(--card-bg, #fff);
    border: 1px solid var(--card-border, rgba(0,0,0,0.12));
    transition: border-color 160ms, color 160ms;
}
perovskite-cube .pc-toggle:hover { border-color: var(--accent, #215CAF); color: var(--accent, #215CAF); }
perovskite-cube .pc-toggle .pc-dot {
    width: 0.65rem; height: 0.65rem; border-radius: 50%;
    background: linear-gradient(90deg, ${STYLE.pos} 50%, ${STYLE.neg} 50%); opacity: 0.35;
}
perovskite-cube .pc-toggle[aria-pressed="true"] .pc-dot { opacity: 1; }
perovskite-cube .pc-status {
    position: absolute; inset: 0; display: grid; place-items: center;
    font-size: 0.85rem; color: var(--text-sub, #888); pointer-events: none;
}`;

class PerovskiteCube extends HTMLElement {
    connectedCallback() {
        if (this._started) return;
        this._started = true;
        if (!document.getElementById("perovskite-cube-css")) {
            const style = document.createElement("style");
            style.id = "perovskite-cube-css";
            style.textContent = CSS;
            document.head.appendChild(style);
        }
        if (!this.style.height && this.clientHeight === 0) this.style.height = "520px";

        this._status = document.createElement("div");
        this._status.className = "pc-status";
        this._status.textContent = "Loading…";
        this.appendChild(this._status);

        let src = this.getAttribute("src") || "";
        if (src && !src.endsWith("/")) src += "/";
        this._src = src;
        fetch(src + "structure.json")
            .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
            .then((data) => this._build(data))
            .catch((err) => { this._status.textContent = "Could not load structure"; console.error(err); });
    }

    _build(data) {
        this._status.remove();
        const atoms = data.atoms.map(([el, x, y, z]) => ({ el, p: new THREE.Vector3(x, y, z) }));

        // --- renderer / scene / camera ---
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setClearColor(0x000000, 0);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.prepend(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(35, 1, 1, 2000);
        scene.add(new THREE.AmbientLight(0xffffff, 0.9));
        const key = new THREE.DirectionalLight(0xffffff, 1.6);
        key.position.set(5, 8, 6);
        const fill = new THREE.DirectionalLight(0xffffff, 0.6);
        fill.position.set(-6, -3, -4);
        // lights follow the camera so the shading stays the same while it spins
        camera.add(key, fill);
        scene.add(camera);

        // Everything is centred on the structure's centre so it spins in place.
        const center = new THREE.Box3().setFromPoints(atoms.map((a) => a.p)).getCenter(new THREE.Vector3());
        const group = new THREE.Group();
        group.position.copy(center).negate();
        scene.add(group);

        // --- octahedra: each B atom + its six nearest X atoms ---
        const bAtoms = atoms.filter((a) => B_SITE.has(a.el));
        const xAtoms = atoms.filter((a) => X_SITE.has(a.el));
        const aAtoms = atoms.filter((a) => !B_SITE.has(a.el) && !X_SITE.has(a.el));
        const tris = [];
        let bondSum = 0, bondN = 0;
        for (const b of bAtoms) {
            const near = xAtoms
                .map((x) => ({ x, d: x.p.distanceTo(b.p) }))
                .sort((u, v) => u.d - v.d)
                .slice(0, 6);
            near.forEach((n) => { bondSum += n.d; bondN++; });
            // sort the six corners into +x,-x,+y,-y,+z,-z by direction from the centre
            const corner = {};
            for (const { x } of near) {
                const d = x.p.clone().sub(b.p);
                const ax = ["x", "y", "z"].reduce((m, k) => (Math.abs(d[k]) > Math.abs(d[m]) ? k : m), "x");
                corner[ax + (d[ax] > 0 ? "+" : "-")] = x.p;
            }
            if (Object.keys(corner).length !== 6) continue; // badly distorted: skip
            for (const sx of ["+", "-"]) for (const sy of ["+", "-"]) for (const sz of ["+", "-"]) {
                let p1 = corner["x" + sx], p2 = corner["y" + sy], p3 = corner["z" + sz];
                const n = p2.clone().sub(p1).cross(p3.clone().sub(p1));
                const mid = p1.clone().add(p2).add(p3).divideScalar(3).sub(b.p);
                if (n.dot(mid) < 0) [p2, p3] = [p3, p2]; // keep faces pointing outwards
                tris.push(p1, p2, p3);
            }
        }
        const bond = bondN ? bondSum / bondN : 1;

        const octaGeo = new THREE.BufferGeometry().setFromPoints(tris);
        octaGeo.computeVertexNormals();
        const octaBack = new THREE.MeshPhongMaterial({
            color: STYLE.octa.color, flatShading: true, transparent: true, opacity: STYLE.octa.back,
            side: THREE.BackSide, depthWrite: false, shininess: 40
        });
        const octaFront = octaBack.clone();
        octaFront.side = THREE.FrontSide;
        octaFront.opacity = STYLE.octa.front;
        const back = new THREE.Mesh(octaGeo, octaBack);
        const front = new THREE.Mesh(octaGeo, octaFront);
        back.renderOrder = 1;
        front.renderOrder = 2;
        group.add(back, front);

        // --- atoms (instanced: hundreds of spheres in three draw calls) ---
        const sphere = new THREE.SphereGeometry(1, 24, 16);
        const m4 = new THREE.Matrix4();
        const addAtoms = (list, style, onTop) => {
            if (!list.length) return;
            const mat = new THREE.MeshStandardMaterial({ color: style.color, roughness: 0.35, metalness: 0.1 });
            if (onTop) { mat.transparent = true; mat.opacity = 1; } // drawn after the faces, as before
            const mesh = new THREE.InstancedMesh(sphere, mat, list.length);
            const r = style.r * bond;
            list.forEach((a, i) => mesh.setMatrixAt(i, m4.makeScale(r, r, r).setPosition(a.p)));
            if (onTop) mesh.renderOrder = 5;
            group.add(mesh);
        };
        addAtoms(bAtoms, STYLE.B, true);
        addAtoms(xAtoms, STYLE.X, false);
        addAtoms(aAtoms, STYLE.A, false);

        // --- isosurface (built the first time it is switched on) ---
        const iso = new THREE.Group();
        iso.visible = false;
        group.add(iso);
        let isoBuilt = false;
        const isovalue = parseFloat(this.getAttribute("isovalue")) || data.isovalue;
        const buildIso = async () => {
            const buf = await fetch(this._src + "field.bin").then((r) => r.arrayBuffer());
            const q = new Int8Array(buf);
            const [nx, ny, nz] = data.grid.size;
            const n = Math.max(nx, ny, nz);       // MarchingCubes wants a cubic grid
            const step = data.grid.step[0];
            const o = data.grid.origin;
            for (const [sign, color] of [[1, STYLE.pos], [-1, STYLE.neg]]) {
                // Translucent front faces that still write depth: the (opaque) atoms
                // show through, while nearer lobes cover farther ones, so neither
                // colour wins just because of draw order.
                const mc = new MarchingCubes(n, new THREE.MeshStandardMaterial({
                    color, roughness: 0.45, metalness: 0.05, side: THREE.FrontSide,
                    transparent: true, opacity: STYLE.isoOpacity, depthWrite: true
                }), false, false, 200000);
                mc.renderOrder = 3;
                const f = mc.field;
                for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
                    const v = q[x + nx * (y + ny * z)] / 127;
                    f[x + n * (y + n * z)] = sign * Math.sign(v) * v * v * data.vmax;
                }
                mc.isolation = isovalue;
                mc.update();
                // MarchingCubes spans -1..1 with grid index i at (i - n/2) / (n/2)
                const half = n / 2;
                mc.scale.setScalar(half * step);
                mc.position.set(o[0] + half * step, o[1] + half * step, o[2] + half * step);
                iso.add(mc);
            }
            isoBuilt = true;
        };

        // The octahedra are hidden while the isosurface is shown, so the lobes are easy to see.
        const showIso = (on) => {
            iso.visible = on;
            back.visible = front.visible = !on;
        };

        if (!this.hasAttribute("no-toggle")) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "pc-toggle";
            btn.setAttribute("aria-pressed", "false");
            btn.innerHTML = '<span class="pc-dot" aria-hidden="true"></span>' + (this.getAttribute("label") || "Isosurface");
            btn.addEventListener("pointerdown", (e) => e.stopPropagation());
            btn.addEventListener("click", async () => {
                const on = btn.getAttribute("aria-pressed") !== "true";
                btn.setAttribute("aria-pressed", on ? "true" : "false");
                if (on && !isoBuilt) { btn.disabled = true; await buildIso(); btn.disabled = false; }
                showIso(on);
            });
            this.appendChild(btn);
            this._toggle = btn;
        }
        if (this.hasAttribute("isosurface")) {
            if (this._toggle) this._toggle.click();
            else buildIso().then(() => showIso(true));
        }

        // --- camera distance from the structure's size ---
        const radius = new THREE.Box3().setFromPoints(atoms.map((a) => a.p)).getBoundingSphere(new THREE.Sphere()).radius;
        const baseDist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.02;
        camera.position.set(0.55, 0.42, 0.72).normalize().multiplyScalar(baseDist);

        // --- controls ---
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.enablePan = false;
        controls.enableZoom = this.hasAttribute("zoom");
        controls.minDistance = baseDist * 0.4;
        controls.maxDistance = baseDist * 2;
        controls.autoRotate = !this.hasAttribute("no-autorotate");
        controls.autoRotateSpeed = parseFloat(this.getAttribute("speed")) || 1.2;
        let idleTimer;
        controls.addEventListener("start", () => {
            clearTimeout(idleTimer);
            controls.autoRotate = false;
            this.style.cursor = "grabbing";
        });
        controls.addEventListener("end", () => {
            this.style.cursor = "";
            if (this.hasAttribute("no-autorotate")) return;
            idleTimer = setTimeout(() => { controls.autoRotate = true; }, 2500);
        });

        // --- sizing ---
        const resize = () => {
            const w = this.clientWidth || 1, h = this.clientHeight || 1;
            renderer.setSize(w, h, false);
            camera.aspect = w / h;
            camera.position.setLength(baseDist * Math.max(1, 1 / camera.aspect));
            camera.updateProjectionMatrix();
        };
        this._ro = new ResizeObserver(resize);
        this._ro.observe(this);
        resize();

        // --- loop (paused while off-screen) ---
        let visible = true;
        this._io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
        this._io.observe(this);
        renderer.setAnimationLoop(() => {
            if (!visible) return;
            controls.update();
            renderer.render(scene, camera);
        });

        this._renderer = renderer;
        this._scene = scene;
        this._controls = controls;
        this._idle = () => clearTimeout(idleTimer);
    }

    disconnectedCallback() {
        if (!this._renderer) return;
        this._idle();
        this._ro.disconnect();
        this._io.disconnect();
        this._controls.dispose();
        this._renderer.setAnimationLoop(null);
        this._renderer.dispose();
        this._renderer.domElement.remove();
        this._renderer = null;
        this._started = false;
    }
}

if (!customElements.get("perovskite-cube")) customElements.define("perovskite-cube", PerovskiteCube);
