/* Motion layer for the site: smooth scroll (Lenis), the full-width display
   headline, and the 3D product (a laptop + phone showing a website) that sits
   in a sticky stage and explodes into its layers as you scroll.
   Edit here, then run `npm run build` to regenerate /motion.js. */
import Lenis from 'lenis';
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, InstancedMesh, Object3D,
  MeshStandardMaterial, MeshBasicMaterial, PlaneGeometry, BoxGeometry,
  DirectionalLight, PMREMGenerator, CanvasTexture, SRGBColorSpace,
  ACESFilmicToneMapping, PCFShadowMap, Color, MathUtils,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* The three-color palette, plus shades mixed from it */
const PAPER = '#ffffff', INK = '#0f1115', ACCENT = '#2754ff';
const mix = (a, b, t) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return '#' + x.map((v, i) => Math.round(v * t + y[i] * (1 - t)).toString(16).padStart(2, '0')).join('');
};
const SOFT = mix(INK, PAPER, 0.68), LINE = mix(INK, PAPER, 0.13);

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = MathUtils.lerp;

/* ---------- smooth scroll ---------- */
let lenis = null;
if (!reduce) {
  lenis = new Lenis({ autoRaf: true, lerp: 0.09, anchors: { offset: -90 } });
  // a modal dialog must scroll on its own, and the page must stay put behind it
  const sync = () => (document.querySelector('dialog[open]') ? lenis.stop() : lenis.start());
  const mo = new MutationObserver(sync);
  document.querySelectorAll('dialog').forEach((d) => {
    d.setAttribute('data-lenis-prevent', '');
    mo.observe(d, { attributes: true, attributeFilter: ['open'] });
  });
}

/* ---------- display headline: every line spans the full width ---------- */
const title = document.getElementById('heroTitle');
if (title) {
  const words = [...title.querySelectorAll('.w')];
  let mode = '';
  const fit = () => {
    const wide = innerWidth >= 720;
    const next = wide ? 'wide' : 'narrow';
    if (next !== mode) {
      mode = next;
      const groups = wide ? [[0, 1], [2, 3]] : [[0], [1], [2], [3]];
      title.replaceChildren(...groups.map((g) => {
        const line = document.createElement('span');
        line.className = 'line';
        g.forEach((i, k) => { if (k) line.append(' '); line.append(words[i]); });
        return line;
      }));
    }
    const cs = getComputedStyle(title);
    const avail = title.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    title.querySelectorAll('.line').forEach((line) => {
      line.style.fontSize = '200px';
      const w = line.getBoundingClientRect().width || 1;
      line.style.fontSize = Math.max(36, Math.floor((199 * avail) / w * 10) / 10) + 'px';
    });
    title.classList.add('fitted');
  };
  fit();
  (document.fonts ? document.fonts.load('300 100px "Frank Ruhl Libre"').then(() => document.fonts.ready) : Promise.resolve()).then(fit, fit);
  let raf = 0;
  addEventListener('resize', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fit); });
}

/* ---------- parallax: every [data-speed] element moves at its own rate ----------
   speed 1 = normal scroll, below 1 lags behind, above 1 runs ahead */
if (!reduce) {
  const items = () => [...document.querySelectorAll('[data-speed]')].map((el) => ({ el, speed: parseFloat(el.dataset.speed) || 1, y: 0 }));
  let list = items();
  setTimeout(() => { list = items(); }, 0); // app.js renders the service tiles after this file loads
  const tick = () => {
    const mid = innerHeight / 2;
    for (const it of list) {
      const r = it.el.getBoundingClientRect();
      if (r.bottom < -innerHeight || r.top > innerHeight * 2) continue;
      const center = r.top - it.y + r.height / 2;       // where it would be without parallax
      const start = center + scrollY;                   // its center at the top of the page
      // things on the first screen start in place and drift as you scroll; the rest settle at mid-screen
      const off = start < innerHeight ? -scrollY : center - mid;
      const y = Math.max(-140, Math.min(140, off * (1 - it.speed)));
      if (Math.abs(y - it.y) > 0.1) { it.y = y; it.el.style.translate = `0 ${y.toFixed(1)}px`; }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ---------- magnetic buttons: pulled toward the pointer, label pulled a bit more ---------- */
if (!reduce && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  const mags = [...document.querySelectorAll('[data-magnetic]')].map((el) => ({ el, label: el.querySelector('.mag'), x: 0, y: 0, tx: 0, ty: 0 }));
  let px = -1e4, py = -1e4, raf = 0;
  const step = () => {
    let moving = false;
    for (const m of mags) {
      const r = m.el.getBoundingClientRect();
      const cx = r.left - m.x + r.width / 2, cy = r.top - m.y + r.height / 2;
      const dx = px - cx, dy = py - cy, reach = Math.max(r.width, r.height) * 0.95;
      const inside = Math.hypot(dx / (r.width / 2 + reach), dy / (r.height / 2 + reach)) < 1;
      m.tx = inside ? dx * 0.32 : 0; m.ty = inside ? dy * 0.38 : 0;
      m.x += (m.tx - m.x) * 0.18; m.y += (m.ty - m.y) * 0.18;
      if (Math.abs(m.tx - m.x) > 0.05 || Math.abs(m.ty - m.y) > 0.05) moving = true;
      m.el.style.translate = `${m.x.toFixed(2)}px ${m.y.toFixed(2)}px`;
      if (m.label) m.label.style.translate = `${(m.x * 0.35).toFixed(2)}px ${(m.y * 0.35).toFixed(2)}px`;
    }
    raf = moving ? requestAnimationFrame(step) : 0;
  };
  addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(step); }, { passive: true });
  document.addEventListener('pointerleave', () => { px = py = -1e4; if (!raf) raf = requestAnimationFrame(step); });
}

/* ---------- nav turns dark while it sits over the dark stage ---------- */
const stage = document.querySelector('.stage');
const nav = document.querySelector('.top');
const navTone = () => {
  if (!stage || !nav) return;
  document.documentElement.classList.toggle('on-dark', stage.getBoundingClientRect().bottom > nav.offsetHeight);
};
navTone();
addEventListener('scroll', navTone, { passive: true });

/* ---------- 3D product ---------- */
const canvas = document.getElementById('scene');
if (canvas && stage) startScene().catch(() => document.documentElement.classList.add('no-webgl'));

async function startScene() {
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    document.documentElement.classList.add('no-webgl');
    return;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;

  /* studio lighting: a soft key from front-left, a weak fill, and two rim
     lights behind the product that draw its edges against the dark ground */
  const key = new DirectionalLight(PAPER, 2.6);
  key.position.set(-4, 6, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
  key.shadow.bias = -0.0005;
  key.shadow.radius = 4;
  const fill = new DirectionalLight(PAPER, 0.5);
  fill.position.set(5, 1.5, 4);
  const rim = new DirectionalLight(PAPER, 3.2);
  rim.position.set(3.5, 4, -6);
  const rimAccent = new DirectionalLight(ACCENT, 2.4);
  rimAccent.position.set(-5, 2, -4);
  scene.add(key, fill, rim, rimAccent);

  const camera = new PerspectiveCamera(28, 1, 0.1, 100);

  /* textures for the website layers */
  await (document.fonts ? Promise.all([document.fonts.load('800 40px Heebo'), document.fonts.load('400 40px Heebo')]).catch(() => {}) : null);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const tex = (c) => { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = maxAniso; return t; };
  const laptopLayers = ['bg', 'nav', 'hero', 'cards', 'note'].map((k) => tex(drawLayer(k, 1600, 1000, false)));
  const phoneLayers = ['bg', 'nav', 'hero', 'cards', 'note'].map((k) => tex(drawLayer(k, 500, 1080, true)));

  /* materials */
  const alu = new MeshStandardMaterial({ color: mix(INK, PAPER, 0.28), metalness: 0.92, roughness: 0.32 });
  const darkMetal = new MeshStandardMaterial({ color: INK, metalness: 0.75, roughness: 0.38 });
  const bezelMat = new MeshStandardMaterial({ color: INK, metalness: 0.1, roughness: 0.25 });
  const keyMat = new MeshStandardMaterial({ color: mix(INK, PAPER, 0.92), metalness: 0.2, roughness: 0.6 });
  const padMat = new MeshStandardMaterial({ color: mix(INK, PAPER, 0.34), metalness: 0.85, roughness: 0.22 });
  const shadowy = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

  const product = new Group();
  scene.add(product);

  /* laptop */
  const laptop = new Group();
  product.add(laptop);
  const base = shadowy(new Mesh(new RoundedBoxGeometry(3.2, 0.12, 2.2, 4, 0.05), alu));
  base.position.y = 0.06;
  const deck = shadowy(new Mesh(new BoxGeometry(2.86, 0.012, 1.06), bezelMat));
  deck.position.set(0, 0.126, -0.36);
  const pad = shadowy(new Mesh(new BoxGeometry(1.1, 0.008, 0.64), padMat));
  pad.position.set(0, 0.124, 0.6);
  const COLS = 13, ROWS = 5, keyGeo = new RoundedBoxGeometry(0.19, 0.045, 0.17, 2, 0.02);
  const keys = new InstancedMesh(keyGeo, keyMat, COLS * ROWS);
  keys.castShadow = true;
  const keyBase = [], keyLift = [], dummy = new Object3D();
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    keyBase.push([(c - (COLS - 1) / 2) * 0.212, 0.15, -0.36 + (r - (ROWS - 1) / 2) * 0.198]);
    keyLift.push(0.75 + 0.5 * (((c * 7 + r * 13) % 10) / 10));
  }
  laptop.add(base, deck, pad, keys);

  const lid = new Group();
  lid.position.set(0, 0.12, -1.08);
  laptop.add(lid);
  const shell = shadowy(new Mesh(new RoundedBoxGeometry(3.2, 2.08, 0.06, 4, 0.03), alu));
  shell.position.set(0, 1.04, -0.03);
  const bezel = new Mesh(new PlaneGeometry(3.12, 2.0), bezelMat);
  bezel.position.set(0, 1.05, 0.002);
  lid.add(shell, bezel);
  const lidPlanes = laptopLayers.map((t, i) => {
    const m = new Mesh(new PlaneGeometry(2.96, 1.85), new MeshBasicMaterial({ map: t, transparent: true, toneMapped: false }));
    m.position.set(0, 1.08, 0.006 + i * 0.002);
    m.renderOrder = i + 1;
    lid.add(m);
    return m;
  });

  /* phone */
  const phone = new Group();
  phone.position.set(2.05, 0, 0.75);
  product.add(phone);
  const pBody = shadowy(new Mesh(new RoundedBoxGeometry(0.92, 1.9, 0.09, 4, 0.12), darkMetal));
  pBody.position.y = 0.95;
  phone.add(pBody);
  const phonePlanes = phoneLayers.map((t, i) => {
    const m = new Mesh(new PlaneGeometry(0.82, 1.77), new MeshBasicMaterial({ map: t, transparent: true, toneMapped: false }));
    m.position.set(0, 0.95, 0.047 + i * 0.002);
    m.renderOrder = i + 1;
    phone.add(m);
    return m;
  });

  /* scroll state */
  const chapters = [...document.querySelectorAll('.chapter')];
  const bentoSlide = document.querySelector('.bento-slide');
  const cur = { t: 0, active: -1, g: 0 };
  const target = { t: 0, g: 0 };
  /* parallax inside the model: each website layer travels at its own speed */
  const SPEED = [0, 0.7, 1.35, 2.1, 3.0];
  const opac = lidPlanes.map(() => 1);

  const readScroll = () => {
    const r = stage.getBoundingClientRect();
    const span = Math.max(1, r.height - innerHeight);
    target.t = clamp01(-r.top / span);
    if (bentoSlide) target.g = clamp01((innerHeight - bentoSlide.getBoundingClientRect().top) / innerHeight);
    let best = -1, bestD = Infinity;
    chapters.forEach((ch, i) => {
      const b = ch.getBoundingClientRect();
      const d = Math.abs(b.top + b.height / 2 - innerHeight / 2);
      if (d < bestD && d < innerHeight * 0.6) { bestD = d; best = i; }
    });
    cur.active = best;
  };

  let W = 1, H = 1;
  const resize = () => {
    W = canvas.clientWidth; H = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, W < 720 ? 1.75 : 2));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const apply = (time) => {
    const t = cur.t;
    const g = cur.g;                           // services grid coming in: settle behind the glass
    const p = smooth(0.06, 0.32, t) * (1 - 0.55 * g); // explode amount
    const drift = (t - 0.5) * p;               // vertical parallax between layers
    const s = smooth(0.0, 0.18, t);            // hero -> chapters framing
    const wide = W / H > 1.05;

    /* the product */
    product.rotation.y = lerp(-0.5, 0.62, smooth(0.0, 0.4, t)) + t * 0.12;
    product.rotation.x = lerp(0, 0.06, p);
    product.position.y = reduce ? 0 : Math.sin(time * 0.0008) * 0.03;
    lid.rotation.x = lerp(-0.26, -0.18, p);
    lid.position.y = 0.12 + 0.18 * p;
    lidPlanes.forEach((m, i) => {
      m.position.z = 0.006 + i * 0.002 + 0.5 * p * SPEED[i];
      m.position.y = 1.08 + 0.16 * drift * SPEED[i];
    });
    deck.position.y = 0.126 + 0.1 * p;
    pad.position.y = 0.124 + 0.16 * p;
    for (let i = 0; i < keyBase.length; i++) {
      const [x, y, z] = keyBase[i];
      dummy.position.set(x, y + 0.26 * p * keyLift[i], z);
      dummy.updateMatrix();
      keys.setMatrixAt(i, dummy.matrix);
    }
    keys.instanceMatrix.needsUpdate = true;
    phone.position.x = 2.05 + 0.55 * p;
    phone.position.y = 0.2 * p;
    phone.rotation.y = lerp(-0.42, -0.2, p);
    phonePlanes.forEach((m, i) => {
      m.position.z = 0.047 + i * 0.002 + 0.28 * p * SPEED[i];
      m.position.y = 0.95 + 0.1 * drift * SPEED[i];
    });

    /* the layer that the current chapter talks about stays bright */
    const focus = cur.active >= 0 ? cur.active + 1 : -1;
    lidPlanes.forEach((m, i) => {
      const goal = focus < 0 || g > 0.3 ? 1 : (i === focus ? 1 : 0.22);
      opac[i] = reduce ? goal : lerp(opac[i], goal, 0.12);
      m.material.opacity = opac[i];
      phonePlanes[i].material.opacity = opac[i];
    });

    /* camera: product sits beside the text on wide screens, above it on phones */
    const dist = (wide ? 11 : 11 * Math.min(2.1, 1.2 / (W / H))) * (1 + 0.14 * p) * (1 + 0.3 * g) * lerp(wide ? 1.2 : 1, 1, s);
    camera.position.set(0, 2.5 + 0.6 * p, dist);
    camera.lookAt(0.3, 0.95, 0);
    const heroX = wide ? 0.22 : 0, heroY = wide ? 0.25 : 0.3;
    const chapX = wide ? 0.21 : 0, chapY = wide ? 0.0 : 0.22;
    const ox = lerp(lerp(heroX, chapX, s), 0, g), oy = lerp(lerp(heroY, chapY, s), 0, g);
    camera.setViewOffset(W, H, ox * W, oy * H, W, H);
    camera.updateProjectionMatrix();
  };

  /* render only while the stage is on screen */
  let running = false, raf = 0;
  const loop = (time) => {
    readScroll();
    cur.t = reduce ? target.t : lerp(cur.t, target.t, 0.14);
    cur.g = reduce ? target.g : lerp(cur.g, target.g, 0.14);
    apply(time);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  };
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !running) { running = true; raf = requestAnimationFrame(loop); }
    else if (!e.isIntersecting && running) { running = false; cancelAnimationFrame(raf); }
  }).observe(stage);

  readScroll(); cur.t = target.t; apply(0); renderer.render(scene, camera);
  document.documentElement.classList.add('webgl-ready');
}

/* ---------- the website shown on the screens, one canvas per layer ---------- */
function drawLayer(kind, W, H, phone) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.direction = 'rtl';
  x.textBaseline = 'middle';
  const rr = (a, b, w, h, r, fill, stroke) => {
    x.beginPath(); x.roundRect(a, b, w, h, r);
    if (fill) { x.fillStyle = fill; x.fill(); }
    if (stroke) { x.strokeStyle = stroke; x.lineWidth = 3; x.stroke(); }
  };
  const text = (s, px, weight, color, a, b, align = 'right') => {
    x.font = `${weight} ${px}px Heebo, Arial, sans-serif`;
    x.fillStyle = color; x.textAlign = align; x.fillText(s, a, b);
  };
  const bar = (a, b, w, h, color) => rr(a - w, b, w, h, h / 2, color);
  const m = phone ? 30 : 60;

  if (kind === 'bg') {
    rr(0, 0, W, H, 0, PAPER);
    if (!phone) { bar(W - m, H - 60, 300, 14, LINE); bar(W - m - 340, H - 60, 180, 14, LINE); }
  }
  if (kind === 'nav') {
    rr(0, 0, W, 110, 0, PAPER);
    rr(0, 108, W, 3, 0, LINE);
    rr(W - m - 56, 27, 56, 56, 14, INK);
    text('ר', 32, 800, PAPER, W - m - 28, 56, 'center');
    text('רועי לוי', phone ? 34 : 38, 800, INK, W - m - 76, 56);
    if (phone) {
      [36, 54, 72].forEach((y) => rr(m, y - 3, 44, 6, 3, INK));
    } else {
      [0, 1, 2, 3].forEach((i) => bar(W - 520 - i * 150, 49, 110, 14, LINE));
      rr(m, 27, 240, 56, 14, ACCENT);
      text('ייעוץ בחינם', 26, 800, PAPER, m + 120, 56, 'center');
    }
  }
  if (kind === 'hero') {
    const top = phone ? 140 : 150, h = phone ? 420 : 400;
    rr(m, top, W - m * 2, h, phone ? 26 : 30, ACCENT);
    if (phone) {
      text('אתר שמביא', 52, 800, PAPER, W - m - 30, top + 80);
      text('לקוחות', 52, 800, PAPER, W - m - 30, top + 145);
      bar(W - m - 30, top + 200, 300, 14, 'rgba(255,255,255,.6)');
      bar(W - m - 30, top + 230, 220, 14, 'rgba(255,255,255,.6)');
      rr(W - m - 30 - 260, top + 300, 260, 70, 16, PAPER);
      text('לייעוץ בחינם', 28, 800, ACCENT, W - m - 30 - 130, top + 335, 'center');
    } else {
      text('אתר שמביא לקוחות', 84, 800, PAPER, W - m - 60, top + 110);
      bar(W - m - 60, top + 190, 620, 18, 'rgba(255,255,255,.6)');
      bar(W - m - 60, top + 228, 460, 18, 'rgba(255,255,255,.6)');
      rr(W - m - 60 - 300, top + 290, 300, 70, 16, PAPER);
      text('לייעוץ בחינם', 30, 800, ACCENT, W - m - 60 - 150, top + 325, 'center');
    }
  }
  if (kind === 'cards') {
    const cards = phone
      ? [[m, 600, W - m * 2, 160], [m, 780, W - m * 2, 160]]
      : [0, 1, 2].map((i) => [W - m - 460 - i * 510, 600, 460, 300]);
    cards.forEach(([a, b, w, h]) => {
      rr(a, b, w, h, 22, PAPER, LINE);
      rr(a + w - 30 - 56, b + 28, 56, 56, 14, null, INK);
      bar(a + w - 30, b + (phone ? 104 : 118), phone ? 220 : 260, 22, INK);
      bar(a + w - 30, b + (phone ? 136 : 168), phone ? 300 : 360, 14, LINE);
      if (!phone) bar(a + w - 30, b + 198, 280, 14, LINE);
    });
  }
  if (kind === 'note') {
    if (phone) {
      rr(m, 970, W - m * 2, 84, 42, ACCENT);
      text('שליחת וואטסאפ', 30, 800, PAPER, W / 2, 1012, 'center');
    } else {
      const a = 80, b = 790, w = 600, h = 140;
      rr(a, b, w, h, 28, PAPER, LINE);
      x.beginPath(); x.arc(a + w - 70, b + h / 2, 38, 0, Math.PI * 2); x.fillStyle = ACCENT; x.fill();
      x.beginPath(); x.moveTo(a + w - 88, b + h / 2); x.lineTo(a + w - 75, b + h / 2 + 14); x.lineTo(a + w - 50, b + h / 2 - 14);
      x.strokeStyle = PAPER; x.lineWidth = 8; x.lineCap = 'round'; x.lineJoin = 'round'; x.stroke();
      text('פנייה חדשה מהאתר', 36, 800, INK, a + w - 130, b + 50);
      text('מבקש הצעת מחיר, לפני דקה', 28, 400, SOFT, a + w - 130, b + 96);
    }
  }
  return c;
}
