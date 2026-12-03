// <perovskite-viewer> : an interactive 3D CsBX3 perovskite block.
//
// Usage (no build step; Three.js comes from a CDN):
//   <script type="module" src="/assets/js/perovskite.js"></script>
//   <perovskite-viewer style="width:400px;height:400px"></perovskite-viewer>
//
// Shows a 2x2x2 block of corner-sharing BX6 octahedra with one Cs (A-site)
// atom in the central cavity. The background is transparent. Drag to rotate;
// it spins slowly on its own and resumes a few seconds after you let go.
//
// Optional attributes:
//   zoom            allow mouse-wheel / pinch zoom (off by default so the page scrolls)
//   no-autorotate   don't spin on its own
//   speed="1.2"     auto-rotate speed (Three.js units, default 1.2)
//   a-color, b-color, x-color, octa-color   any CSS colour string
import * as THREE from "https://esm.sh/three@0.170.0";
import { OrbitControls } from "https://esm.sh/three@0.170.0/examples/jsm/controls/OrbitControls.js";

const DEFAULTS = {
    "a-color": "#22d3ee",    // Cs (cyan)
    "b-color": "#2f2f33",    // B-site (dark grey)
    "x-color": "#5cc45a",    // X-site (green)
    "octa-color": "#b9bcc2"  // octahedra (light grey, translucent)
};

class PerovskiteViewer extends HTMLElement {
    connectedCallback() {
        if (this._renderer) return;
        if (!this.style.display) this.style.display = "block";
        if (!this.style.position) this.style.position = "relative";
        if (!this.style.height && this.clientHeight === 0) this.style.height = "400px";
        this.style.touchAction = "none";
        this.style.cursor = "grab";

        const opt = (name) => this.getAttribute(name) || DEFAULTS[name];

        // --- renderer / scene / camera ---
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setClearColor(0x000000, 0);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.domElement.style.display = "block";
        renderer.domElement.style.width = "100%";
        renderer.domElement.style.height = "100%";
        this.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
        camera.position.set(7.5, 5.5, 9.5);

        scene.add(new THREE.AmbientLight(0xffffff, 0.9));
        const key = new THREE.DirectionalLight(0xffffff, 1.6);
        key.position.set(5, 8, 6);
        scene.add(key);
        const fill = new THREE.DirectionalLight(0xffffff, 0.6);
        fill.position.set(-6, -3, -4);
        scene.add(fill);

        // --- structure ---
        // Lattice constant 2: B atoms sit at (±1, ±1, ±1), X atoms halfway
        // between neighbouring B atoms (shared corners), Cs at the origin.
        const group = new THREE.Group();
        scene.add(group);

        const octaGeo = new THREE.OctahedronGeometry(1, 0); // vertices on the axes
        const octaColor = new THREE.Color(opt("octa-color"));
        // Two passes (back faces, then front faces) so the translucent
        // facets layer cleanly when seen through one another.
        const octaBack = new THREE.MeshPhongMaterial({
            color: octaColor, flatShading: true, transparent: true, opacity: 0.4,
            side: THREE.BackSide, depthWrite: false, shininess: 40
        });
        const octaFront = octaBack.clone();
        octaFront.side = THREE.FrontSide;
        // Slightly more solid faces on a dark page, so the octahedra still read
        // as light grey. Follows the site's light-mode / dark-mode class on <html>, live.
        const applyTheme = () => {
            const dark = document.documentElement.classList.contains("dark-mode");
            octaBack.opacity = dark ? 0.45 : 0.4;
            octaFront.opacity = dark ? 0.62 : 0.55;
        };
        applyTheme();
        this._mo = new MutationObserver(applyTheme);
        this._mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

        const sphere = new THREE.SphereGeometry(1, 40, 28);
        const atomMat = (c) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c), roughness: 0.35, metalness: 0.1 });
        // The B-site atoms are drawn after the translucent faces (which don't
        // write depth) so they stay crisp dark grey, as in the drawing, rather
        // than being washed out by the face in front of them.
        const bMat = atomMat(opt("b-color"));
        bMat.transparent = true;
        bMat.opacity = 1;
        const xMat = atomMat(opt("x-color"));
        const aMat = atomMat(opt("a-color"));

        const bPos = [];
        for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) bPos.push([x, y, z]);

        const xSet = new Map();
        for (const [x, y, z] of bPos) {
            const back = new THREE.Mesh(octaGeo, octaBack);
            const front = new THREE.Mesh(octaGeo, octaFront);
            back.renderOrder = 1; front.renderOrder = 2;
            for (const m of [back, front]) { m.position.set(x, y, z); group.add(m); }

            const b = new THREE.Mesh(sphere, bMat);
            b.scale.setScalar(0.13);
            b.renderOrder = 5;
            b.position.set(x, y, z);
            group.add(b);

            for (const [dx, dy, dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
                const p = [x + dx, y + dy, z + dz];
                xSet.set(p.join(","), p);
            }
        }
        for (const [x, y, z] of xSet.values()) {      // 36 shared corners
            const m = new THREE.Mesh(sphere, xMat);
            m.scale.setScalar(0.095);
            m.position.set(x, y, z);
            group.add(m);
        }
        const cs = new THREE.Mesh(sphere, aMat);
        cs.scale.setScalar(0.3);
        group.add(cs);

        // --- controls ---
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.enablePan = false;
        controls.enableZoom = this.hasAttribute("zoom");
        controls.minDistance = 6;
        controls.maxDistance = 25;
        controls.autoRotate = !this.hasAttribute("no-autorotate");
        controls.autoRotateSpeed = parseFloat(this.getAttribute("speed")) || 1.2;

        let idleTimer;
        controls.addEventListener("start", () => {
            clearTimeout(idleTimer);
            controls.autoRotate = false;
            this.style.cursor = "grabbing";
        });
        controls.addEventListener("end", () => {
            this.style.cursor = "grab";
            if (this.hasAttribute("no-autorotate")) return;
            idleTimer = setTimeout(() => { controls.autoRotate = true; }, 2500);
        });

        // --- sizing ---
        const resize = () => {
            const w = this.clientWidth || 1, h = this.clientHeight || 1;
            renderer.setSize(w, h, false);
            camera.aspect = w / h;
            // keep the whole block in frame on narrow (portrait) containers
            camera.position.setLength(11.5 * Math.max(1, 1 / camera.aspect));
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
        this._controls = controls;
        this._idle = () => clearTimeout(idleTimer);
    }

    disconnectedCallback() {
        if (!this._renderer) return;
        this._idle();
        this._ro.disconnect();
        this._io.disconnect();
        this._mo.disconnect();
        this._controls.dispose();
        this._renderer.setAnimationLoop(null);
        this._renderer.dispose();
        this._renderer.domElement.remove();
        this._renderer = null;
    }
}

if (!customElements.get("perovskite-viewer")) customElements.define("perovskite-viewer", PerovskiteViewer);
