// Sky dome, stars, and the Moon - an enormous eye that drifts, blinks and follows you.
import * as THREE from 'three';
import { V, noise2, rand, damp, rng, clamp } from '../core/util.js';
import { U } from '../core/gfx.js';
let noiseTex;
export function getNoise() {
  if (noiseTex) return noiseTex; const N = 256, d = new Uint8Array(N * N * 4);
  const tile = (x, y, f, o) => { const u = x / N * f, v = y / N * f, a = u / f, b = v / f, n = (p, q) => noise2(p + o, q + o); return (n(u, v) * (1 - a) + n(u - f, v) * a) * (1 - b) + (n(u, v - f) * (1 - a) + n(u - f, v - f) * a) * b; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; d[i] = 255 * (tile(x, y, 5, 40) * .5 + tile(x, y, 11, 80) * .3 + tile(x, y, 27, 120) * .2); d[i + 1] = 255 * tile(x, y, 40, 200); d[i + 2] = 255 * tile(x, y, 9, 300); d[i + 3] = 255; }
  noiseTex = new THREE.DataTexture(d, N, N); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.magFilter = THREE.LinearFilter; noiseTex.generateMipmaps = true; noiseTex.needsUpdate = true; return noiseTex;
}
// Shared eye shader: what the front of an eyeball looks like, for the moon in the sky and for the final boss
const EYE = `
vec3 eyeColor(vec2 p,vec2 look,float blink,sampler2D T,vec3 iris,float rage,float t){
 float r=length(p); float a=atan(p.y,p.x);
 vec3 sc=mix(vec3(.86,.78,.70),vec3(.62,.36,.40),smoothstep(.45,1.,r));
 float vn=texture2D(T,vec2(a*.4775,r*.55)).g; float vv=texture2D(T,p*.9+3.).r; float vein=smoothstep(.10,.0,abs(vn-.5+(vv-.5)*.5))*smoothstep(.35,.95,r);
 sc=mix(sc,vec3(.55,.05,.10),vein*(.55+rage*.45)); sc*=.72+.28*vv*1.6;
 vec2 q=p-look*.42*(1.-r*.2); float ir=length(q); float ia=atan(q.y,q.x);
 float f=texture2D(T,vec2(ia*.9549,ir*.35+.1)).g*.6+texture2D(T,vec2(ia*.4775+.3,ir*.8)).b*.6;
 vec3 ic=iris*(.35+f*1.15)*(1.-smoothstep(.30,.44,ir)*.55)+vec3(1.,.62,.25)*smoothstep(.24,.13,ir)*.8*f;
 float R=.43; sc=mix(ic,sc,smoothstep(R-.015,R+.02,ir)); sc*=1.-.55*smoothstep(.06,.0,abs(ir-R));
 float pr=.15+.02*sin(t*.7)+rage*-.05; float pu=length(q*vec2(1.+rage*1.8,1.)); sc=mix(vec3(.012,.0,.02),sc,smoothstep(pr-.01,pr+.012,pu));
 sc+=vec3(1.,.95,.9)*smoothstep(.055,.03,length(q-vec2(-.13,.15)))*.8;
 float lid=mix(1.25,-.02,blink); float top=lid*(1.-p.x*p.x*.45), bot=-lid*(1.-p.x*p.x*.35);
 float cover=max(smoothstep(top-.01,top+.01,p.y),smoothstep(bot+.01,bot-.01,p.y));
 vec3 skin=mix(vec3(.20,.07,.20),vec3(.35,.13,.24),texture2D(T,vec2(p.x*.6,p.y*1.4)).r)*(.55+.45*smoothstep(1.,.0,abs(p.y)));
 skin*=.6+.4*smoothstep(0.,.12,min(abs(p.y-top),abs(p.y-bot)));
 return mix(sc,skin,cover);
}`;
export const eyeUniforms = () => ({ T: { value: getNoise() }, look: { value: new THREE.Vector2() }, blink: { value: 0 }, iris: { value: new THREE.Color(.62, .06, .16) }, rage: { value: 0 }, uTime: U.uTime, fade: { value: 1 } });
// A real eyeball: a sphere that turns, a cornea that bulges, wet highlights, two thick lids on a hinge, lashes, and the nerve behind.
// uniforms: look (where it turns), blink 0..1, rage, iris, flash. With sky:true it is drawn at the far end of the depth range, so
// everything in the world stands in front of it however far away it really is.
const SKYZ = 'uniform vec2 far; vec4 skyZ(vec4 p,float d){ if(far.y>0.) p.z=p.w*(.9997+.00012*clamp((d-far.x)/far.y,-1.,1.)); return p; }';
const eyeVert = `${SKYZ} uniform float r0; varying vec3 vP,vN,vV; void main(){ vec3 n=normalize(position); vP=n; vec3 q=position; float c=length(n.xy); if(n.z>0.) q+=vec3(0.,0.,1.)*r0*.13*(1.-smoothstep(.05,.52,c)); vec3 m=normal; if(n.z>0.) m=normalize(mix(normal,vec3(n.xy*2.1,1.),(1.-smoothstep(.36,.54,c))*.6)); vec4 w=modelMatrix*vec4(q,1.); vN=normalize(mat3(modelMatrix)*m); vV=normalize(cameraPosition-w.xyz); vec4 v=viewMatrix*w; gl_Position=skyZ(projectionMatrix*v,length(w.xyz-cameraPosition)); }`;
const lidVert = `${SKYZ} varying vec3 vP,vN,vV; void main(){ vP=position; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=skyZ(projectionMatrix*viewMatrix*w,length(w.xyz-cameraPosition)); }`;
function lidGeo(r) { // half a shell with a fat rolled rim and lashes, hinged on X, bulging toward +Y
  const g = []; const put = (geo, k) => { const n = geo.index ? geo.toNonIndexed() : geo; g.push([n, k]); };
  const prof = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI / 2; prof.push(new THREE.Vector2(Math.max(1e-3, Math.sin(a) * r * 1.075), Math.cos(a) * r * 1.075)); } put(new THREE.LatheGeometry(prof.reverse(), 44), 0);
  put(new THREE.TorusGeometry(r * 1.05, r * .062, 9, 60).rotateX(Math.PI / 2), 0); put(new THREE.TorusGeometry(r * 1.085, r * .03, 6, 60).rotateX(Math.PI / 2).translate(0, r * .13, 0), 0);
  for (let i = 0; i < 17; i++) { const a = Math.PI / 2 + (i - 8) * .155, l = r * (.17 + .1 * Math.sin(i * 2.1) ** 2); const c = new THREE.ConeGeometry(r * .017, l, 5); c.translate(0, l / 2, 0).rotateX(1.25).rotateY(Math.PI / 2 - a).translate(Math.cos(a) * r * 1.1, r * .015, Math.sin(a) * r * 1.1); put(c, 1); }
  const P = [], N = [], K = []; for (const [q, k] of g) { P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); for (let i = 0; i < q.attributes.position.count; i++) K.push(k); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('k', new THREE.Float32BufferAttribute(K, 1)); return o;
}
export function makeEyeBall(r, o = {}) { // local +Z is the way it faces
  const u = eyeUniforms(); u.flash = { value: 0 }; u.r0 = { value: r }; u.far = { value: new THREE.Vector2(0, o.sky ? 1 : 0) }; u.amb = { value: o.sky ? 1 : 0 }; const g = new THREE.Group(), LIT = 'vec3 L=normalize(vec3(-.35,.75,.55)); float l=.42+.62*max(0.,dot(N,L)); float rim=pow(1.-max(dot(N,normalize(vV)),0.),3.);';
  const ball = g.ball = new THREE.Mesh(new THREE.SphereGeometry(r, 56, 40), new THREE.ShaderMaterial({ uniforms: u, vertexShader: eyeVert, fragmentShader: `uniform sampler2D T; uniform float rage,uTime,flash; uniform vec3 iris; varying vec3 vP,vN,vV; ${EYE}
  void main(){ vec3 P=normalize(vP),N=normalize(vN); vec3 c; float n=texture2D(T,P.xy*.8).r; vec3 back=mix(vec3(.46,.17,.21),vec3(.2,.05,.14),n); if(P.z>0.) c=mix(back,eyeColor(P.xy,vec2(0.),-1.,T,iris,rage,uTime),smoothstep(.0,.25,P.z)); else c=back; ${LIT} vec3 H=normalize(L+normalize(vV)); float wet=pow(max(dot(N,H),0.),70.)*.9+pow(max(dot(N,H),0.),12.)*.12; float sh=smoothstep(-.75,.55,N.y*.8+N.z*.35); c*=mix(vec3(.42,.2,.34),vec3(1.,.93,.88),sh); c=c*l+vec3(.6,.12,.35)*rim*.4+vec3(1.,.93,.9)*wet*.75; c=mix(c,vec3(1.,.95,.8),flash); gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }` })); g.add(ball); g.material = ball.material;
  const lm = g.lidMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: lidVert.replace('varying vec3 vP', 'attribute float k; varying float vK; varying vec3 vP').replace('vP=position;', 'vP=position; vK=k;'), fragmentShader: `uniform sampler2D T; uniform float flash,r0; varying float vK; varying vec3 vP,vN,vV;
  void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 q=vP/r0; float a=atan(q.x,q.z); float n=texture2D(T,vec2(a*.35,q.y*.9)).r, f=texture2D(T,vec2(a*.9,q.y*2.6)).g; vec3 c=mix(vec3(.12,.035,.13),vec3(.27,.085,.19),n); c*=.7+.5*f; c*=1.-.45*smoothstep(.06,.0,abs(q.y-.2-.03*sin(a*7.))) ; c=mix(vec3(.40,.10,.17),c,smoothstep(.0,.09,q.y)); c=mix(c,vec3(.05,.02,.06),vK); ${LIT} c=c*l+vec3(.55,.2,.5)*rim*.4*(1.-vK); c=mix(c,vec3(1.,.95,.8),flash*.7); gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }` }); const lg = lidGeo(r), top = new THREE.Mesh(lg, lm), bot = new THREE.Mesh(lg, lm); const tp = new THREE.Group(), bp = new THREE.Group(); bot.scale.y = -1; tp.add(top); bp.add(bot); g.add(tp, bp);
  if (o.sky) { const N = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, w = (i % 3) * .5; N.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(Math.cos(a) * .55 * r, Math.sin(a) * .55 * r, -.8 * r), V(Math.cos(a + .3) * 1.02 * r, Math.sin(a + .3) * 1.02 * r, -1.0 * r), V(Math.cos(a + .6) * (1.35 + w * .3) * r, Math.sin(a + .6) * (1.2 + w * .3) * r, -1.05 * r), V(Math.cos(a + .75) * (1.75 + w * .5) * r, (Math.sin(a + .75) * 1.4 - .35) * r, -.85 * r)]), 20, r * .055, 6).toNonIndexed()); } const P = [], Q = [], K = []; for (const n of N) { const p = n.attributes.position.array, m = n.attributes.normal.array, uv = n.attributes.uv.array; for (let i = 0; i < p.length / 3; i++) { const t = uv[i * 2] ** 1.5 * .055 * r * .9; for (let k = 0; k < 3; k++) { P.push(p[i * 3 + k] - m[i * 3 + k] * t); Q.push(m[i * 3 + k]); } K.push(0); } } const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ng.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); ng.setAttribute('k', new THREE.Float32BufferAttribute(K, 1)); g.nerve = new THREE.Mesh(ng, lm); g.add(g.nerve); }
  // the lids follow the gaze a little, the way real ones do
  g.pose = () => { const b = u.blink.value, L = u.look.value; ball.rotation.set(-L.y * .62, L.x * .75, 0, 'YXZ'); const open = 1 - b; tp.rotation.x = -(open * .92 + L.y * .16 * open); bp.rotation.x = open * .74 - L.y * .12 * open; }; g.pose(); ball.onBeforeRender = g.pose; return g;
}
const DIST = 330;
export class Sky {
  constructor(scene) {
    this.g = new THREE.Group(); scene.add(this.g);
    this.u = { T: { value: getNoise() }, uTime: U.uTime, h: { value: new THREE.Color() }, m: { value: new THREE.Color() }, z: { value: new THREE.Color() }, c: { value: new THREE.Color() }, cl: { value: .6 }, md: { value: V(0, .4, -1).normalize() } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: this.u, vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `uniform sampler2D T; uniform float uTime,cl; uniform vec3 h,m,z,c,md; varying vec3 d;
    void main(){ vec3 n=normalize(d); float y=n.y; vec3 k=mix(h,m,smoothstep(-.02,.28,y)); k=mix(k,z,smoothstep(.22,.8,y));
     vec2 p=n.xz/(abs(y)+.28); float a=texture2D(T,p*.11+uTime*.0009).r, b=texture2D(T,p*.23-uTime*.0013+a*.12).r; float q=smoothstep(.46,.78,a*.6+b*.55)*cl*smoothstep(-.02,.12,y);
     k=mix(k,c*(.55+b*.9),q); float g=max(0.,dot(n,md)); k+=c*pow(g,9.)*.55; k+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5)*.006; gl_FragColor=vec4(max(k,0.),1.);
     #include <colorspace_fragment>
    }` })); this.dome.renderOrder = -10; this.dome.frustumCulled = false; this.g.add(this.dome);
    const R = rng(9), pos = [], sc = []; for (let i = 0; i < 700; i++) { const y = R() ** .7, a = R() * 6.283, s = Math.sqrt(1 - y * y); pos.push(Math.cos(a) * s * 380, y * 380, Math.sin(a) * s * 380); sc.push(1 + R() * 2.5); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('s', new THREE.Float32BufferAttribute(sc, 1));
    this.su = { uTime: U.uTime, a: { value: 1 }, eye: { value: 0 } };
    this.stars = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.su, vertexShader: 'attribute float s; uniform float uTime,eye; varying float v; void main(){ v=.45+.55*sin(uTime*(.3+s*.4)+s*40.); gl_PointSize=s*(1.6+eye*7.); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w*.99999; }', fragmentShader: 'uniform float a,eye; varying float v; void main(){ vec2 p=gl_PointCoord*2.-1.; float d=length(p); float k=max(0.,1.-d)*(.4+.6*v); if(eye>.5){ float open=max(.08,v); float lid=smoothstep(.0,.15,open*(1.-p.x*p.x)*.7-abs(p.y)); k=lid*(1.-smoothstep(.12,.22,d))*.0+lid*(d<.2?.05:.9); } gl_FragColor=vec4(vec3(1.,.86,.95)*k*a,1.); }' })); this.stars.renderOrder = -9; this.stars.frustumCulled = false; this.g.add(this.stars);
    this.moon = makeEyeBall(1, { sky: 1 }); this.mu = this.moon.material.uniforms; this.moon.traverse(m => { m.frustumCulled = false; }); this.g.add(this.moon); this.mp = V(); this.gaze = new THREE.Vector2();
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color(.7, .1, .35) } }, vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w*.99998; }', fragmentShader: `uniform vec3 c; varying vec2 u; void main(){ float g=max(0.,1.-length(u)); gl_FragColor=vec4(c,g*g*.95);
     #include <colorspace_fragment>
    }` })); this.halo.renderOrder = -8; this.halo.frustumCulled = false; this.g.add(this.halo); this.nextBlink = 6; this.bt = 9; this.t = 0; this.tl = V(); this.lidded = 0;
  }
  set(s) { // {h,m,z,c,cl,stars,moon:{az,el,size,iris},sun,sky,gnd,rim,fog:[n,f]}
    this.u.h.value.set(s.h); this.u.m.value.set(s.m); this.u.z.value.set(s.z); this.u.c.value.set(s.c); this.u.cl.value = s.cl ?? .7; this.su.a.value = s.stars ?? 1;
    const M = s.moon || {}, az = M.az ?? 0, el = M.el ?? .5; this.u.md.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); this.dir = this.u.md.value.clone(); this.R = (M.size ?? 190) * .42; this.moon.scale.setScalar(this.R); this.mu.far.value.set(DIST, this.R * 1.8); this.mu.r0.value = 1; this.halo.scale.setScalar(this.R * 2.3); this.moon.visible = this.halo.visible = M.hide !== true; this.mu.iris.value.set(M.iris ?? 0xb02a3e); this.halo.material.uniforms.c.value.set(M.halo ?? 0x8a1f55); this.place(V());
    U.uSunDir.value.copy(this.u.md.value).lerp(V(.3, 1, .4), .45).normalize(); U.uSunCol.value.set(s.sun ?? 0xc9a0c0).multiplyScalar(s.sunK ?? 1.5); U.uSky.value.set(s.sky ?? 0x5a4a7a).multiplyScalar(s.skyK ?? 1.3); U.uGnd.value.set(s.gnd ?? 0x3a2038); U.uRim.value.set(s.rim ?? 0x9a5aa8); U.uFogCol.value.set(s.fogc ?? s.h); U.uFog.value.set(...(s.fog || [14, 95]));
  }
  // it hangs at a real distance, so it slides a little against the mountains as you walk, and slowly rocks so you see round its sides
  place(cam) { if (!this.dir) return; const w = U.uTime.value; this.mp.copy(this.dir).multiplyScalar(DIST); this.mp.x -= cam.x * .55; this.mp.z -= cam.z * .55; this.mp.y -= clamp(cam.y, -20, 45) * .4; this.mp.setLength(DIST); this.u.md.value.copy(this.mp).normalize(); this.moon.position.copy(this.mp); this.moon.rotation.set(Math.asin(this.u.md.value.y), Math.atan2(-this.mp.x, -this.mp.z), 0, 'YXZ'); this.moon.rotation.y += Math.sin(w * .09) * .3; this.moon.rotation.x += Math.sin(w * .071 + 1) * .14; this.moon.rotation.z = Math.sin(w * .05) * .1; this.halo.position.copy(this.mp).multiplyScalar(1.02); this.halo.rotation.set(Math.asin(this.u.md.value.y), Math.atan2(-this.mp.x, -this.mp.z), 0, 'YXZ'); }
  update(dt, cam, headDir) {
    this.place(cam);
    this.g.position.copy(cam); this.t += dt; this.bt += dt; if (this.t > this.nextBlink) { this.t = 0; this.bt = 0; this.nextBlink = rand(7, 22); }
    const b = this.bt < 1.5 ? Math.sin(Math.min(1, this.bt / 1.5) * Math.PI) ** .6 : 0; this.mu.blink.value = Math.max(this.lidded, b, .06 + .05 * Math.sin(U.uTime.value * .11));
    // it looks around, then settles on you
    const w = U.uTime.value, k = .5 + .5 * Math.sin(w * .07); const tx = Math.sin(w * .13) * .6 * (1 - k) + headDir.x * -.12 * k, ty = Math.cos(w * .17) * .4 * (1 - k); this.mu.look.value.x = damp(this.mu.look.value.x, tx, .9, dt); this.mu.look.value.y = damp(this.mu.look.value.y, ty, .9, dt);
  }
}
