// Sky and light for a session: the time of day is the circuit's (a race does not last long enough for the
// sun to move much), clouds thicken when rain comes, and night races are lit by the circuit's floodlights
// (one strong white light from above, so the cars still cast shadows on the road).
import * as THREE from "three";
import { textures } from "./geo.js";

const VS = `varying vec3 vDir; void main(){ vDir = normalize((modelMatrix * vec4(position, 0.0)).xyz); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const FS = `
uniform vec3 uSun, uZenith, uHorizon, uSunCol, uCloud; uniform float uNight, uTime, uCover; uniform sampler2D uNoise; varying vec3 vDir;
float fbm(vec2 p){ return texture2D(uNoise, p * 0.0625).r * 0.65 + texture2D(uNoise, p * 0.21 + 0.37).r * 0.35; }
void main(){
  vec3 d = normalize(vDir); float h = d.y;
  vec3 col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.45));
  col = mix(col, uHorizon * 0.55, smoothstep(0.0, -0.25, h));
  float sd = max(dot(d, normalize(uSun)), 0.0);
  col += uSunCol * (pow(sd, 18.0) * 0.35 + pow(sd, 400.0) * 1.2) * (1.0 - uCover * 0.85);
  col += uSunCol * smoothstep(0.99955, 0.9998, sd) * 12.0 * (1.0 - uNight) * (1.0 - uCover);
  if (h > 0.0) {
    vec2 p = d.xz / (h + 0.12) * 0.55 + vec2(uTime * 0.004, uTime * 0.0015);
    float c = fbm(p * 1.4);
    float lo = mix(0.56, 0.2, uCover);
    float cov = smoothstep(lo, lo + 0.26, c) * smoothstep(0.02, 0.22, h);
    float lit = 0.75 + 0.25 * fbm(p * 2.8 + 4.0) + pow(sd, 6.0) * 0.6 * (1.0 - uCover);
    col = mix(col, uCloud * lit * (1.0 - 0.45 * uCover), cov * mix(0.85, 0.97, uCover));
  }
  gl_FragColor = vec4(col, 1.0);
}`;

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer;
    const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, side: THREE.BackSide, depthWrite: false,
      uniforms: { uSun: { value: new THREE.Vector3(0, 1, 0) }, uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() },
        uCloud: { value: new THREE.Color() }, uNight: { value: 0 }, uTime: { value: 0 }, uCover: { value: 0 }, uNoise: { value: textures().noise } } });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
    this.dome.scale.setScalar(9000); this.dome.frustumCulled = false; this.dome.renderOrder = -10;
    scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true; this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 600;
    this.setShadowSize(70);
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x3a2e22, 0.6);
    scene.add(this.hemi);
    const n = 1800, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const y = 0.05 + Math.random() * 0.95, s = Math.sqrt(1 - y * y), th = Math.random() * 6.283; p.set([Math.cos(th) * s * 7000, y * 7000, Math.sin(th) * s * 7000], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false }));
    this.stars.frustumCulled = false;
    scene.add(this.stars);
    scene.fog = null;
    this.fogColor = new THREE.Color(); this.scatterColor = new THREE.Color(); this.fogDensity = 0.0006; this.warm = 0;
    this.sunDir = new THREE.Vector3(); this.lightDir = new THREE.Vector3();
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene();
    const env = new THREE.Mesh(this.dome.geometry, mat); env.scale.setScalar(1000); this.envScene.add(env);
    this.envKey = "";
    this.hour = 15; this.cover = 0; this.night = 0; this.azimuth = 0.6; this.glow = [];
    this.set(15, 0);
  }
  setShadowSize(s) { const c = this.sun.shadow.camera; c.left = c.bottom = -s; c.right = c.top = s; c.updateProjectionMatrix(); }
  /** hour 0..24, cover 0 clear .. 1 rain clouds. */
  set(hour, cover = this.cover, azimuth = this.azimuth) {
    this.hour = hour; this.cover = cover; this.azimuth = azimuth;
    const a = ((hour - 6) / 12) * Math.PI, elev = Math.sin(a) * 0.92;
    const night = (this.night = THREE.MathUtils.smoothstep(-elev, -0.04, 0.2));
    this.sunDir.set(Math.cos(a) * Math.cos(azimuth), elev, Math.cos(a) * Math.sin(azimuth) + 0.3).normalize();
    const low = 1 - THREE.MathUtils.smoothstep(elev, 0.02, 0.42), u = this.dome.material.uniforms;
    const c3 = (a, b, t) => new THREE.Color(...a).lerp(new THREE.Color(...b), t);
    const grey = new THREE.Color(0.42, 0.46, 0.52);
    const zen = c3([0.14, 0.36, 0.95], [0.22, 0.25, 0.6], low).lerp(grey, cover * 0.85).lerp(new THREE.Color(0.004, 0.008, 0.025), night);
    const hor = c3([0.62, 0.78, 1.0], [1.15, 0.6, 0.35], low).lerp(grey.clone().multiplyScalar(1.25), cover * 0.85).lerp(new THREE.Color(0.035, 0.045, 0.085), night);
    u.uSun.value.copy(this.sunDir); u.uNight.value = night; u.uCover.value = cover;
    u.uZenith.value.copy(zen).multiplyScalar(1.5); u.uHorizon.value.copy(hor).multiplyScalar(1.5);
    u.uSunCol.value.copy(c3([1.0, 0.95, 0.85], [1.0, 0.5, 0.2], low)).multiplyScalar(1 - night * 0.9);
    u.uCloud.value.copy(c3([1.25, 1.25, 1.3], [1.3, 0.75, 0.55], low)).lerp(new THREE.Color(0.08, 0.09, 0.12), night);
    // by night the floodlights do the sun's job, from nearly overhead
    if (night > 0.5) { this.lightDir.set(0.1, 1, 0.07).normalize(); this.sun.color.setRGB(1, 0.98, 0.94); this.sun.intensity = 3.1; }
    else {
      this.lightDir.copy(this.sunDir);
      const lw = THREE.MathUtils.smoothstep(elev, 0, 0.35);
      this.sun.color.setRGB(1.0, 0.55 + 0.4 * lw, 0.32 + 0.6 * lw);
      this.sun.intensity = (0.25 + 4.0 * THREE.MathUtils.smoothstep(elev, -0.05, 0.25)) * (1 - cover * 0.8);
    }
    this.hemi.color.setRGB(0.62, 0.68, 0.8).lerp(new THREE.Color(0.3, 0.36, 0.55), night);
    this.hemi.groundColor.setRGB(0.3, 0.25, 0.18).lerp(new THREE.Color(0.1, 0.1, 0.11), night);
    this.hemi.intensity = (0.55 + 0.2 * (1 - night)) * (1 + cover * 0.9);
    this.fogColor.copy(hor).multiplyScalar(0.7);
    this.scatterColor.copy(u.uSunCol.value).multiplyScalar(0.5 * (1 - night) * (0.4 + 0.6 * low) * (1 - cover));
    this.fogDensity = 0.00035 + 0.0005 * low + 0.0016 * cover + 0.0004 * night;
    this.warm = low * (1 - night) * (1 - cover);
    this.renderer.toneMappingExposure = 0.44 + 0.1 * (1 - night) + night * 0.2 - cover * 0.03;
    this.stars.material.opacity = night * 0.9 * (1 - cover);
    for (const m of this.glow) m.emissiveIntensity = night * (m.userData.night ?? 1) + (m.userData.day ?? 0);
    const key = `${hour.toFixed(1)}|${cover.toFixed(1)}`;
    if (key !== this.envKey) {
      this.envKey = key;
      this.envTarget?.dispose();
      this.envTarget = this.pmrem.fromScene(this.envScene, 0, 0.1, 1100);
      this.scene.environment = this.envTarget.texture;
      this.scene.environmentIntensity = 0.2 + 0.4 * (1 - night);
    }
  }
  /** Materials whose emissive follows the night (windows, lamp heads, screens). */
  lit(material, night = 1, day = 0) { material.userData.night = night; material.userData.day = day; material.emissiveIntensity = this.night * night + day; this.glow.push(material); return material; }
  update(dt, focus) {
    this.dome.material.uniforms.uTime.value += dt;
    this.dome.position.copy(focus); this.stars.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(this.lightDir, 260);
    this.sun.target.position.copy(focus);
  }
}
