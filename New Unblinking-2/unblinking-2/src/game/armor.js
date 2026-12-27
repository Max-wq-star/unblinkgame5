// Armor: five sets of three pieces. Each piece takes a share off every blow; a whole set also does something of its own.
import * as THREE from 'three';
import { cached, worldMat2 } from '../core/gfx.js';
export const SLOTS = ['helm', 'chest', 'arms'], SLOTNAME = { helm: 'Helm', chest: 'Chestplate', arms: 'Gauntlets' }, SHARE = { helm: .3, chest: .45, arms: .25 };
export const SETS = {
  leather: { name: 'Stitched Leather', short: 'Leather', cut: .1, need: 0, price: 160, c: 0x7a5644, c2: 0x4a3430, g: 0xd8a060, mt: 2, bonus: 'light', d: 'Whole set: you run faster.' },
  iron: { name: 'Mourning Iron', short: 'Iron', cut: .18, need: 1, price: 380, c: 0x6c7488, c2: 0x3c4152, g: 0xc8a050, mt: 3, bonus: 'firm', d: 'Whole set: a blocked heavy blow does nothing at all.' },
  crystal: { name: 'Growing Crystal', short: 'Crystal', cut: .24, need: 2, price: 700, c: 0x5a86a8, c2: 0x34506e, g: 0x7fe3e8, mt: 3, bonus: 'mana', d: 'Whole set: mana comes back by itself.' },
  shadow: { name: 'Borrowed Shadow', short: 'Shadow', cut: .28, need: 3, price: 1100, c: 0x352a52, c2: 0x1c1630, g: 0xa05cff, mt: 3, bonus: 'dash', d: 'Whole set: you can dash again much sooner.' },
  crown: { name: 'The Old King\'s Gold', short: 'Crowned', cut: .36, need: 4, price: 2000, c: 0xc89a3c, c2: 0x7a2f28, g: 0xff5a3a, mt: 3, bonus: 'mend', d: 'Whole set: your wounds close slowly.' },
};
export const SETIDS = Object.keys(SETS), pieceName = (set, slot) => `${SETS[set].short} ${SLOTNAME[slot]}`, piecePrice = (set, slot) => Math.round(SETS[set].price * SHARE[slot] / 5) * 5;
export const allPieces = () => SETIDS.flatMap(s => SLOTS.map(p => `${s}:${p}`));
export const freshArmor = () => ({ own: {}, on: { helm: null, chest: null, arms: null } });
export function repairArmor(a) { const f = freshArmor(); for (const k in a?.own || {}) { const [s, p] = k.split(':'); if (SETS[s] && SLOTS.includes(p) && a.own[k]) f.own[k] = 1; } for (const p of SLOTS) { const s = a?.on?.[p]; if (s && f.own[`${s}:${p}`]) f.on[p] = s; } return f; }
export const cutOf = on => SLOTS.reduce((s, p) => s + (SETS[on?.[p]]?.cut || 0) * SHARE[p], 0);
export const bonusOf = on => on && on.helm && on.helm === on.chest && on.helm === on.arms ? SETS[on.helm].bonus : '';
export const cleanOn = o => { const r = {}; for (const p of SLOTS) r[p] = SETS[o?.[p]] ? o[p] : null; return r; };
const C = Math.cos, S = Math.sin;
// helm: around a head of radius .158 that faces -Z. chest: hangs from the head, shoulders at -.31. arms: hand at the origin, forearm toward +Z
const MAKE = {
  helm(g, id, q) {
    g.mt = q.mt; g.lathe([[.187, -.06], [.195, -.02], [.19, .05], [.16, .125], [.1, .172], [0, .19]], q.c, { n: 20, c2: q.c }); g.tor(.19, .013, q.g, { p: [0, -.03, 0], r: [1.57, 0, 0], n: 24, k: 5 });
    for (const s of [-1, 1]) { g.lathe([[.0, -.1], [.05, -.09], [.062, 0], [.05, .09], [0, .1]], q.c2, { p: [s * .165, -.075, .015], n: 10, s: [.45, 1, 1.1] }); }
    if (id === 'leather') { g.box(.02, .035, .3, q.c2, { p: [0, .17, .0] }); g.lathe([[.19, -.012], [.235, -.02], [.24, -.005], [.19, .012]], q.c2, { p: [0, -.02, 0], n: 20 }); }
    if (id === 'iron') { g.box(.035, .13, .02, q.c2, { p: [0, -.02, -.195] }); for (let i = 0; i < 5; i++) g.cone(.018, .07, q.g, { p: [0, .2 - Math.abs(i - 2) * .018, (i - 2) * .06], n: 5 }); }
    if (id === 'crystal') for (let i = 0; i < 7; i++) { const a = (i - 3) * .42; g.cone(.028, .15 + .07 * C(a), q.g, { p: [S(a) * .13, .17 + .03 * C(a), .02], r: [.15, 0, -a * .75], n: 5, glow: .55 }); }
    if (id === 'shadow') { for (const s of [-1, 1]) g.tube([[s * .13, .1, 0], [s * .25, .2, .03], [s * .25, .36, -.02]], .035, .006, q.c2, { n: 7 }); g.box(.21, .02, .02, q.g, { p: [0, .02, -.187], glow: .8 }); }
    if (id === 'crown') { for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; g.cone(.024, .15, q.c, { p: [S(a) * .185, .1, -C(a) * .185], r: [-C(a) * .12, 0, -S(a) * .12], n: 5 }); g.ball(.016, q.g, { p: [S(a) * .197, .02, -C(a) * .197], d: 1, glow: .6 }); } }
    g.eye(.034, { p: [0, .085, -.177], r: [.35, Math.PI, 0], iris: q.g, glow: .7, lid: q.c2 });
  },
  chest(g, id, q) {
    g.mt = q.mt; const s = [1.18, 1, .8]; g.lathe([[.1, -.2], [.17, -.235], [.225, -.31], [.232, -.42], [.205, -.55], [.2, -.62], [.215, -.66], [0, -.66]], q.c, { n: 24, s }); g.lathe([[.16, -.215], [.185, -.2], [.18, -.175], [.15, -.185]], q.g, { n: 22, s }); g.tor(.212, .014, q.g, { p: [0, -.62, 0], r: [1.57, 0, 0], n: 24, k: 5, s: [1.18, .8, 1] });
    for (const k of [-1, 1]) { for (let i = 0; i < 3; i++) g.lathe([[.115 - i * .012, 0], [.12 - i * .012, .025], [.085 - i * .01, .085], [0, .105]], i % 2 ? q.c2 : q.c, { p: [k * (.265 + i * .022), -.33 - i * .055, 0], r: [0, 0, -k * (.35 + i * .22)], n: 14 }); g.pill([k * .03, -.3, -.175], [k * .16, -.36, -.165], .03, .02, q.c2, { n: 6 }); for (let i = 0; i < 3; i++) g.pill([k * .025, -.45 - i * .055, -.186 + i * .008], [k * .15, -.47 - i * .055, -.15], .014, .009, q.g, { n: 6 }); }
    if (id === 'crystal') for (const k of [-1, 1]) for (let i = 0; i < 3; i++) g.cone(.032, .2 - i * .03, q.g, { p: [k * (.27 + i * .045), -.2 - i * .03, .02 * i], r: [0, 0, -k * (.3 + i * .35)], n: 5, glow: .5 });
    if (id === 'shadow') for (const k of [-1, 1]) g.tube([[k * .28, -.28, 0], [k * .4, -.2, .04], [k * .42, -.04, .06]], .045, .008, q.c2, { n: 7 });
    if (id === 'crown') { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.cone(.018, .06, q.g, { p: [S(a) * .3, -.245, C(a) * .2], r: [0, 0, -S(a) * .5], n: 4, glow: .3 }); } g.lathe([[.24, -.64], [.3, -.95], [.27, -.95], [.21, -.64]], q.c2, { n: 20, s, mt: 4 }); }
    if (id === 'iron') for (const k of [-1, 1]) for (let i = 0; i < 3; i++) g.ball(.014, q.g, { p: [k * (.24 + i * .035), -.29 - i * .02, -.09], d: 1 });
    g.eye(.05, { p: [0, -.38, -.188], r: [0, Math.PI, 0], iris: q.g, glow: .7, lid: q.c2 });
  },
  arms(g, id, q) {
    g.mt = q.mt; const r = [1.57, 0, 0]; g.lathe([[.044, .0], [.052, .015], [.05, .1], [.062, .2], [.07, .225], [.05, .225]], q.c, { p: [0, 0, .035], r, n: 16 }); g.tor(.053, .008, q.g, { p: [0, 0, .06], n: 16, k: 5 }); g.tor(.066, .009, q.g, { p: [0, 0, .25], n: 16, k: 5 });
    for (let i = 0; i < 3; i++) g.rbox(.052 - i * .006, .012, .05, .005, i % 2 ? q.c : q.c2, { p: [0, .056 - i * .004, .1 + i * .046], r: [.1, 0, 0] }); if (id === 'crystal' || id === 'shadow' || id === 'crown') for (let i = 0; i < 3; i++) g.cone(.013, .06 + i * .012, id === 'crown' ? q.c : q.g, { p: [0, .08, .12 + i * .045], r: [.6, 0, 0], n: 5, glow: id === 'crown' ? 0 : .5 }); g.eye(.02, { p: [0, .066, .075], r: [-1.2, 0, 0], iris: q.g, glow: .8, lid: q.c2 });
  },
};
export const armorMesh = (set, slot) => { const m = new THREE.Mesh(cached(`armor:${set}:${slot}`, g => MAKE[slot](g, set, SETS[set])), worldMat2); m.name = 'armor'; return m; };
// dress anything that has a head, a body and two hands
export function dress(on, { head, body, hands }, old = []) { for (const m of old) m.removeFromParent(); const r = [], put = (p, s, slot) => { if (!p || !SETS[s]) return; const m = armorMesh(s, slot); p.add(m); r.push(m); }; put(head, on.helm, 'helm'); put(body, on.chest, 'chest'); for (const h of hands || []) put(h, on.arms, 'arms'); return r; }
