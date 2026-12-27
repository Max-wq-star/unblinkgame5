// The two places made for playing against each other: the Village of Strangers (everyone for themselves) and Be the Boss.
// Every headset still judges only blows against its own player, so nobody can be hurt from across the world by a bad connection or a bad actor.
import * as THREE from 'three';
import { V, clamp, r2, rand, segPoint2 } from '../core/util.js';
import { WEAPONS } from './items.js';
import { light } from '../core/gfx.js';
import { Panel } from '../ui/ui.js';
const _a = V(), _b = V(), FS = '"IM Fell English SC","IM Fell English",Georgia,serif';
// another player, seen by your weapons as something that can be struck
class Foe {
  constructor(p) { this.p = p; this.foe = 1; this.id = 'P' + p.id; this.pos = V(); this.size = 1; this.state = 'move'; this.cool = {}; this.def = { r: .28, sp: 0, name: p.name, voice: 'hurt', pitch: 1 }; this.hits = [[0, 0, 0, .17, 1.35, 0, 0], [0, 0, 0, .25, 1, 0, 0]]; this.hitW = [V(), V()]; this.hitE = [V(), V()]; this.yaw = 0; }
  sync() { const h = this.p.av.head.position; this.pos.set(h.x, h.y - 1.55, h.z); this.hitW[0].copy(h); this.hitE[0].copy(h); this.hitW[1].copy(h).y -= .32; this.hitE[1].copy(h).y -= 1.05; }
  center(o = V()) { return o.copy(this.hitW[1]); } push() { }
}
// Between players every weapon hits about equally hard, whatever anyone has upgraded: speed, reach and nerve decide
export const even = (dmg, o, lv = 0) => { const d = WEAPONS[o.id], own = d ? d.dmg * (1 + .18 * lv) : 30, rel = clamp(dmg / own, .3, 2.4); return clamp(21 * (((d?.icd || .3) / .3) ** .7) * rel * (1 + .025 * lv), 2, 65); };
// R trigger, L trigger, R grip, L grip, B, X: [what it is called, which of its attacks, seconds before it can be used again]
export const HUNT = {
  winged: { k: 1.7, lift: .9, hp: .85, sp: 1.15, m: [['Dive', 9, 1.6], ['Volley', 1, 3], ['Spiral', 6, 8], ['Eruptions', 7, 5], ['Rush', 4, 7], ['Wall of eyes', 5, 8]] },
  brood: { k: 1.15, lift: 1.5, hp: 1.15, sp: .95, m: [['Claw', 5, 1.4], ['Spit', 1, 4], ['Barrage', 9, 8], ['Ground ring', 4, 5], ['Leap', 0, 6], ['Fissures', 2, 8]] },
  watcher: { k: 1.05, lift: 1.7, hp: 1, sp: 1, m: [['Claws', 0, 2], ['Shards', 1, 3.5], ['Spiral', 10, 9], ['Gaze', 7, 7], ['Rush', 3, 6], ['Whirl', 9, 8]] },
  saint: { k: .92, lift: 2, hp: 1.05, sp: 1, m: [['Blade', 4, 2.2], ['Hymn', 13, 5], ['Halo', 14, 9], ['Fissure', 5, 5], ['Charge', 0, 5], ['Whirl', 6, 8]] },
  crowned: { k: .85, lift: 1.9, hp: 1.2, sp: .95, m: [['Fists', 3, 2.4], ['Wall', 8, 6], ['Spiral', 16, 9], ['Shockwave', 5, 5], ['Leap', 0, 6], ['Fissure', 1, 6]] },
  harbinger: { k: .9, lift: 2.3, hp: 1, sp: 1.2, m: [['Claws', 5, 2.4], ['Volley', 3, 3.5], ['Spiral', 7, 9], ['Gaze', 12, 8], ['Dive', 4, 4], ['Pursuit', 1, 8]] },
};
const KEYS = ['Right trigger', 'Left trigger', 'Right grip', 'Left grip', 'B', 'X'];
export class Arena {
  constructor(G) { this.G = G; this.foes = new Map(); this.kills = 0; this.deaths = 0; this.paid = new Map(); this.seen = new Map(); this.auto = ''; this.pilot = null; }
  get pvp() { return !!this.G.region?.spec.pvp; } get hunt() { return !!this.G.region?.spec.hunt; } get here() { return !!this.G.region?.spec.arena; }
  get me() { const n = this.G.net; return n.state === 'on' ? n.id : 'me'; } get h() { return this.G.region?.shared.h; }
  // ---- coming and going. Walking in alone finds you company; walking out leaves it again
  enter(R) {
    const { G } = this, n = G.net, k = R.spec.pvp ? 'pvp' : R.spec.hunt ? 'hunt' : ''; this.drop(); if (this.auto && this.auto !== k) { this.auto = ''; if (n.state !== 'off') n.leave(true); } if (!k) return; this.kills = this.deaths = 0;
    this.look = n.state === 'off' ? 5 : 0; this.lm = this.me; this.kind = k;
    const b = this.board = new Panel(G.ui, 3, 2, 900); b.render = p => this.paint(p); b.m.position.set(...R.spec.board); b.m.rotation.y = R.spec.boardRy || 0; b.m.visible = true; b.m.material.depthTest = true; this.bt = 0;
    G.later(2.5, () => { if (G.region === R) G.hint(R.spec.pvp ? 'Everyone here can hurt everyone. Nobody can fight inside the lantern circle.' : 'Touch a statue to become it. Everyone else hunts you.', 6); });
  }
  drop() { this.unpilot(); this.board?.dispose(); this.board = null; this.hud?.dispose(); this.hud = null; this.foes.clear(); this.G.player.lift = 0; }
  // ---- everyone who can be struck
  *marks() { yield* this.G.enemies.values(); if (this.pvp) for (const f of this.foes.values()) if (!this.safe(f.pos)) yield f; }
  safe(p) { const c = this.G.region.spec.safe; return !!c && (p.x - c[0]) ** 2 + (p.z - c[1]) ** 2 < c[2] * c[2]; }
  strike(f, dmg, o) {
    const { G } = this; if (o.id === 'judge' || (f.cd || 0) > G.time || f.p.down) return 'pass'; if (this.safe(G.player.feet)) { if (!(this.nag > G.time)) { this.nag = G.time + 5; G.hint('Step out of the lantern circle to fight.', 2.5); } return 'pass'; } f.cd = G.time + .14;
    const d = even(dmg, o, G.save.weapons[o.id]?.lv || 0); G.net.send({ t: 'pv', d: Math.round(d * 10) / 10, x: r2(o.dir?.x || 0), z: r2(o.dir?.z || 0), h: o.heavy || o.charged ? 1 : 0, s: o.shot || o.ab ? 1 : 0 }, f.p.id); G.dread.blood(o.pos, o.dir, .6); G.parts.burst(o.pos, o.charged ? 0xffc070 : 0xd04058, o.charged ? 22 : 11, 4, .05); G.player.combat = 5; G.player.gain(o.ab || o.shot ? 0 : 2.5); if (o.shot) G.au.play('hit', o.pos, 1); return 'hit';
  }
  // somebody says they struck you. Believe them only if it could have happened
  struck(p, m) {
    const { G } = this, P = G.player; if (!this.pvp || !p.av || p.down || P.dead || this.safe(P.feet) || this.safe(_a.copy(p.av.tp[0]))) return; const t = G.time, s = this.seen.get(p.id) || { t: 0, n: 0 }; if (t - s.t > 1) { s.t = t; s.n = 0; } if (++s.n > 9) return; this.seen.set(p.id, s); const far = p.av.tp[0].distanceTo(P.head); if (far > (m.s ? 34 : 5.5)) return;
    const from = _b.copy(p.av.tp[0]); from.y -= .3; P.hurtT = Math.min(P.hurtT, .12); this.last = { id: p.id, t }; const r = P.hurt(clamp(+m.d || 0, 0, 65) * P.maxHp / 120 / 1.2, { from: from.clone(), pvp: 1, heavy: !!m.h, melee: 0 }); if (r === 'hit') { P.vel.x += clamp(+m.x || 0, -1, 1) * (m.h ? 3.5 : 1.4); P.vel.z += clamp(+m.z || 0, -1, 1) * (m.h ? 3.5 : 1.4); G.dread.blood(P.chest, null, .5); } if (r === 'parry') { P.gain(12); } G.net.send({ t: 'pr', r }, p.id);
  }
  told(p, m) { const { G } = this, at = p.av?.head.position; if (!at) return; if (m.r === 'block' || m.r === 'parry') { G.au.play(m.r, at); G.parts.burst(_a.copy(at).setY(at.y - .4), 0xffe0a0, m.r === 'parry' ? 24 : 10, 4); for (const h of G.input.hands) if (h.item) h.pulse(1, 120); if (m.r === 'parry') G.hint(`${p.name} turned your blow aside.`, 1.4); } }
  // you fell here
  fell() { const { G } = this, L = this.last; this.deaths++; const by = L && G.time - L.t < 8 ? L.id : 0; if (this.pvp) G.net.send({ t: 'pk', by }); this.last = null; const p = by && G.net.peers.get(by); if (p) p.k = (p.k || 0) + 1; G.ui.say(p ? `${p.name} put you down.` : 'You fall.', 3); this.bt = 0; }
  someoneFell(p, m) { const { G } = this, k = m.by === G.net.id; if (k) { this.kills++; const last = this.paid.get(p.id) || -99; if (G.time - last > 45) { this.paid.set(p.id, G.time); G.addHopes(12, p.av?.head.position); } G.au.play('win'); G.say(`${p.name} falls to you.`, 2.5); G.player.heal(G.player.maxHp * .35, true); } else { const q = G.net.peers.get(m.by); if (q) { q.k = (q.k || 0) + 1; G.toast(`${q.name} put down ${p.name}`); } } if (p.av) { G.dread.blood(p.av.head.position, null, 2); G.parts.burst(p.av.head.position, 0xc0a0ff, 40, 5, .07, 1.1, 0); G.au.play('die', p.av.head.position); } this.bt = 0; }
  spot() { const s = this.G.region.spec, [x, z, r] = s.safe || [0, 30, 3], a = rand(6.28), q = r * .5; return V(x + Math.cos(a) * q, this.G.region.ground(x, z), z + Math.sin(a) * q); }
  respawn() { const P = this.G.player; P.dead = false; P.downT = 0; P.hp = P.maxHp; P.mana = 100; const s = this.spot(); P.place(s, Math.atan2(s.x, s.z - 0)); P.safeUntil = this.G.time + 3; this.G.ui.kt = 0; }
  // ---- Be the Boss. One headset keeps the round (R.shared.h); while a round runs, that is the boss's own
  act(R, k, d, by) { const h = R.shared.h ||= { st: 'wait' }; if (k !== 'claim' || !HUNT[d.k]) return; if (h.st === 'wait') Object.assign(h, { st: 'count', boss: by, kind: d.k, t: 9 }); else if (h.st === 'count' && h.boss === by) { if (h.kind === d.k) h.st = 'wait'; else { h.kind = d.k; h.t = 9; } } this.told2 = ''; }
  authority(R, dt) {
    const h = R.shared.h ||= { st: 'wait' }, { G } = this, on = id => id === this.me || G.net.here().some(p => p.id === id); if (h.st === 'wait') return; h.t -= dt;
    this.miss = on(h.boss) ? 0 : (this.miss || 0) + dt; if (h.st !== 'end' && this.miss > 2) { this.miss = 0; h.st = 'end'; h.win = 'gone'; h.t = 5; this.clean(); R.sync(); return; }
    if (h.st === 'count' && h.t <= 0) { h.solo = G.net.here().length ? 0 : 1; h.st = 'fight'; h.t = h.solo ? 90 : 300; h.lit = 0; R.sync(); }
    else if (h.st === 'fight' && h.boss === this.me && this.pilot) { const e = this.pilot.e, up = G.net.here().filter(p => !p.down).length; if (h.solo && G.net.here().length) { h.solo = 0; h.t = 300; R.sync(); } let w = ''; if (e.dead) w = 'hunters'; else if (!h.solo && !up) w = 'boss'; else if (h.solo && h.lit >= 16) w = 'solo'; else if (h.t <= 0) w = h.solo ? 'time' : 'hunters'; if (w) { h.st = 'end'; h.win = w; h.t = 8; R.sync(); } }
    else if (h.st === 'end' && h.t <= 0) { this.clean(); h.st = 'wait'; h.boss = 0; R.sync(); }
  }
  clean() { for (const e of [...this.G.enemies.values()]) if (!e.dead) this.G.removeEnemy(e); this.G.haz2.clear(); }
  take(h) { // you are the great one now
    const { G } = this, P = G.player, q = HUNT[h.kind], n = Math.max(1, G.net.here().length); P.stowAll(); G.pack.toggle(false); P.hp = P.maxHp; const e = G.spawn(h.kind, 0, -8, { y: 1, hush: 1 }); e.maxHp = e.hp = Math.round((500 + 750 * n) * q.hp); e.dmgK = q.k; e.pilot = this; this.pilot = { e, q, cd: [0, 0, 0, 0, 0, 0], want: -1 }; P.pilot = this.pilot; P.lift = q.lift; P.place(V(0, G.region.ground(0, -8), -8), Math.PI); e.model.root.visible = false; for (const m of P.hm) m.scale.setScalar(2.1); G.au.play('boss_roar', P.head, e.def.pitch * 1.6);
    const b = this.hud = new Panel(G.ui, 1.15, .36, 1000, { top: 1 }); b.render = p => this.paintHud(p); b.m.visible = true; G.say(`You are ${e.def.name}.`, 4); G.later(4.2, () => this.pilot && G.hint(G.input.xr ? 'Both triggers, both grips, B and X are your attacks. A dashes. You strike where you look.' : 'Keys 1 to 6 are your attacks. Shift dashes. You strike where you look.', 8));
  }
  unpilot() { const o = this.pilot; if (!o) return; const P = this.G.player; this.pilot = null; P.pilot = null; P.lift = 0; for (const m of P.hm) m.scale.setScalar(1); this.hud?.dispose(); this.hud = null; if (this.G.region) { P.hp = P.maxHp; } }
  // stands in for the creature's own mind
  drive(e, dt) {
    const { G } = this, o = this.pilot, P = G.player, R = G.region, d = e.def; if (!o || o.e !== e) return; const a = e.atk; for (let i = 0; i < 6; i++) o.cd[i] -= dt; const ph = d.phases; if (e.phase < ph.length - 1 && e.hp / e.maxHp <= ph[e.phase].until) { e.phase++; G.phaseUp(e); }
    const want = Math.atan2(P.fwd.x, P.fwd.z); let b = null, bs = .8; for (const t of G.targets()) { _a.copy(t.pos).sub(P.head); const l = _a.length(), s = _a.dot(P.fwd3) / (l || 1); if (s > bs) { bs = s; b = t; } } this.aim = b || { id: 'aim', pos: P.head.clone().addScaledVector(P.fwd3, 14) }; if (!b) this.aim.pos.y = Math.max(this.aim.pos.y, R.ground(this.aim.pos.x, this.aim.pos.z) + 1.4); e.tgtId = this.aim.id; e.dist = Math.hypot(this.aim.pos.x - e.pos.x, this.aim.pos.z - e.pos.z);
    e.yaw = e.state === 'act' && a?.anim === 'lunge' ? e.yaw : want; if (e.state === 'act' && a?.tick && !d.fly) { e.vy -= 14 * dt; e.pos.y += e.vy * dt; const g = R.ground(e.pos.x, e.pos.z, e.pos.y + .5); if (e.pos.y <= g) { e.pos.y = g; e.vy = 0; e.air = false; } }
    switch (e.state) {
      case 'spawn': if (e.st > 1.6) e.set('move'); break;
      case 'move': { if (o.want >= 0) { const at = d.list[o.q.m[o.want][1]]; o.cd[o.want] = o.q.m[o.want][2]; e.atk = at; e.windT = at.wind * .8; e.set('wind'); G.au.play('warn', e.pos, d.pitch); if (Math.random() < .5) G.au.play(d.voice, e.pos, d.pitch); } break; }
      case 'wind': if (e.st >= e.windT) { e.set('act'); a.start(e, G, a); } break;
      case 'act': a.tick?.(e, G, a, dt); e.crash = false; if (e.st >= a.act) { a.end?.(e, G); e.lockY = 0; e.set('rec'); } break;
      case 'rec': if (e.st >= Math.min(.45, a.rec)) { e.atk = null; e.set('move'); } break;
      default: if (e.st > .6) e.set('move');
    } o.want = -1;
    // the body goes where you walk; a charge or a leap carries you with it
    const c = R.spec.path.at(-1), rr = c[3] - 1.2, m = Math.hypot(e.pos.x - c[0], e.pos.z - c[1]); if (m > rr) { e.pos.x = c[0] + (e.pos.x - c[0]) / m * rr; e.pos.z = c[1] + (e.pos.z - c[1]) / m * rr; }
    if (e.state === 'act' && (a.anim === 'lunge' || a.anim === 'spin' || (a.anim === 'slam' && a.tick) || a.step)) { P.pos.x += e.pos.x - P.feet.x; P.pos.z += e.pos.z - P.feet.z; P.vel.x = P.vel.z = 0; } else { e.pos.x = P.feet.x; e.pos.z = P.feet.z; e.pos.y = R.ground(P.feet.x, P.feet.z, P.feet.y + .6) + (d.fly || 0); }
    if (e.hp < (o.hp ?? e.hp) - 1) { P.redT = .3; G.au.play('hurt'); } o.hp = e.hp;
  }
  buttons() { const { G } = this, o = this.pilot, I = G.input; if (!o || G.pack.open) return; const f = [I.R.trigDown && !I.R.uiHot, I.L.trigDown && !I.L.uiHot, I.R.gripDown, I.L.gripDown, I.R.bDown, I.L.aDown]; for (let i = 0; i < 6; i++) if (f[i] || (!I.xr && !I.fixed && I.hit('Digit' + (i + 1)))) { if (o.cd[i] <= 0 && o.e.state === 'move') o.want = i; else G.au.play('deny'); } }
  // alone: lanterns to break with each attack, so there is something to learn on
  lanterns(R, dt) {
    const h = this.h, on = h?.st === 'fight' && h.solo; const { G } = this; for (const l of R.lan || []) { l.m.visible = on && !l.out; if (!on) { l.out = 0; continue; } if (l.out > 0) { l.out -= dt; continue; } l.out = 0; light(l.p, 0xffc060, 7, 1); if (!this.pilot) continue; let hit = false; for (const z of G.haz2.list) { const e = z.e && G.enemies.get(z.e); if (z.k === 'shot') hit = z.pos.distanceTo(l.p) < z.r + .6; else if (z.k === 'zone') hit = z.go && Math.hypot(z.pos.x - l.p.x, z.pos.z - l.p.z) < z.r + .3; else if (z.k === 'ring') hit = z.go && Math.abs(Math.hypot(z.pos.x - l.p.x, z.pos.z - l.p.z) - z.pr) < .5; else if ((z.k === 'melee' && z.t > z.d - .1) || z.k === 'contact') hit = e && Math.hypot(e.pos.x - l.p.x, e.pos.z - l.p.z) < z.r + 1; else if (z.k === 'beam' && z.t > z.d && e) { const y = z.y0 + z.sw * clamp((z.t - z.d) / z.dur, 0, 1), o = e.muzzle(); _a.set(o.x + Math.sin(y) * z.len, l.p.y, o.z + Math.cos(y) * z.len); _b.set(o.x, l.p.y, o.z); hit = segPoint2(_b, _a, l.p) < .8; } if (hit) break; } if (hit) { l.out = 5; h.lit++; G.au.play('pop', l.p); G.parts.burst(l.p, 0xffc060, 40, 6, .08, 1, 2); G.say(`${Math.max(0, 16 - h.lit)} left`, 1.2); } }
  }
  // ---- every frame
  update(dt) {
    const { G } = this, R = G.region, n = G.net; if (!R || !this.here) return;
    if (this.look > 0) { if (n.state !== 'off') this.look = 0; else if (n.available) { this.look = 0; this.auto = this.kind; n.open({ t: 'random', k: this.kind }); } else if ((this.look -= dt) <= 0) G.hint('Nobody else can reach you here: the game cannot find its server.', 6); }
    if (this.lm !== this.me) { if (this.h && this.h.boss === this.lm) this.h.boss = this.me; this.lm = this.me; } // a group formed or ended under us: we are still who we were
    if ((this.bt -= dt) < 0) { this.bt = 1; if (this.board) this.board.paint(); }
    if (this.pvp) { for (const p of n.here()) { if (!p.av) continue; let f = this.foes.get(p.id); if (!f || f.p !== p) this.foes.set(p.id, f = new Foe(p)); f.dead = !!p.down; f.sync(); } for (const [id, f] of this.foes) if (n.peers.get(id) !== f.p || f.p.region !== R.id || !f.p.av) this.foes.delete(id); const s = this.safe(G.player.feet); if (s !== this.was) { this.was = s; G.toast(s ? 'Safe: nobody can fight here' : 'You can be hurt now'); } }
    if (!this.hunt) return; const h = this.h || { st: 'wait' }; if (h.st !== 'wait' && !G.auth) h.t -= dt; const mine = h.boss === this.me; if (h.st === 'count' && mine && !G.auth && h.t < -.8) { h.st = 'fight'; h.solo = 0; h.t = 300; h.lit = 0; R.sync(); } if (h.st === 'fight' && mine && !this.pilot && G.auth) this.take(h); if (this.pilot && (h.st !== 'fight' || !mine)) { if (h.st !== 'end' || h.t < 5) this.unpilot(); }
    this.buttons(); this.lanterns(R, dt); const key = h.st + (h.boss || '') + (h.kind || ''); if (key !== this.told2) { const was = this.told2; this.told2 = key; this.bt = 0; const who = mine ? 'You' : n.peers.get(h.boss)?.name || 'Someone'; if (h.st === 'count') G.say(`${who} will be ${NAMES[h.kind]}.`, 4); if (h.st === 'fight' && !mine) { G.say(`Bring down ${NAMES[h.kind]}!`, 4); G.player.hp = G.player.maxHp; G.player.mana = 100; } if (h.st === 'end' && was) { const w = h.win === 'hunters', won = mine !== w; G.say({ hunters: 'The hunters stand. The great one does not.', boss: `${who === 'You' ? 'You have' : who + ' has'} emptied the field.`, gone: 'The great one left. The field is quiet.', solo: 'Every lantern is out. You are ready for company.', time: 'Time. Try again, or bring company.' }[h.win] || 'It is over.', 5); if (['hunters', 'boss'].includes(h.win)) { G.au.play(won ? 'win' : 'far_bell'); G.addHopes(won ? 30 : 10); } } if (h.st === 'wait' && was) { if (G.player.dead) this.respawn(); } }
    if (h.st === 'count') { const s = Math.ceil(h.t); if (s !== this.cs && s > 0 && s < 6) { this.cs = s; G.hint(String(s), 1); G.au.play('click'); } }
    if (G.player.dead && h.st !== 'fight' && G.player.downT > 3) G.player.downT = 1.5; if (this.hud) { const m = this.hud.m; _a.copy(G.player.head).addScaledVector(G.player.fwd, 1.5); _a.y -= .62; m.position.lerp(_a, 1 - Math.exp(-6 * dt)); m.lookAt(G.player.head); if ((this.ht = (this.ht || 0) - dt) < 0) { this.ht = .2; this.hud.paint(); } }
  }
  paintHud(p) { const o = this.pilot; if (!o) return; o.q.m.forEach((m, i) => { const x = 8 + (i % 3) * 332, y = 8 + Math.floor(i / 3) * 152, r = clamp(o.cd[i] / m[2], 0, 1), c = p.c; c.fillStyle = r > 0 ? '#1b1124d0' : '#4a2a5ee0'; c.beginPath(); c.roundRect(x, y, 320, 140, 22); c.fill(); if (r > 0) { c.fillStyle = '#e2455c90'; c.fillRect(x + 12, y + 122, 296 * (1 - r), 8); } p.text(m[0], x + 160, y + 48, 42, { a: 'center', c: r > 0 ? '#9a8a9e' : '#ffe6b0', max: 300 }); p.text(this.G.input.xr || this.G.input.fixed ? KEYS[i] : 'Key ' + (i + 1), x + 160, y + 94, 28, { a: 'center', c: '#c8b4cc' }); }); }
  paint(p) {
    const { G } = this, n = G.net; p.frame(); const h = this.h, all = [{ n: G.save.name, k: this.kills, me: 1 }, ...n.here().map(q => ({ n: q.name || '...', k: q.k || 0, q }))]; if (this.pvp) { p.text('Village of Strangers', 450, 70, 58, { a: 'center', f: FS, c: '#f3c25f' }); all.sort((a, b) => b.k - a.k).slice(0, 8).forEach((q, i) => { p.text(q.n, 90, 150 + i * 52, 38, { c: q.me ? '#ffe6b0' : '#f2e6d8', max: 520 }); p.text(`${q.k}`, 810, 150 + i * 52, 40, { a: 'right', c: '#ff8a9a' }); }); if (all.length < 2) p.text(n.state === 'on' ? 'Nobody else is here yet. They can find you now.' : 'Looking for company...', 450, 300, 34, { a: 'center', c: '#b9a4bd' }); return; }
    p.text('Be the Boss', 450, 70, 58, { a: 'center', f: FS, c: '#f3c25f' }); const st = h?.st || 'wait', who = h?.boss === this.me ? G.save.name : n.peers.get(h?.boss)?.name || ''; p.text({ wait: 'Touch a statue to become it.', count: `${who}: ${NAMES[h?.kind]}`, fight: `${who}: ${NAMES[h?.kind]}`, end: 'The round is over.' }[st], 450, 150, 40, { a: 'center', max: 820 }); if (st === 'fight') p.text(`${Math.floor(Math.max(0, h.t) / 60)}:${String(Math.floor(Math.max(0, h.t) % 60)).padStart(2, '0')}`, 450, 215, 54, { a: 'center', c: '#ff8a9a' }); if (st === 'wait') p.text(all.length < 2 ? 'Alone, you can practise on lanterns.' : `${all.length} here. One becomes the boss, the rest hunt it.`, 450, 215, 32, { a: 'center', c: '#b9a4bd', max: 820 }); all.slice(0, 8).forEach((q, i) => p.text(q.n + (q.q?.down ? ' (down)' : ''), 110 + (i % 2) * 380, 300 + Math.floor(i / 2) * 60, 36, { max: 350, c: q.me ? '#ffe6b0' : '#f2e6d8' }));
  }
}
export const NAMES = { winged: 'the Winged Eye', brood: 'the Brood Mother', watcher: 'the Watcher', saint: 'the Hollow Saint', crowned: 'the Crowned One', harbinger: 'the Harbinger' };
