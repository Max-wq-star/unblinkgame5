// Nightmare mode. A choice each player makes for their own headset: the world goes dark and wet, and something follows you.
// Nothing here changes how hard anything hits, so people with and without it can play together.
import * as THREE from 'three';
import { V, clamp, damp, rand, pick } from '../core/util.js';
import { Model, animate } from '../combat/model.js';
import { BUILD } from '../combat/creatures.js';
const _a = V(), _b = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V(), UP = V(0, 1, 0), ND = 56, NP = 70;
const splat = (seed, ring) => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, dot = (a, b, q) => { x.beginPath(); x.arc(a, b, q, 0, 7); x.fill(); }; x.fillStyle = '#3c0006'; if (ring) { for (let i = 0; i < 90; i++) { const a = r() * 6.28, d = 88 + r() * 46; x.fillStyle = `rgba(${70 + r() * 60 | 0},0,6,${.35 + r() * .5})`; dot(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2 + r() * r() * 17); } } else { for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = r() * 34; dot(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 24 + r() * 24); } for (let i = 0; i < 42; i++) { const a = r() * 6.28, d = 50 + r() * 72; dot(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 1.5 + r() * r() * 11); } } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const WHISPER = ['It is behind you.', 'Do not count them again.', 'You left a door open.', 'It knows your name now.', 'That was not the wind.', 'You blinked.', 'One of these footsteps is not yours.', 'It has your face, almost.'];
export class Dread {
  constructor(G) { this.G = G; this.drops = []; this.di = 0; this.next = 20; this.beat = 0; this.st = null; this.wt = 40; this.dark = 0; this.gore = 0; }
  get on() { return !!this.G.settings.scare; }
  make() {
    if (this.im) return; const { G } = this, g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.im = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: splat(77), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, opacity: .9 }), NP); this.im.count = 0; this.im.frustumCulled = false; this.im.renderOrder = 1; G.scene.add(this.im);
    this.dm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0x5a0008 }), ND); this.dm.count = 0; this.dm.frustumCulled = false; G.scene.add(this.dm);
    this.eye = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshBasicMaterial({ map: splat(41, 1), transparent: true, depthTest: false, depthWrite: false, opacity: 0, fog: false })); this.eye.position.z = -.5; this.eye.renderOrder = 99; this.eye.visible = false; G.camera.add(this.eye);
  }
  place() { this.G.drama.place(); this.hush(); this.drops.length = 0; this.di = 0; if (this.im) { this.im.count = 0; this.dm.count = 0; } this.next = rand(14, 26); this.dark = 0; this.pools = 0; }
  // red, wet, and it stays on the ground
  blood(p, dir, k = 1) { if (!this.on || !this.G.region) return; this.make(); const n = Math.min(26, Math.round(3 + k * 5)); for (let i = 0; i < n; i++) { if (this.drops.length >= ND) this.drops.shift(); const a = rand(6.28), s = rand(.6, 2.4 + k * .5); this.drops.push({ p: V(p.x, p.y, p.z), v: V((dir?.x || 0) * 2.6 + Math.cos(a) * s, rand(.8, 3.4 + k * .3), (dir?.z || 0) * 2.6 + Math.sin(a) * s), r: rand(.014, .034 + k * .006), k, t: 0 }); } this.G.parts.burst(p, 0x8a0010, 6 + k * 7 | 0, 3 + k * .4, .07, .6, 9); if (k > 1.5) this.G.au.play('squelch', p); }
  pool(x, y, z, r) { const i = this.pools++ % NP; _m.compose(_a.set(x, y + .025 + (i % 7) * .002, z), _q.setFromAxisAngle(UP, rand(6.28)), _s.set(r, 1, r)); this.im.setMatrixAt(i, _m); this.im.count = Math.min(NP, this.pools); this.im.instanceMatrix.needsUpdate = true; }
  hurt() { if (!this.on) return; this.make(); this.gore = 1; this.eye.rotation.z = rand(6.28); this.blood(this.G.player.chest, this.G.player.fwd, .8); }
  // ---- the one that follows
  hush() { if (this.st) { this.st.model.dispose(); this.st = null; } }
  appear(dist, off) {
    const { G } = this, P = G.player, R = G.region, y0 = Math.atan2(P.fwd.x, P.fwd.z), a = y0 + off, x = P.feet.x + Math.sin(a) * dist, z = P.feet.z + Math.cos(a) * dist, y = R.ground(x, z, P.feet.y + 2.5); if (y < -90 || Math.abs(y - P.feet.y) > 5 || R.solid(_a.set(x, y + 1, z), .3)) return false; const kind = pick(['phaser', 'tall', 'longarm']); this.hush(); const M = new Model(kind); BUILD[kind](M); M.root.scale.setScalar(kind === 'tall' ? .95 : 1.25); const u = M.mat.uniforms; u.uTint.value.setRGB(.05, .035, .05); u.uGlow.value = 2.6; G.scene.add(M.root); this.st = { model: M, pos: V(x, y, z), t: rand(9), state: 'move', st: 0, def: { gait: 3 }, seed: 1, spd: 0, yaw: 0, age: 0, seen: 0, atk: null }; return true;
  }
  stalk(dt) {
    const { G } = this, P = G.player, e = this.st; if (!e) { if ((this.next -= dt) < 0) { this.next = 1; if (this.appear(rand(11, 18), (Math.random() < .5 ? -1 : 1) * rand(.75, 2.4))) { this.next = rand(18, 42); if (Math.random() < .5) G.au.play('far_moan', this.st.pos); } } return; }
    e.age += dt; e.t += dt; _a.set(P.head.x - e.pos.x, 0, P.head.z - e.pos.z); const d = _a.length(); e.yaw = Math.atan2(_a.x, _a.z); _b.copy(e.pos).setY(e.pos.y + 1.7).sub(P.head).normalize(); const look = _b.dot(P.fwd3) > .94; if (look) e.seen += dt; e.near = clamp(1 - d / 18, 0, 1);
    if (e.rush) { e.spd = 9; const v = Math.min(d, 15 * dt); e.pos.x += _a.x / d * v; e.pos.z += _a.z / d * v; e.pos.y = damp(e.pos.y, P.feet.y, 10, dt); if (d < 1.5 || e.age > e.rush + 2.5) { if (d < 3) { G.ui.kf = 1; G.ui.vig.material.uniforms.k.value = 1; G.au.play('boss_roar', P.head, 2.2); G.au.play('squelch', P.head); this.gore = 1; for (const h of G.input.hands) h.pulse(1, 400); } this.gone(); return; } }
    else if (e.seen > .45) { if (!e.k) { e.k = Math.random() < .34 && d < 16 ? 2 : 1; G.au.play(e.k === 2 ? 'growl' : 'titter', e.pos, .6); } if (e.k === 2) { if (e.seen > 1) e.rush = e.age; } else if (e.seen > .8) { this.gone(1); return; } }
    else if (e.age > 8 && !e.moved) { e.moved = 1; const s = e.t; if (this.appear(4.6, Math.PI + rand(-.5, .5))) { this.st.moved = 1; this.st.t = s; G.au.play('talk', this.st.pos, .5); G.au.play('whoosh_light', this.st.pos); } else { this.gone(); return; } } else if (e.age > 9 && e.moved) { G.hint(pick(WHISPER), 2.2); this.gone(1); return; }
    const x = this.st; if (!x) return; x.model.root.position.copy(x.pos); x.model.root.rotation.y = x.yaw; x.model.mat.uniforms.uFade.value = Math.min(1, x.age * 2.5) * (x.k === 1 ? (Math.sin(x.t * 70) > 0 ? .9 : .15) : 1); animate(x, dt, P.head);
  }
  gone(puff) { const e = this.st; if (!e) return; if (puff) { this.G.parts.burst(_a.copy(e.pos).setY(e.pos.y + 1.4), 0x2a1030, 30, 2, .14, 1.4, 0); this.G.au.play('blink', e.pos); } this.hush(); this.next = rand(16, 40); }
  update(dt) {
    const { G } = this, P = G.player, au = G.au; const on = this.on && G.playing; au.bm.amb = !G.playing ? null : G.arena.here ? 'arena' : on ? 'dread' : null; if (!on) { if (this.st) this.hush(); if (this.im) { this.im.count = 0; this.pools = 0; this.dm.count = 0; this.drops.length = 0; this.eye.visible = false; } if (this.was) { this.was = false; this.dark = 0; G.region.dim = 1; } return; } this.was = true; this.make();
    for (let i = this.drops.length - 1; i >= 0; i--) { const b = this.drops[i]; b.t += dt; b.v.y -= 11 * dt; b.p.addScaledVector(b.v, dt); const g = G.region.ground(b.p.x, b.p.z, b.p.y + .4); if (b.p.y < g + .02 || b.t > 3) { if (g > -90 && b.t <= 3 && Math.random() < .55) this.pool(b.p.x, g, b.p.z, rand(.12, .3) + b.k * .1); this.drops.splice(i, 1); } } this.drops.forEach((b, i) => { _m.makeScale(b.r, b.r * 1.5, b.r).setPosition(b.p); this.dm.setMatrixAt(i, _m); }); this.dm.count = this.drops.length; this.dm.instanceMatrix.needsUpdate = true;
    this.gore = Math.max(0, this.gore - dt * .5); this.eye.visible = this.gore > .01; this.eye.material.opacity = Math.min(.85, this.gore * 1.3);
    // creatures: darker, wetter, eyes like lamps
    for (const e of G.enemies.values()) if (!e.dread && e.model) { e.dread = 1; const u = e.model.mat.uniforms; u.uTint.value.multiply(_c.setRGB(.62, .34, .38)); u.uGlow.value = 1.9; }
    // lamps fail
    if (this.dark > 0) { this.dark -= dt; G.region.dim = this.dark > 0 ? (Math.random() < .12 ? .7 : .04) : 1; } else if (Math.random() < dt / 42) { this.dark = rand(1.6, 3.4); au.play('creak', P.head); } else G.region.dim = .8 + .2 * Math.sin(G.time * 11) * Math.sin(G.time * 4.7);
    const calm = !au.fight && !G.arena.here && !P.dead && !G.pack.open && !G.ui.sp; if (calm) this.stalk(dt); else if (this.st) this.gone();
    const fear = Math.max(1 - P.hp / P.maxHp, this.st?.near || 0, this.dark > 0 ? .5 : 0); if (fear > .3 && (this.beat -= dt) < 0) { this.beat = 1.15 - fear * .6; for (const [t, g] of [[0, .5], [.17, .34]]) au.tone({ f: 58, f2: 36, t: .2, type: 'sine', g: g * fear, delay: t, wet: .1 }); if (fear > .6) for (const h of G.input.hands) h.pulse(.18, 40); }
    if (!au.fight && (this.wt -= dt) < 0) { this.wt = rand(22, 55); const a = rand(6.28), p = V(P.head.x + Math.cos(a) * 9, P.head.y, P.head.z + Math.sin(a) * 9); au.play(pick(['far_moan', 'titter', 'creak', 'growl', 'squelch']), p, .5); }
  }
}
const _c = new THREE.Color();
