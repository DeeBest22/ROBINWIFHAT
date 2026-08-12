import * as THREE from "three";

/* ---------------------------------------------------------------------------
 * Endless runner engine (three.js, no react in here)
 * ------------------------------------------------------------------------- */

export type GameState = "ready" | "running" | "dead";

export interface HudData {
  score: number;
  coins: number;
  hats: number;
  best: number;
  speed: number;
}

// NOTE: the camera sits behind the player looking toward +Z, which mirrors X on
// screen. Lane 0 is drawn on the LEFT of the screen, so it uses +X in world space.
const LANE_X = [2.3, 0, -2.3];
const LX = (i: number) => LANE_X[i] as number;
const TILE_LEN = 24;
const TILE_COUNT = 9;
const GRAVITY = -58;
const JUMP_V = 16.2;
const SLIDE_TIME = 0.62;
const PLAYER_HALF_W = 0.3;
const PLAYER_HALF_L = 0.28;
const RUN_HEIGHT = 1.55;
const SLIDE_HEIGHT = 0.72;
const START_SPEED = 15;
const MAX_SPEED = 36;
const ACCEL = 0.42;

type ObKind = "barrier" | "overhead" | "block" | "train";

interface Obstacle {
  group: THREE.Group;
  kind: ObKind;
  active: boolean;
  lane: number;
  z: number;
  vz: number; // moving trains
  halfW: number;
  halfL: number;
  yMin: number;
  yMax: number;
}

interface Coin {
  mesh: THREE.Object3D;
  spin?: number;
  active: boolean;
  z: number;
  lane: number;
  y: number;
}

function clamp(v: number, a: number, b: number) {
  return v < a ? a : v > b ? b : v;
}

/* ------------------------------- audio ---------------------------------- */
class Sfx {
  private ctx: AudioContext | null = null;
  private ensure() {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx?.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }
  blip(freq: number, dur = 0.09, type: OscillatorType = "triangle", gain = 0.14) {
    const ctx = this.ensure();
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(freq * 1.9, ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur + 0.02);
  }
  coin() {
    this.blip(880, 0.08, "square", 0.09);
  }
  hat() {
    this.blip(660, 0.12, "triangle", 0.13);
    setTimeout(() => this.blip(1320, 0.18, "triangle", 0.11), 90);
  }
  jump() {
    this.blip(320, 0.12, "sine", 0.07);
  }
  slide() {
    this.blip(200, 0.14, "sawtooth", 0.05);
  }
  crash() {
    const ctx = this.ensure();
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(180, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.45);
    g.gain.setValueAtTime(0.22, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.52);
  }
  resume() {
    this.ensure();
  }
}

/* ------------------------------ character -------------------------------- */
export interface Costume {
  id: string;
  name: string;
  suit: number;
  suitDark: number;
  tie: number;
  shirt: number;
  beanie: number;
  shoe: number;
}

export const COSTUMES: Costume[] = [
  {
    id: "robin",
    name: "ROBINWIFHAT",
    suit: 0xd8262f,
    suitDark: 0x8f171d,
    tie: 0xb01a22,
    shirt: 0xf5f6f8,
    beanie: 0xa9712f,
    shoe: 0x6b2b22,
  },
  {
    id: "czar",
    name: "CZAR_ETH",
    suit: 0x4b58c8,
    suitDark: 0x2c3488,
    tie: 0x8fa2ff,
    shirt: 0xe8ecff,
    beanie: 0x2f3a7a,
    shoe: 0x20264a,
  },
  {
    id: "wagmi",
    name: "WAGMI GREEN",
    suit: 0x1fae5a,
    suitDark: 0x11713a,
    tie: 0x9bffca,
    shirt: 0xf2fff7,
    beanie: 0x0f8f49,
    shoe: 0x14432a,
  },
  {
    id: "alpha",
    name: "ALPHA GOLD",
    suit: 0xe4b13a,
    suitDark: 0x9c751b,
    tie: 0x3a2a06,
    shirt: 0xfff6e0,
    beanie: 0x8a5c1c,
    shoe: 0x4a3410,
  },
  {
    id: "money",
    name: "MIDNIGHT MONEY",
    suit: 0x22262f,
    suitDark: 0x14161c,
    tie: 0x00e5ff,
    shirt: 0xdfe6ef,
    beanie: 0x3b2a1c,
    shoe: 0x101216,
  },
];

interface Runner {
  root: THREE.Group;
  body: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  torso: THREE.Mesh;
  head: THREE.Group;
}

/** rolled knit beanie — also used as the collectible */
export function buildBeanie(color = 0xa9712f, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const knit = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.18,
    metalness: 0.85,
    flatShading: true,
  });
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.215, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.62),
    knit,
  );
  dome.castShadow = true;
  g.add(dome);
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.062, 12, 26), knit);
  brim.rotation.x = Math.PI / 2;
  brim.position.y = 0.012;
  brim.castShadow = true;
  g.add(brim);
  // knit ribs
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.16, 0.028), knit);
    rib.position.set(Math.cos(a) * 0.185, 0.085, Math.sin(a) * 0.185);
    rib.rotation.y = -a;
    g.add(rib);
  }
  const nub = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), knit);
  nub.position.y = 0.2;
  g.add(nub);
  g.scale.setScalar(scale);
  return g;
}

function buildRunner(c: Costume): Runner {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const suit = new THREE.MeshStandardMaterial({
    color: c.suit,
    roughness: 0.62,
    metalness: 0.06,
  });
  const suitDark = new THREE.MeshStandardMaterial({ color: c.suitDark, roughness: 0.7 });
  const shirt = new THREE.MeshStandardMaterial({ color: c.shirt, roughness: 0.6 });
  const tieMat = new THREE.MeshStandardMaterial({ color: c.tie, roughness: 0.45 });
  const glove = new THREE.MeshStandardMaterial({
    color: 0x1b1e24,
    roughness: 0.35,
    metalness: 0.75,
  });
  const bone = new THREE.MeshStandardMaterial({ color: 0xe6e3da, roughness: 0.55 });
  const socket = new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.5 });
  const accent = new THREE.MeshStandardMaterial({
    color: 0xd8262f,
    emissive: 0x8a0f14,
    emissiveIntensity: 0.7,
    roughness: 0.4,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: c.shoe,
    roughness: 0.35,
    metalness: 0.2,
  });

  /* torso: tailored jacket */
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.235, 0.4, 8, 16), suit);
  torso.position.y = 1.0;
  torso.scale.set(1.12, 1, 0.78);
  torso.castShadow = true;
  body.add(torso);

  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.5, 6, 12), suit);
  shoulders.rotation.z = Math.PI / 2;
  shoulders.position.y = 1.19;
  shoulders.scale.set(1, 1, 0.8);
  shoulders.castShadow = true;
  body.add(shoulders);

  // open shirt front + tie
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.42, 0.06), shirt);
  front.position.set(0, 1.06, 0.19);
  body.add(front);
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.36, 0.04), tieMat);
  tie.position.set(0, 1.0, 0.225);
  body.add(tie);
  const knot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.05), tieMat);
  knot.position.set(0, 1.22, 0.215);
  body.add(knot);
  // lapels
  for (const s of [-1, 1]) {
    const lap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.05), suitDark);
    lap.position.set(s * 0.13, 1.06, 0.2);
    lap.rotation.z = s * 0.18;
    body.add(lap);
  }
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 0.03), shirt);
  pocket.position.set(-0.16, 1.16, 0.2);
  body.add(pocket);

  const hip = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.14, 6, 12), suit);
  hip.position.y = 0.74;
  hip.scale.set(1.15, 1, 0.8);
  hip.castShadow = true;
  body.add(hip);

  /* head: skull + beanie */
  const head = new THREE.Group();
  head.position.y = 1.44;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.185, 24, 20), bone);
  skull.scale.set(1, 1.05, 0.98);
  skull.castShadow = true;
  head.add(skull);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.11, 0.19), bone);
  jaw.position.set(0, -0.15, 0.045);
  head.add(jaw);
  for (let i = 0; i < 5; i++) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.05, 0.02), socket);
    t.position.set(-0.07 + i * 0.035, -0.11, 0.14);
    head.add(t);
  }
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), socket);
    eye.position.set(s * 0.075, 0.01, 0.145);
    eye.scale.set(1, 1.15, 0.6);
    head.add(eye);
  }
  // red eye patch (signature)
  const patch = new THREE.Mesh(new THREE.CircleGeometry(0.062, 18), accent);
  patch.position.set(-0.075, 0.01, 0.176);
  head.add(patch);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.07, 8), socket);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.05, 0.17);
  head.add(nose);

  const beanie = buildBeanie(c.beanie, 1);
  beanie.position.y = 0.06;
  head.add(beanie);
  body.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 10), bone);
  neck.position.y = 1.28;
  body.add(neck);

  const mkLimb = (mat: THREE.Material, r: number, len: number) => {
    const g = new THREE.CapsuleGeometry(r, len, 6, 12);
    g.translate(0, -len / 2 - r, 0);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true;
    return m;
  };

  const armL = mkLimb(suit, 0.078, 0.44);
  armL.position.set(-0.3, 1.18, 0);
  const armR = mkLimb(suit, 0.078, 0.44);
  armR.position.set(0.3, 1.18, 0);
  for (const arm of [armL, armR]) {
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.078, 14, 12), glove);
    hand.position.y = -0.58;
    hand.scale.set(1, 1.15, 0.85);
    arm.add(hand);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.05, 12), shirt);
    cuff.position.y = -0.49;
    arm.add(cuff);
  }
  body.add(armL, armR);

  const legL = mkLimb(suit, 0.1, 0.52);
  legL.position.set(-0.12, 0.7, 0);
  const legR = mkLimb(suit, 0.1, 0.52);
  legR.position.set(0.12, 0.7, 0);
  for (const leg of [legL, legR]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.32), shoeMat);
    foot.position.set(0, -0.69, 0.08);
    foot.castShadow = true;
    leg.add(foot);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), shoeMat);
    toe.position.set(0, -0.68, 0.22);
    toe.scale.set(1, 0.6, 0.7);
    leg.add(toe);
  }
  body.add(legL, legR);

  return { root, body, legL, legR, armL, armR, torso, head };
}


/* -------------------------------- track ---------------------------------- */
function canvasTex(draw: (c: CanvasRenderingContext2D, s: number) => void, size = 256) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const ctx = cv.getContext("2d")!;
  draw(ctx, size);
  const t = new THREE.CanvasTexture(cv);
  t.anisotropy = 4;
  return t;
}

const bitcoinTex = () =>
  canvasTex((c, s) => {
    const g = c.createRadialGradient(s * 0.38, s * 0.34, s * 0.05, s / 2, s / 2, s * 0.55);
    g.addColorStop(0, "#ffe9a8");
    g.addColorStop(0.55, "#f7a92a");
    g.addColorStop(1, "#c97a08");
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
    c.strokeStyle = "rgba(255,235,180,0.9)";
    c.lineWidth = s * 0.05;
    c.beginPath();
    c.arc(s / 2, s / 2, s * 0.4, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = "#7a4a02";
    c.font = `bold ${s * 0.62}px Georgia, serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("\u20BF", s / 2, s * 0.53);
  });

const tileTex = () =>
  canvasTex((c, s) => {
    c.fillStyle = "#2c313c";
    c.fillRect(0, 0, s, s);
    c.strokeStyle = "#1a1d24";
    c.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      c.beginPath();
      c.moveTo((i * s) / 4, 0);
      c.lineTo((i * s) / 4, s);
      c.moveTo(0, (i * s) / 4);
      c.lineTo(s, (i * s) / 4);
      c.stroke();
    }
    c.fillStyle = "rgba(255,255,255,0.03)";
    for (let i = 0; i < 400; i++)
      c.fillRect(Math.random() * s, Math.random() * s, 2, 2);
  }, 128);

const wallTex = () =>
  canvasTex((c, s) => {
    c.fillStyle = "#171a21";
    c.fillRect(0, 0, s, s);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        c.fillStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.03})`;
        c.fillRect(x * 32 + (y % 2) * 8, y * 32, 30, 30);
      }
    }
  }, 256);

const MATS = {
  gravel: new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 1 }),
  ground: new THREE.MeshStandardMaterial({ color: 0x2f333d, roughness: 0.92 }),
  rail: new THREE.MeshStandardMaterial({
    color: 0xc8d2dd,
    roughness: 0.18,
    metalness: 0.95,
  }),
  sleeper: new THREE.MeshStandardMaterial({ color: 0x3c3128, roughness: 0.98 }),
  wall: new THREE.MeshStandardMaterial({ roughness: 0.95, color: 0xffffff }),
  tile: new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05, color: 0xffffff }),
  pillar: new THREE.MeshStandardMaterial({
    color: 0x2c303a,
    roughness: 0.55,
    metalness: 0.35,
  }),
  lampOn: new THREE.MeshStandardMaterial({
    color: 0xfff4dc,
    emissive: 0xffe3ac,
    emissiveIntensity: 3,
  }),
  neonCyan: new THREE.MeshStandardMaterial({
    color: 0x9ff6ff,
    emissive: 0x22d3ee,
    emissiveIntensity: 2.4,
  }),
  neonGold: new THREE.MeshStandardMaterial({
    color: 0xffe1a1,
    emissive: 0xf7a92a,
    emissiveIntensity: 2.2,
  }),
  sign: new THREE.MeshStandardMaterial({
    color: 0x1f8ae0,
    emissive: 0x1f6fd0,
    emissiveIntensity: 0.9,
    roughness: 0.4,
  }),
};

let matsReady = false;
function initMats() {
  if (matsReady || typeof document === "undefined") return;
  matsReady = true;
  const wt = wallTex();
  wt.wrapS = wt.wrapT = THREE.RepeatWrapping;
  wt.repeat.set(1, 6);
  MATS.wall.map = wt;
  const tt = tileTex();
  tt.wrapS = tt.wrapT = THREE.RepeatWrapping;
  tt.repeat.set(2, 10);
  MATS.tile.map = tt;
}

function buildTile(): THREE.Group {
  initMats();
  const g = new THREE.Group();
  const L = TILE_LEN;

  const floor = new THREE.Mesh(new THREE.BoxGeometry(9, 0.4, L), MATS.gravel);
  floor.position.set(0, -0.2, 0);
  floor.receiveShadow = true;
  g.add(floor);

  for (let i = 0; i < 3; i++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.06, L - 0.2), MATS.ground);
    strip.position.set(LX(i), 0.02, 0);
    strip.receiveShadow = true;
    g.add(strip);
  }

  // glowing lane seams
  for (const x of [-1.15, 1.15, -3.45, 3.45]) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, L - 0.4), MATS.neonCyan);
    seam.position.set(x, 0.06, 0);
    g.add(seam);
  }

  const sleeperGeo = new THREE.BoxGeometry(8.2, 0.12, 0.42);
  for (let z = -L / 2 + 0.6; z < L / 2; z += 1.7) {
    const s = new THREE.Mesh(sleeperGeo, MATS.sleeper);
    s.position.set(0, 0.06, z);
    s.receiveShadow = true;
    g.add(s);
  }
  const railGeo = new THREE.BoxGeometry(0.12, 0.17, L);
  for (const x of [-3.35, -1.25, 1.25, 3.35]) {
    const r = new THREE.Mesh(railGeo, MATS.rail);
    r.position.set(x, 0.16, 0);
    g.add(r);
  }

  for (const s of [-1, 1]) {
    const plat = new THREE.Mesh(new THREE.BoxGeometry(3, 1.15, L), MATS.tile);
    plat.position.set(s * 6, 0.55, 0);
    plat.receiveShadow = true;
    g.add(plat);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, L), MATS.neonGold);
    edge.position.set(s * 4.56, 1.1, 0);
    g.add(edge);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.16, L), MATS.pillar);
    lip.position.set(s * 4.55, 0.55, 0);
    g.add(lip);

    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.4, L), MATS.wall);
    wall.position.set(s * 7.8, 3.4, 0);
    g.add(wall);

    for (let z = -L / 2 + 4; z < L / 2; z += 8) {
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 5.4, 12), MATS.pillar);
      pil.position.set(s * 5.2, 3.7, z);
      pil.castShadow = true;
      g.add(pil);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.03, 8, 20), MATS.neonCyan);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(s * 5.2, 2.2, z);
      g.add(ring);

      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 3.2), MATS.lampOn);
      lamp.position.set(s * 3.4, 6.35, z + 2);
      g.add(lamp);
      const halo = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 0.02, 3.6),
        new THREE.MeshBasicMaterial({
          color: 0xffdca8,
          transparent: true,
          opacity: 0.07,
        }),
      );
      halo.position.set(s * 3.4, 6.2, z + 2);
      g.add(halo);
    }
    for (let z = -L / 2 + 10; z < L / 2; z += 20) {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.95, 2.6), MATS.sign);
      sign.position.set(s * 7.42, 3.6, z);
      g.add(sign);
    }
  }

  const ceil = new THREE.Mesh(new THREE.BoxGeometry(16.5, 0.5, L), MATS.wall);
  ceil.position.set(0, 7.1, 0);
  g.add(ceil);
  for (let z = -L / 2 + 3; z < L / 2; z += 6) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.35, 0.5), MATS.pillar);
    beam.position.set(0, 6.75, z);
    g.add(beam);
  }

  return g;
}

/** spinning bitcoin token */
export function buildBitcoin(): THREE.Group {
  const g = new THREE.Group();
  const face = new THREE.MeshStandardMaterial({
    map: bitcoinTex(),
    emissive: 0xb87400,
    emissiveIntensity: 0.35,
    metalness: 0.85,
    roughness: 0.22,
  });
  const edge = new THREE.MeshStandardMaterial({
    color: 0xe8a12a,
    metalness: 0.95,
    roughness: 0.3,
  });
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 0.09, 28, 1, false),
    [edge, face, face],
  );
  disc.rotation.x = Math.PI / 2;
  disc.castShadow = true;
  g.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 10, 28), edge);
  g.add(ring);
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 14, 12),
    new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.09 }),
  );
  g.add(halo);
  return g;
}

/* ------------------------------ obstacles -------------------------------- */



function buildBarrier(): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({
    color: 0x2b303b,
    roughness: 0.4,
    metalness: 0.7,
  });
  const hazard = new THREE.MeshStandardMaterial({
    color: 0xffb020,
    emissive: 0x6b4300,
    emissiveIntensity: 0.8,
    roughness: 0.35,
    metalness: 0.3,
  });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.12, 0.34), metal);
  frame.position.y = 0.78;
  frame.castShadow = true;
  g.add(frame);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 0.14), hazard);
  panel.position.y = 0.5;
  panel.castShadow = true;
  g.add(panel);
  for (let i = 0; i < 6; i++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.17), metal);
    st.position.set(-0.7 + i * 0.28, 0.5, 0);
    st.rotation.z = 0.5;
    g.add(st);
  }
  for (const s of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.5, 10), metal);
    foot.position.set(s * 0.78, 0.25, 0);
    foot.castShadow = true;
    g.add(foot);
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), MATS.neonGold);
    light.position.set(s * 0.85, 0.86, 0);
    g.add(light);
  }
  return g;
}

function buildOverhead(): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({
    color: 0x39404e,
    roughness: 0.35,
    metalness: 0.8,
  });
  const glow = new THREE.MeshStandardMaterial({
    color: 0xff5f6d,
    emissive: 0xd11f31,
    emissiveIntensity: 1.6,
    roughness: 0.3,
  });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 0.34), metal);
  beam.position.y = 1.82;
  beam.castShadow = true;
  g.add(beam);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.14, 0.38), glow);
  bar.position.y = 1.5;
  g.add(bar);
  for (let i = 0; i < 5; i++) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 8), metal);
    tooth.rotation.x = Math.PI;
    tooth.position.set(-0.8 + i * 0.4, 1.28, 0);
    g.add(tooth);
  }
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.6, 10), metal);
    leg.position.set(s * 1.06, 1.3, 0);
    leg.castShadow = true;
    g.add(leg);
  }
  return g;
}

/** solid lane block: an armoured crypto vault container */
function buildBlock(): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({
    color: 0x2b6ef0,
    roughness: 0.35,
    metalness: 0.55,
  });
  const rib = new THREE.MeshStandardMaterial({
    color: 0x14203a,
    roughness: 0.45,
    metalness: 0.6,
  });
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.4, 1.1), shell);
  box.position.y = 1.24;
  box.castShadow = true;
  g.add(box);
  for (let i = 0; i < 5; i++) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.42, 1.14), rib);
    r.position.set(-0.72 + i * 0.36, 1.24, 0);
    g.add(r);
  }
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 1.2), rib);
  cap.position.y = 2.5;
  g.add(cap);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.1, 1.16), MATS.neonGold);
  strip.position.y = 2.1;
  g.add(strip);
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 1.2), rib);
  base.position.y = 0.07;
  g.add(base);
  const lock = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 10, 20), rib);
  lock.position.set(0, 1.3, -0.58);
  g.add(lock);
  return g;
}

function buildTrain(len: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xd9dee6,
    roughness: 0.22,
    metalness: 0.7,
  });
  const skirt = new THREE.MeshStandardMaterial({
    color: 0x1a1e26,
    roughness: 0.5,
    metalness: 0.4,
  });
  const stripe = new THREE.MeshStandardMaterial({
    color: 0xd8262f,
    roughness: 0.3,
    metalness: 0.2,
  });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0x1b2a36,
    emissive: 0x2ad0ff,
    emissiveIntensity: 0.55,
    roughness: 0.08,
    metalness: 0.6,
  });

  const shell = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.4, len), bodyMat);
  shell.position.y = 1.75;
  shell.castShadow = true;
  g.add(shell);
  // rounded roof
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, len, 16, 1, false, 0, Math.PI), bodyMat);
  roof.rotation.z = Math.PI / 2;
  roof.rotation.y = Math.PI / 2;
  roof.position.y = 2.95;
  roof.scale.set(1, 1, 0.5);
  g.add(roof);
  const under = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.6, len - 0.4), skirt);
  under.position.y = 0.35;
  g.add(under);
  for (const s of [-1, 1]) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, len), stripe);
    st.position.set(s * 1.01, 1.05, 0);
    g.add(st);
  }
  const nCars = Math.max(1, Math.floor(len / 3));
  for (let i = 0; i < nCars; i++) {
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.95, 2.0), winMat);
      w.position.set(s * 1.02, 2.15, -len / 2 + 1.7 + i * 3);
      g.add(w);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.9, 0.12), skirt);
      door.position.set(s * 1.02, 1.6, -len / 2 + 3.1 + i * 3);
      g.add(door);
    }
  }
  const face = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.05, 0.1), winMat);
  face.position.set(0, 2.2, -len / 2 - 0.03);
  g.add(face);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.94, 1.0, 0.35), stripe);
  nose.position.set(0, 1.15, -len / 2 - 0.12);
  g.add(nose);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff6d8,
    emissive: 0xffe08a,
    emissiveIntensity: 3,
  });
  for (const s of [-1, 1]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 12), lampMat);
    l.rotation.x = Math.PI / 2;
    l.position.set(s * 0.62, 0.95, -len / 2 - 0.24);
    g.add(l);
  }
  return g;
}


/* --------------------------------- game ---------------------------------- */
export class RunnerGame {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private raf = 0;
  private container: HTMLElement;
  private sfx = new Sfx();

  private tiles: THREE.Group[] = [];
  private obstacles: Obstacle[] = [];
  private obPools: Record<ObKind, Obstacle[]> = {
    barrier: [],
    overhead: [],
    block: [],
    train: [],
  };
  private coins: Coin[] = [];
  private hats: Coin[] = [];
  private sparks: THREE.Points;
  private sparkVel: Float32Array;
  private sparkLife = 0;

  private runner: Runner;
  private costumeIdx = 0;
  private shadowBlob: THREE.Mesh;

  // player state
  private lane = 1;
  private px = 0;
  private pxVel = 0;
  private py = 0;
  private vy = 0;
  private grounded = true;
  private sliding = false;
  private slideT = 0;
  private runPhase = 0;
  private landSquash = 0;
  private lean = 0;

  private dist = 0;
  private speed = START_SPEED;
  private coinCount = 0;
  private hatCount = 0;
  private state: GameState = "ready";
  private spawnZ = 60;
  private deathT = 0;
  private camShake = 0;

  private buffered: null | "left" | "right" | "jump" | "slide" = null;
  private bufferT = 0;

  private onHud: (h: HudData) => void;
  private onDead: (h: HudData) => void;
  private best = 0;
  private lastHud = 0;

  constructor(
    container: HTMLElement,
    cbs: {
      onHud: (h: HudData) => void;
      onDead: (h: HudData) => void;
      costume?: number;
    },
  ) {
    this.container = container;
    this.onHud = cbs.onHud;
    this.onDead = cbs.onDead;
    this.costumeIdx = cbs.costume ?? 0;
    this.best = Number(localStorage.getItem("runner_best") || 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";

    this.scene.background = new THREE.Color(0x080a10);
    this.scene.fog = new THREE.Fog(0x0a0d14, 50, 130);

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 200);
    this.scene.add(this.camera);

    const hemi = new THREE.HemisphereLight(0xa8c8ea, 0x1a1d26, 1.15);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff0d0, 1.9);
    key.position.set(6, 14, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0009;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 60;
    key.shadow.camera.left = -12;
    key.shadow.camera.right = 12;
    key.shadow.camera.top = 12;
    key.shadow.camera.bottom = -12;
    this.scene.add(key, key.target);
    this.key = key;

    const rim = new THREE.PointLight(0xbfe0ff, 30, 28, 2);
    rim.position.set(0, 4, -2);
    this.scene.add(rim);
    this.rim = rim;

    const fill = new THREE.PointLight(0xffb56b, 16, 22, 2);
    fill.position.set(0, 3, 9);
    this.scene.add(fill);

    // track tiles
    for (let i = 0; i < TILE_COUNT; i++) {
      const t = buildTile();
      t.position.z = i * TILE_LEN;
      this.scene.add(t);
      this.tiles.push(t);
    }

    this.runner = buildRunner(COSTUMES[this.costumeIdx] ?? (COSTUMES[0] as Costume));
    this.scene.add(this.runner.root);


    this.shadowBlob = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38 }),
    );
    this.shadowBlob.rotation.x = -Math.PI / 2;
    this.scene.add(this.shadowBlob);

    // crash sparks
    const n = 90;
    const pos = new Float32Array(n * 3);
    this.sparkVel = new Float32Array(n * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.sparks = new THREE.Points(
      sg,
      new THREE.PointsMaterial({ color: 0xffcf7a, size: 0.13, transparent: true }),
    );
    this.sparks.visible = false;
    this.scene.add(this.sparks);

    this.resize();
    window.addEventListener("resize", this.resize);
    this.buildStart();
    this.clock.start();
    this.raf = requestAnimationFrame(this.loop);
  }

  private key: THREE.DirectionalLight;
  private rim!: THREE.PointLight;

  /* ----------------------------- lifecycle ------------------------------ */
  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.resize);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private resize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private buildStart() {
    this.spawnZ = 55;
    while (this.spawnZ < 200) this.spawnPattern();
  }

  setCostume(i: number) {
    const c = COSTUMES[i] ?? COSTUMES[0];
    if (!c) return;
    this.costumeIdx = i;
    this.scene.remove(this.runner.root);
    this.runner.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    this.runner = buildRunner(c);
    this.scene.add(this.runner.root);
  }

  start() {
    this.sfx.resume();
    if (this.state === "running") return;
    this.reset();
    this.state = "running";
  }

  reset() {
    for (const o of this.obstacles) this.recycleOb(o);
    this.obstacles = [];
    for (const c of [...this.coins, ...this.hats]) {
      c.active = false;
      c.mesh.visible = false;
    }
    this.lane = 1;
    this.px = 0;
    this.pxVel = 0;
    this.py = 0;
    this.vy = 0;
    this.grounded = true;
    this.sliding = false;
    this.slideT = 0;
    this.dist = 0;
    this.speed = START_SPEED;
    this.coinCount = 0;
    this.hatCount = 0;
    this.deathT = 0;
    this.camShake = 0;
    this.lean = 0;
    this.sparks.visible = false;
    this.runner.root.rotation.set(0, 0, 0);
    this.runner.body.rotation.set(0, 0, 0);
    this.tiles.forEach((t, i) => (t.position.z = i * TILE_LEN));
    this.buildStart();
    this.pushHud();
  }

  /* ------------------------------- input -------------------------------- */
  input(a: "left" | "right" | "jump" | "slide") {
    if (this.state !== "running") return;
    this.sfx.resume();
    if (!this.tryInput(a)) {
      this.buffered = a;
      this.bufferT = 0.18;
    }
  }

  private tryInput(a: "left" | "right" | "jump" | "slide"): boolean {
    if (a === "left" || a === "right") {
      const next = clamp(this.lane + (a === "left" ? -1 : 1), 0, 2);
      if (next === this.lane) return true;
      this.lane = next;
      this.lean = a === "left" ? 0.28 : -0.28;
      return true;
    }
    if (a === "jump") {
      if (this.grounded) {
        this.vy = JUMP_V;
        this.grounded = false;
        if (this.sliding) this.endSlide();
        this.sfx.jump();
        return true;
      }
      return false;
    }
    // slide
    if (this.grounded) {
      this.startSlide();
      return true;
    }
    // fast-fall into slide
    this.vy = Math.min(this.vy, -12);
    this.buffered = "slide";
    this.bufferT = 0.35;
    return true;
  }

  private startSlide() {
    this.sliding = true;
    this.slideT = SLIDE_TIME;
    this.sfx.slide();
  }
  private endSlide() {
    this.sliding = false;
    this.slideT = 0;
  }

  /* ------------------------------ spawning ------------------------------ */
  private getOb(kind: ObKind, trainLen = 0): Obstacle {
    const pool = this.obPools[kind];
    let o = pool.find((p) => !p.active);
    if (!o) {
      const group =
        kind === "barrier"
          ? buildBarrier()
          : kind === "overhead"
            ? buildOverhead()
            : kind === "block"
              ? buildBlock()
              : buildTrain(trainLen || 18);
      this.scene.add(group);
      o = {
        group,
        kind,
        active: false,
        lane: 1,
        z: 0,
        vz: 0,
        halfW: 0.9,
        halfL: 0.25,
        yMin: 0,
        yMax: 1,
      };
      pool.push(o);
    }
    o.active = true;
    o.group.visible = true;
    o.vz = 0;
    switch (kind) {
      case "barrier":
        o.halfW = 0.85;
        o.halfL = 0.22;
        o.yMin = 0;
        o.yMax = 0.78;
        break;
      case "overhead":
        o.halfW = 0.95;
        o.halfL = 0.2;
        o.yMin = 1.12;
        o.yMax = 2.4;
        break;
      case "block":
        o.halfW = 0.9;
        o.halfL = 0.5;
        o.yMin = 0;
        o.yMax = 2.5;
        break;
      case "train":
        o.halfW = 0.95;
        o.halfL = 9;
        o.yMin = 0;
        o.yMax = 3.2;
        break;
    }
    return o;
  }

  private place(kind: ObKind, lane: number, z: number, vz = 0) {
    const o = this.getOb(kind);
    o.lane = lane;
    o.z = z;
    o.vz = vz;
    o.group.position.set(LX(lane), 0, z);
    this.obstacles.push(o);
    return o;
  }

  private placeCoin(lane: number, z: number, y = 0.9) {
    let c = this.coins.find((x) => !x.active);
    if (!c) {
      const mesh = buildBitcoin();
      this.scene.add(mesh);
      c = { mesh, active: false, z: 0, lane, y };
      this.coins.push(c);
    }
    c.active = true;
    c.lane = lane;
    c.z = z;
    c.y = y;
    c.mesh.visible = true;
    c.mesh.position.set(LX(lane), y, z);
  }

  private coinRun(lane: number, z: number, count: number, gap = 1.6, arc = false) {
    for (let i = 0; i < count; i++) {
      const y = arc ? 0.9 + Math.sin((i / (count - 1)) * Math.PI) * 1.5 : 0.9;
      this.placeCoin(lane, z + i * gap, y);
    }
  }

  private placeHat(lane: number, z: number, y = 1.3) {
    let h = this.hats.find((x) => !x.active);
    if (!h) {
      const g = new THREE.Group();
      const beanie = buildBeanie(0xa9712f, 1.5);
      g.add(beanie);
      const glow = new THREE.Mesh(
        new THREE.SphereGeometry(0.52, 16, 12),
        new THREE.MeshBasicMaterial({
          color: 0x7bff9a,
          transparent: true,
          opacity: 0.12,
        }),
      );
      g.add(glow);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.5, 0.035, 10, 28),
        new THREE.MeshStandardMaterial({
          color: 0x9dffb8,
          emissive: 0x37d96a,
          emissiveIntensity: 2,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.22;
      g.add(ring);
      this.scene.add(g);
      h = { mesh: g, active: false, z: 0, lane, y };
      this.hats.push(h);
    }
    h.active = true;
    h.lane = lane;
    h.z = z;
    h.y = y;
    h.mesh.visible = true;
    h.mesh.position.set(LX(lane), y, z);
  }

  /** difficulty 0..1 */
  private diff() {
    return clamp((this.speed - START_SPEED) / (MAX_SPEED - START_SPEED), 0, 1);
  }

  private spawnPattern() {
    const d = this.diff();
    const z = this.spawnZ - this.dist;
    const lanes = [0, 1, 2];
    const pick = () => Math.floor(Math.random() * 3);
    const r = Math.random();
    let advance = 26 - d * 6;

    if (r < 0.14) {
      // single jump barrier + coins over it
      const l = pick();
      this.place("barrier", l, z);
      this.coinRun(l, z - 3, 6, 1.4, true);
    } else if (r < 0.28) {
      // slide gate
      const l = pick();
      this.place("overhead", l, z);
      this.coinRun(l, z + 2, 5, 1.5);
    } else if (r < 0.4) {
      // one lane blocked
      const l = pick();
      this.place("block", l, z);
      this.coinRun((l + 1) % 3, z, 5, 1.6);
    } else if (r < 0.52) {
      // two lanes blocked, one open
      const open = pick();
      for (const l of lanes) if (l !== open) this.place(l === open ? "block" : "block", l, z);
      this.coinRun(open, z, 6, 1.5);
    } else if (r < 0.62) {
      // jump then lane change
      const l = pick();
      this.place("barrier", l, z);
      const l2 = (l + 1) % 3;
      this.place("block", l2, z + 12);
      this.coinRun(l, z - 2, 5, 1.4, true);
      advance = 34;
    } else if (r < 0.72) {
      // slide then lane change
      const l = pick();
      this.place("overhead", l, z);
      this.place("block", (l + 2) % 3, z + 12);
      this.coinRun(l, z + 1, 4, 1.5);
      advance = 34;
    } else if (r < 0.8) {
      // full-width mix: jumpable barriers in 2 lanes, slide gate in the third
      const gate = pick();
      for (const l of lanes) {
        if (l === gate) this.place("overhead", l, z);
        else this.place("barrier", l, z);
      }
      this.coinRun(gate, z + 2, 5, 1.5);
      advance = 30;
    } else if (r < 0.9) {
      // stationary train blocking a lane (long)
      const l = pick();
      const t = this.place("train", l, z + 9);
      t.group.position.z = z + 9;
      this.coinRun((l + 1) % 3, z, 10, 1.7);
      advance = 40;
    } else {
      // moving train (same direction, slower than player) - only later
      if (d > 0.18) {
        const l = pick();
        const t = this.place("train", l, z + 26, this.speed * 0.55);
        t.group.position.z = t.z;
        const safe = (l + (Math.random() < 0.5 ? 1 : 2)) % 3;
        this.coinRun(safe, z + 4, 8, 1.7);
        advance = 52;
      } else {
        const l = pick();
        this.place("barrier", l, z);
        this.coinRun(l, z - 3, 6, 1.4, true);
      }
    }

    // rare special hat pickup (like keys in Subway Surfers)
    if (Math.random() < 0.16) {
      this.placeHat(pick(), z + advance * 0.65, 1.35);
    }

    // filler coins sometimes
    if (Math.random() < 0.45) {
      const l = pick();
      this.coinRun(l, z + advance * 0.5, 5, 1.6);
    }

    this.spawnZ += Math.max(16, advance * (1 - d * 0.22));
  }

  private recycleOb(o: Obstacle) {
    o.active = false;
    o.group.visible = false;
  }

  /* -------------------------------- loop -------------------------------- */
  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 1 / 30);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private update(dt: number) {
    const running = this.state === "running";

    if (running) {
      this.speed = Math.min(MAX_SPEED, this.speed + ACCEL * dt);
      this.dist += this.speed * dt;
    }
    const z = this.dist;

    // buffered input
    if (this.buffered) {
      this.bufferT -= dt;
      if (this.tryInput(this.buffered)) this.buffered = null;
      else if (this.bufferT <= 0) this.buffered = null;
    }

    /* ---- player physics ---- */
    if (running) {
      // smooth lane movement (critically damped spring)
      const target = LX(this.lane);
      const k = 170,
        c = 2 * Math.sqrt(k) * 1.0;
      this.pxVel += (-k * (this.px - target) - c * this.pxVel) * dt;
      this.px += this.pxVel * dt;

      if (!this.grounded) {
        this.vy += GRAVITY * dt;
        this.py += this.vy * dt;
        if (this.py <= 0) {
          this.py = 0;
          this.vy = 0;
          this.grounded = true;
          this.landSquash = 1;
        }
      }
      if (this.sliding) {
        this.slideT -= dt;
        if (this.slideT <= 0) this.endSlide();
      }
      this.runPhase += dt * (this.speed * 0.62);
      this.landSquash = Math.max(0, this.landSquash - dt * 5);
      this.lean *= Math.exp(-dt * 10);
    } else if (this.state === "dead") {
      this.deathT += dt;
    }

    this.animateRunner(dt);

    /* ---- world scroll: keep player at z=0, move world back ---- */
    const rootZ = 0;
    this.runner.root.position.set(this.px, this.py, rootZ);

    // tiles recycle
    for (const t of this.tiles) {
      t.position.z -= running ? this.speed * dt : 0;
      if (t.position.z < -TILE_LEN * 1.5) t.position.z += TILE_LEN * TILE_COUNT;
    }

    /* ---- obstacles ---- */
    const pHalfH = this.sliding ? SLIDE_HEIGHT : RUN_HEIGHT;
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i]!;
      const rel = running ? (this.speed - o.vz) * dt : 0;
      o.z -= rel;
      o.group.position.z = o.z;
      if (o.kind === "train" && o.vz > 0) {
        o.group.position.x = LX(o.lane);
      }
      if (o.z + o.halfL < -8) {
        this.recycleOb(o);
        this.obstacles.splice(i, 1);
        continue;
      }
      if (this.state !== "running") continue;
      // collision
      if (Math.abs(o.z) < o.halfL + PLAYER_HALF_L) {
        const dx = Math.abs(this.px - LX(o.lane));
        if (dx < o.halfW + PLAYER_HALF_W - 0.14) {
          const pyMin = this.py + 0.05;
          const pyMax = this.py + pHalfH;
          if (pyMax > o.yMin + 0.08 && pyMin < o.yMax - 0.06) {
            this.die(o);
          }
        }
      }
    }

    /* ---- coins ---- */
    for (const c of this.coins) {
      if (!c.active) continue;
      c.z -= running ? this.speed * dt : 0;
      c.mesh.position.z = c.z;
      c.spin = (c.spin ?? 0) + dt * 3.4;
      c.mesh.rotation.y = c.spin;
      c.mesh.position.y = c.y + Math.sin(c.spin * 1.6) * 0.12;
      c.mesh.rotation.z = Math.sin(c.spin * 0.9) * 0.16;
      if (c.z < -6) {
        c.active = false;
        c.mesh.visible = false;
        continue;
      }
      if (this.state !== "running") continue;
      if (Math.abs(c.z) < 0.7 && Math.abs(this.px - LX(c.lane)) < 0.75) {
        const py = this.py + (this.sliding ? 0.4 : 0.9);
        if (Math.abs(py - c.y) < 1.05) {
          c.active = false;
          c.mesh.visible = false;
          this.coinCount++;
          this.sfx.coin();
        }
      }
    }

    /* ---- hat pickups ---- */
    for (const h of this.hats) {
      if (!h.active) continue;
      h.z -= running ? this.speed * dt : 0;
      h.spin = (h.spin ?? 0) + dt * 2.2;
      h.mesh.position.z = h.z;
      h.mesh.rotation.y = h.spin;
      h.mesh.position.y = h.y + Math.sin(h.spin * 1.4) * 0.18;
      if (h.z < -6) {
        h.active = false;
        h.mesh.visible = false;
        continue;
      }
      if (this.state !== "running") continue;
      if (Math.abs(h.z) < 0.9 && Math.abs(this.px - LX(h.lane)) < 0.9) {
        const py = this.py + (this.sliding ? 0.4 : 0.9);
        if (Math.abs(py - h.y) < 1.3) {
          h.active = false;
          h.mesh.visible = false;
          this.hatCount++;
          this.sfx.hat();
        }
      }
    }

    // spawn ahead
    while (running && this.spawnZ - this.dist < 190) this.spawnPattern();

    this.updateSparks(dt);
    this.updateCamera(dt);

    this.lastHud += dt;
    if (this.lastHud > 0.08) {
      this.lastHud = 0;
      this.pushHud();
    }
  }


  private animateRunner(dt: number) {
    const r = this.runner;
    if (this.state === "dead") {
      // crash tumble
      const t = Math.min(1, this.deathT * 3);
      r.body.rotation.x = -t * 1.1;
      r.body.position.y = -t * 0.35;
      r.body.rotation.z = t * 0.4;
      return;
    }
    r.body.position.y = 0;

    if (this.sliding) {
      const t = 1 - clamp(this.slideT / SLIDE_TIME, 0, 1);
      const enter = clamp(t * 6, 0, 1);
      const exit = clamp((1 - t) * 6, 0, 1);
      const s = Math.min(enter, exit);
      r.body.rotation.x = -1.15 * s;
      r.body.position.y = -0.42 * s;
      r.legL.rotation.x = -0.5;
      r.legR.rotation.x = -0.2;
      r.armL.rotation.x = 1.4;
      r.armR.rotation.x = 1.1;
      r.root.rotation.y = -this.lean * 0.35;
      this.applySquash();
      return;
    }

    r.body.rotation.x = 0;

    if (!this.grounded) {
      const up = this.vy > 0;
      const k = clamp(Math.abs(this.vy) / JUMP_V, 0, 1);
      r.legL.rotation.x = up ? -0.9 - k * 0.4 : 0.5;
      r.legR.rotation.x = up ? 0.5 : -0.6;
      r.armL.rotation.x = up ? -2.2 : -0.6;
      r.armR.rotation.x = up ? -2.0 : -0.4;
      r.body.rotation.x = up ? -0.12 : 0.14;
    } else {
      const p = this.runPhase;
      const sw = Math.sin(p);
      r.legL.rotation.x = sw * 1.05;
      r.legR.rotation.x = -sw * 1.05;
      r.armL.rotation.x = -sw * 0.95;
      r.armR.rotation.x = sw * 0.95;
      r.armL.rotation.z = 0.18;
      r.armR.rotation.z = -0.18;
      r.body.position.y = Math.abs(Math.cos(p)) * 0.07;
      r.body.rotation.x = -0.09;
      r.head.rotation.x = 0.04 + Math.sin(p * 2) * 0.03;
    }

    r.body.rotation.z = 0;
    r.root.rotation.y = -this.lean * 0.5;
    this.applySquash();
  }

  private applySquash() {
    const s = this.landSquash;
    const sq = 1 - s * 0.18;
    this.runner.body.scale.set(1 + s * 0.12, sq, 1 + s * 0.12);
  }

  private updateCamera(dt: number) {
    const targetX = this.px * 0.55;
    const baseY = 3.15 + this.py * 0.4;
    const baseZ = -6.5 - Math.min(1.8, (this.speed - START_SPEED) * 0.08);

    const lerp = 1 - Math.exp(-dt * 7);
    this.camera.position.x += (targetX - this.camera.position.x) * lerp;
    this.camera.position.y += (baseY - this.camera.position.y) * (1 - Math.exp(-dt * 5));
    this.camera.position.z += (baseZ - this.camera.position.z) * lerp;

    // subtle life
    const t = performance.now() * 0.001;
    const bob = this.state === "running" ? Math.sin(t * 6.2) * 0.035 : 0;
    let sx = 0,
      sy = 0;
    if (this.camShake > 0) {
      this.camShake = Math.max(0, this.camShake - dt * 2.2);
      sx = (Math.random() - 0.5) * this.camShake * 0.5;
      sy = (Math.random() - 0.5) * this.camShake * 0.5;
    }
    this.camera.position.y += bob + sy;
    this.camera.position.x += sx;
    this.camera.lookAt(this.px * 0.42, 1.35 + this.py * 0.5, 7);

    this.rim.position.set(this.px, 3.6 + this.py, -1.5);
    this.key.position.set(this.px + 6, 14, 10);
    this.key.target.position.set(this.px, 0, 4);
    this.key.target.updateMatrixWorld();

    this.shadowBlob.position.set(this.px, 0.06, 0);
    const sc = clamp(1 - this.py * 0.22, 0.45, 1) * (this.sliding ? 1.25 : 1);
    this.shadowBlob.scale.set(sc, sc, sc);
    (this.shadowBlob.material as THREE.MeshBasicMaterial).opacity =
      0.4 * clamp(1 - this.py * 0.2, 0.15, 1);
    this.shadowBlob.visible = this.state !== "dead";
  }

  private updateSparks(dt: number) {
    if (!this.sparks.visible) return;
    this.sparkLife -= dt;
    const pos = this.sparks.geometry.attributes["position"] as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      this.sparkVel[i + 1]! -= 22 * dt;
      arr[i]! += this.sparkVel[i]! * dt;
      arr[i + 1]! += this.sparkVel[i + 1]! * dt;
      arr[i + 2]! += this.sparkVel[i + 2]! * dt;
    }
    pos.needsUpdate = true;
    const m = this.sparks.material as THREE.PointsMaterial;
    m.opacity = clamp(this.sparkLife / 0.8, 0, 1);
    if (this.sparkLife <= 0) this.sparks.visible = false;
  }

  private burst(x: number, y: number, z: number) {
    const pos = this.sparks.geometry.attributes["position"] as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i]! = x + (Math.random() - 0.5) * 0.3;
      arr[i + 1] = y + Math.random() * 0.6;
      arr[i + 2] = z + (Math.random() - 0.5) * 0.3;
      this.sparkVel[i] = (Math.random() - 0.5) * 7;
      this.sparkVel[i + 1] = Math.random() * 8 + 2;
      this.sparkVel[i + 2] = -Math.random() * 6 - 1;
    }
    pos.needsUpdate = true;
    this.sparkLife = 0.8;
    this.sparks.visible = true;
  }

  private die(o: Obstacle) {
    if (this.state !== "running") return;
    this.state = "dead";
    this.deathT = 0;
    this.camShake = 1;
    this.sfx.crash();
    this.burst(this.px, this.py + 0.9, Math.max(0.4, o.z - o.halfL));
    const score = Math.floor(this.dist);
    if (score > this.best) {
      this.best = score;
      localStorage.setItem("runner_best", String(this.best));
    }
    this.onDead(this.hud());
  }

  private hud(): HudData {
    return {
      score: Math.floor(this.dist),
      coins: this.coinCount,
      hats: this.hatCount,
      best: this.best,
      speed: this.speed,
    };
  }
  private pushHud() {
    this.onHud(this.hud());
  }
}
