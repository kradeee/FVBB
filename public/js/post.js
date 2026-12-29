// Resa finale: occlusione ambientale, bagliore, tono e grana.
import * as THREE from 'three';

const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene().add(quad), qc = new THREE.Camera(); quad.frustumCulled = false;
const pass = (fs, un) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: Object.fromEntries(Object.entries(un).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false });

export class Post {
  constructor(r) {
    this.r = r; const t = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, ...o });
    this.main = t({ samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }); this.vm = t({ samples: 4 }); this.ao = t({ type: THREE.UnsignedByteType, depthBuffer: false }); this.b = [0, 1, 2, 3].map(() => t({ depthBuffer: false }));
    this.none = new THREE.DataTexture(new Uint8Array(4), 1, 1); this.none.needsUpdate = true;
    this.mao = pass(`varying vec2 u;uniform sampler2D dep;uniform mat4 ip;uniform mat4 pm;uniform vec2 px;
      vec3 P(vec2 q){vec4 v=ip*vec4(vec3(q,texture2D(dep,q).x)*2.-1.,1.);return v.xyz/v.w;}
      void main(){vec3 p=P(u);if(-p.z>90.){gl_FragColor=vec4(1.);return;}
        vec3 r=P(u+vec2(px.x,0.))-p,l=p-P(u-vec2(px.x,0.)),t=P(u+vec2(0.,px.y))-p,b=p-P(u-vec2(0.,px.y));
        vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
        float a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,o=0.;const float R=.75;float sr=min(.22,R*pm[1][1]*.5/-p.z);
        for(int i=0;i<12;i++){float f=(float(i)+.5)/12.,a=a0+float(i)*2.399963;vec2 q=u+vec2(cos(a)*px.x/px.y,sin(a))*sr*sqrt(f);
          vec3 d=P(q)-p;float L=length(d);o+=max(0.,dot(d/L,n)-.06)*smoothstep(R*1.6,R*.3,L);}
        gl_FragColor=vec4(mix(1.-min(1.,o/12.*2.1),1.,smoothstep(45.,90.,-p.z)));}`, { dep: null, ip: null, pm: null, px: new THREE.Vector2() });
    this.mdn = pass('varying vec2 u;uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 c=vec3(0.);for(int x=0;x<4;x++)for(int y=0;y<4;y++)c+=min(texture2D(t,u+(vec2(x,y)-1.5)*px).rgb,vec3(24.));c/=16.;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*(th>0.?smoothstep(th,th*2.2,l):1.),1.);}', { t: null, px: new THREE.Vector2(), th: 0 });
    this.mbl = pass('varying vec2 u;uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,u).rgb*.196;float w[4];w[0]=.175;w[1]=.121;w[2]=.065;w[3]=.041;for(int i=0;i<4;i++){vec2 o=d*(float(i)+1.);c+=(texture2D(t,u+o).rgb+texture2D(t,u-o).rgb)*w[i];}gl_FragColor=vec4(c,1.);}', { t: null, d: new THREE.Vector2() });
    this.mfin = pass(`varying vec2 u;uniform sampler2D t;uniform sampler2D v;uniform sampler2D a;uniform sampler2D b0;uniform sampler2D b1;uniform vec2 px;uniform float ex;uniform float useA;uniform float tm;
      vec3 rr(vec3 v){vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081;return a/b;}
      vec3 aces(vec3 c){const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);return clamp(B*rr(A*(c*ex/.6)),0.,1.);}
      void main(){vec3 c=texture2D(t,u).rgb;if(useA>.5){float o=0.;for(int x=-1;x<3;x++)for(int y=-1;y<3;y++)o+=texture2D(a,u+(vec2(x,y)-.5)*px).r;c*=o/16.;}
        vec4 g=texture2D(v,u);c=c*(1.-g.a)+g.rgb;c+=texture2D(b0,u).rgb*.10+texture2D(b1,u).rgb*.14;c=aces(c);
        float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,.94);c=mix(c*vec3(.95,.99,1.05),c*vec3(1.04,1.,.95),smoothstep(.05,.6,l));c=mix(c,c*c*(3.-2.*c),.22);
        vec2 q=u-.5;float vg=smoothstep(.95,.35,length(q));c*=mix(.72,1.,vg);
        float n=fract(sin(dot(gl_FragCoord.xy+tm,vec2(12.9898,78.233)))*43758.5453)-.5;c=pow(clamp(c,0.,1.),vec3(1./2.2));gl_FragColor=vec4(c+n*.016,1.);}`, { t: null, v: null, a: null, b0: null, b1: null, px: new THREE.Vector2(), ex: .8, useA: 1, tm: 0 });
  }
  size(w, h) {
    this.w = w; this.h = h; this.main.setSize(w, h); this.vm.setSize(w, h); const s = (t, k) => t.setSize(Math.max(2, w >> k), Math.max(2, h >> k)); s(this.ao, 1); s(this.b[0], 2); s(this.b[1], 2); s(this.b[2], 4); s(this.b[3], 4);
  }
  q(m, to) { quad.material = m; this.r.setRenderTarget(to); this.r.render(qs, qc); }
  /** Campioni di antialias: cambiarli ricrea le immagini. */
  samples(n) { if (this.main.samples === n) return; for (const t of [this.main, this.vm]) { t.samples = n; t.dispose(); } }
  render(scene, cam, vs, vcam, ao) {
    const r = this.r, { mao, mdn, mbl, mfin, b } = this; r.setClearColor(0, 0); r.setRenderTarget(this.main); r.clear(); r.render(scene, cam);
    if (ao) { r.setRenderTarget(this.vm); r.clear(); if (vs) r.render(vs, vcam); } else if (vs) { r.clearDepth(); r.render(vs, vcam); } // senza occlusione l'arma va direttamente sull'immagine
    if (ao) { mao.uniforms.dep.value = this.main.depthTexture; mao.uniforms.ip.value = cam.projectionMatrixInverse; mao.uniforms.pm.value = cam.projectionMatrix; mao.uniforms.px.value.set(1 / this.w, 1 / this.h); this.q(mao, this.ao); }
    const dn = (src, dst, th) => { mdn.uniforms.t.value = src.texture; mdn.uniforms.px.value.set(1 / src.width, 1 / src.height); mdn.uniforms.th.value = th; this.q(mdn, dst); };
    const bl = (x, y) => { mbl.uniforms.t.value = x.texture; mbl.uniforms.d.value.set(1.4 / x.width, 0); this.q(mbl, y); mbl.uniforms.t.value = y.texture; mbl.uniforms.d.value.set(0, 1.4 / x.height); this.q(mbl, x); };
    dn(this.main, b[0], 1.3); bl(b[0], b[1]); dn(b[0], b[2], 0); bl(b[2], b[3]);
    const f = mfin.uniforms; f.t.value = this.main.texture; f.v.value = ao ? this.vm.texture : this.none; f.a.value = this.ao.texture; f.b0.value = b[0].texture; f.b1.value = b[2].texture; f.px.value.set(1 / this.ao.width, 1 / this.ao.height); f.ex.value = r.toneMappingExposure; f.useA.value = ao ? 1 : 0; f.tm.value = performance.now() % 1000; this.q(mfin, null);
  }
}
