// Crowds that move. A stand full of people is one textured surface (a grid of small figures); the
// material moves each figure on its own in the shader: people shift in their seats, some stand and
// bounce, a wave runs along the stand now and then, cameras flash after dark, and from far away the
// whole stand shimmers. One uniform, `excite` (0 calm .. 1 on their feet), follows the game.
//
//   const mat = crowd.material();            // use it on any surface whose UVs count people: u across, v up
//   crowd.update(mat, dt, excite, night);    // every frame
//   const flags = crowd.flags(40);           // waving flags to put among them (an InstancedMesh)

import * as THREE from "three";

const COLS = 64, ROWS = 16;
let shared: THREE.CanvasTexture | null = null;

function rnd(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const crowd = {
  /**
   * People per texture tile: 64 across, 16 rows. Scale a surface's UVs so that one person is about 0.5 m wide,
   * and start each surface at its own whole-person offset (k / 64, m / 16) so that no two stands are alike.
   */
  COLS, ROWS,
  /** The picture of a crowd: a grid of small figures in mixed colours (made once, shared). */
  texture(): THREE.CanvasTexture {
    if (shared) return shared;
    const c = document.createElement("canvas"); c.width = 1024; c.height = 512;
    const g = c.getContext("2d")!, r = rnd((Math.random() * 0xffffffff) >>> 0), cw = c.width / COLS, ch = c.height / ROWS; // different people every time the game is opened
    const shirts = ["#d84a3a", "#2f6fd0", "#f0d04a", "#f2f2f2", "#2c9a5a", "#e8842c", "#7a4bc0", "#222831", "#d8d0c0", "#c2185b", "#ED7D31", "#1fb5a8"];
    const skins = ["#e8c4a0", "#c89878", "#8a5a3c", "#f0d8c0", "#5a3a28", "#a8744c"];
    g.fillStyle = "#2c3038"; g.fillRect(0, 0, c.width, c.height);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const px = x * cw, py = y * ch;
      g.fillStyle = "#3a3f47"; g.fillRect(px, py + ch * 0.86, cw, ch * 0.14); // the seat row
      if (r() < 0.08) continue; // an empty seat
      const shirt = shirts[Math.floor(r() * shirts.length)], skin = skins[Math.floor(r() * skins.length)];
      g.fillStyle = shirt; g.beginPath(); g.roundRect(px + cw * 0.14, py + ch * 0.42, cw * 0.72, ch * 0.5, cw * 0.18); g.fill();
      g.fillStyle = skin; g.beginPath(); g.arc(px + cw / 2, py + ch * 0.27, cw * 0.24, 0, Math.PI * 2); g.fill();
      if (r() < 0.3) { g.fillStyle = shirts[Math.floor(r() * shirts.length)]; g.fillRect(px + cw * 0.24, py + ch * 0.1, cw * 0.52, ch * 0.1); } // a cap
    }
    shared = new THREE.CanvasTexture(c);
    shared.colorSpace = THREE.SRGBColorSpace; shared.wrapS = shared.wrapT = THREE.RepeatWrapping; shared.anisotropy = 8;
    return shared;
  },
  /** A material for crowd surfaces. o.map: your own grid of figures (give cols and rows to match). */
  material(o: { map?: THREE.Texture; cols?: number; rows?: number; side?: THREE.Side } = {}): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ map: o.map ?? crowd.texture(), roughness: 1, metalness: 0, side: o.side ?? THREE.DoubleSide });
    const u = { uCrowdTime: { value: 0 }, uCrowdExcite: { value: 0.2 }, uCrowdFlash: { value: 0 }, uCrowdCells: { value: new THREE.Vector2(o.cols ?? COLS, o.rows ?? ROWS) } };
    m.userData.crowd = u;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
uniform float uCrowdTime, uCrowdExcite, uCrowdFlash; uniform vec2 uCrowdCells;
float crowdHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
        .replace("#include <map_fragment>", `#ifdef USE_MAP
  vec2 cq = vMapUv * uCrowdCells, cc = floor(cq), cf = fract(cq);
  float ch = crowdHash(cc), ch2 = crowdHash(cc + 19.7);
  // a wave along the stand: one sweep every half minute or so, when the crowd is up for it
  float sweep = fract(uCrowdTime * 0.035) * 3.0 - 1.0;
  float wave = smoothstep(0.05, 0.0, abs(fract(cc.x / 160.0) - sweep)) * step(0.45, uCrowdExcite);
  float up = step(1.0 - (0.16 + 0.72 * uCrowdExcite), ch2);                 // who is on their feet
  float bob = up * (0.5 + 0.5 * sin(uCrowdTime * (4.0 + 5.0 * ch) + ch * 50.0)) * (0.10 + 0.17 * uCrowdExcite) + wave * 0.3
            + 0.025 * sin(uCrowdTime * (0.8 + ch) + ch2 * 40.0);            // and everyone shifts a little
  float sway = up * sin(uCrowdTime * (1.5 + 2.0 * ch2) + ch * 30.0) * 0.07;
  vec2 cuv = (cc + vec2(clamp(cf.x + sway, 0.03, 0.97), clamp(cf.y - bob, 0.03, 0.97))) / uCrowdCells;
  vec4 sampledDiffuseColor = textureGrad(map, cuv, dFdx(vMapUv), dFdy(vMapUv));
  // seen from far away the figures blur together: let the stand shimmer in patches instead
  vec2 blk = floor(cq / vec2(5.0, 2.0));
  float tick = floor(uCrowdTime * (1.5 + 2.5 * uCrowdExcite) + crowdHash(blk) * 7.0);
  sampledDiffuseColor.rgb *= 0.86 + (0.2 + 0.2 * uCrowdExcite) * crowdHash(blk + tick * 0.37);
  // cameras flashing after dark
  sampledDiffuseColor.rgb += step(0.9993, crowdHash(cc + floor(uCrowdTime * 9.0))) * uCrowdFlash * 7.0;
  diffuseColor *= sampledDiffuseColor;
#endif`);
    };
    m.customProgramCacheKey = () => "kimi-crowd";
    return m;
  },
  /** Advance a crowd material. excite: 0 calm .. 1 on their feet; flash: 0..1 (camera flashes, for night). */
  update(m: THREE.Material, dt: number, excite = 0.2, flash = 0) {
    const u = m.userData.crowd; if (!u) return;
    u.uCrowdTime.value += dt;
    u.uCrowdExcite.value += (Math.max(0, Math.min(1, excite)) - u.uCrowdExcite.value) * Math.min(1, dt * 1.5);
    u.uCrowdFlash.value = flash;
  },
  /**
   * Waving flags: an InstancedMesh of `count` flags on short poles. Place each with setMatrixAt (the pole's
   * foot at the origin, the flag flying along +x) and colour it with setColorAt; call crowd.update on its material.
   */
  flags(count: number, o: { width?: number; height?: number; pole?: number } = {}): THREE.InstancedMesh {
    const w = o.width ?? 1.5, h = o.height ?? 0.95, pole = o.pole ?? 2.6;
    const cloth = new THREE.PlaneGeometry(w, h, 8, 2); cloth.translate(w / 2, pole - h / 2, 0);
    const stick = new THREE.PlaneGeometry(0.05, pole); stick.translate(0, pole / 2, 0);
    // one geometry: the cloth and the stick it is held up on
    const g = new THREE.BufferGeometry(), n0 = cloth.attributes.position.count;
    for (const k of ["position", "normal", "uv"] as const) {
      const a = cloth.attributes[k].array as Float32Array, b = stick.attributes[k].array as Float32Array, all = new Float32Array(a.length + b.length);
      all.set(a); all.set(b, a.length); g.setAttribute(k, new THREE.BufferAttribute(all, cloth.attributes[k].itemSize));
    }
    g.setIndex([...Array.from(cloth.index!.array), ...Array.from(stick.index!.array).map((i) => i + n0)]);
    cloth.dispose(); stick.dispose();
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
    const u = { uCrowdTime: { value: 0 }, uCrowdExcite: { value: 0.2 }, uCrowdFlash: { value: 0 } };
    m.userData.crowd = u;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uCrowdTime, uCrowdExcite;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
  #ifdef USE_INSTANCING
    float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.61;
  #else
    float ph = 0.0;
  #endif
  float amp = (0.5 + uCrowdExcite) * position.x;
  transformed.z += sin(position.x * 4.2 - uCrowdTime * (6.0 + 3.0 * uCrowdExcite) + ph) * 0.14 * amp;
  transformed.y += sin(position.x * 3.1 - uCrowdTime * 5.0 + ph * 1.7) * 0.05 * amp;
  // the whole flag is swung from side to side by whoever holds it
  transformed.x += sin(uCrowdTime * (1.6 + uCrowdExcite) + ph) * 0.25 * (position.y / ${pole.toFixed(2)});`);
    };
    m.customProgramCacheKey = () => "kimi-flags";
    const mesh = new THREE.InstancedMesh(g, m, count);
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
    return mesh;
  },
};
