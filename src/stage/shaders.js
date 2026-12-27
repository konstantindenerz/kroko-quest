// Sky, water and light effects. All colours are gamma space, like the vertex-coloured models.
const SKY = `
uniform vec4 uSky[7]; uniform vec3 uGlow,uSun; uniform float uSunR,uSunP,uTime,uDim;
vec3 skyBase(vec3 d){
  float h=max(d.y,0.);
  vec2 a=normalize(d.xz+1e-5),b=normalize(uSun.xz); float s=max(dot(a,b),0.);
  float hh=h+(1.-pow(s,4.))*.085*smoothstep(.4,0.,h);   // the brightest band stays around the sun
  vec3 c=uSky[0].rgb; for(int i=1;i<7;i++) c=mix(c,uSky[i].rgb,smoothstep(uSky[i-1].w,uSky[i].w,hh));
  float g=acos(clamp(dot(normalize(d),uSun),-1.,1.))/uSunR;
  c+=uGlow*uSunP*(.26*exp(-max(g-1.,0.)*1.7)+.07*exp(-g*.4));
  return c;
}`;

export const skyShader = {
  vertexSource: `precision highp float; attribute vec3 position; uniform mat4 viewProjection; uniform vec3 uEye; varying vec3 vD;
void main(){ vD=position; vec4 p=viewProjection*vec4(position*500.+uEye,1.); gl_Position=vec4(p.xy,p.w*.99999,p.w); }`,
  fragmentSource: `precision highp float; varying vec3 vD; uniform vec3 uS1,uS2,uS3; uniform float uStars; ${SKY}
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec3 d=normalize(vD); vec3 c=skyBase(d);
  if(d.y>.02){ vec2 q=vec2(atan(d.x,-d.z)*70.,asin(d.y)*70.),i=floor(q),f=fract(q)-.5; float r=hash(i);
    if(r>.90){ vec2 o=(vec2(hash(i+3.1),hash(i+7.7))-.5)*.6; float l=length(f-o); float tw=.7+.3*sin(uTime*(1.+r*3.)+r*90.);
      c+=vec3(.8,.88,1.)*uStars*tw*smoothstep(.10,.0,l)*smoothstep(.04,.3,d.y)*(r-.88)*8.; } }
  vec3 rt=normalize(cross(uSun,vec3(0.,1.,0.))),up=cross(rt,uSun);
  if(dot(d,uSun)>0.){ vec2 s=vec2(dot(d,rt),dot(d,up))/uSunR; float l=length(s),w=fwidth(l)*1.2;
    float disc=smoothstep(1.+w,1.-w,l);
    float k=(.32-s.y)*4.6,fr=fract(k),gap=clamp(.12+(.32-s.y)*.36,0.,.62),wk=fwidth(k)*1.1;
    float bar=s.y>.32?1.:1.-smoothstep(1.-gap-wk,1.-gap+wk,fr)*(1.-smoothstep(1.-wk,1.,fr));
    vec3 sc=mix(uS2,uS1,smoothstep(-.1,.85,s.y)); sc=mix(uS3,sc,smoothstep(-1.05,.05,s.y));
    c=mix(c,sc,disc*bar*uSunP); }
  gl_FragColor=vec4(c*uDim,1.);
}`,
  attributes: ["position"],
};

export const MAX_LIGHTS = 12;
export const waterShader = {
  vertexSource: `precision highp float; attribute vec3 position; uniform mat4 viewProjection; uniform vec3 uEye; varying vec3 vP;
void main(){ vP=vec3(position.x*900.+uEye.x,0.,position.z*900.+uEye.z); gl_Position=viewProjection*vec4(vP,1.); }`,
  fragmentSource: `precision highp float; varying vec3 vP; uniform vec3 uEye,uR,uU,uDeep,uNear,uTint,uCity; uniform vec2 uScroll;
uniform vec4 uLd[${MAX_LIGHTS}]; uniform vec3 uLc[${MAX_LIGHTS}]; uniform float uN,uWarm; uniform vec4 uRip[3]; uniform vec3 uRipC[3]; uniform vec4 uBoat; uniform float uWake; ${SKY}
void main(){
  vec3 e=vP-uEye; float dist=length(e); vec3 v=e/dist; vec2 q=vP.xz+uScroll; float t=uTime;
  float near=1./(1.+dist*.03); vec2 g=vec2(0.);
  float a=dot(q,vec2(.31,.95))*.55+t*.9; g+=vec2(.31,.95)*cos(a)*.10;
  a=dot(q,vec2(-.8,.6))*.9+t*1.15; g+=vec2(-.8,.6)*cos(a)*.08;
  a=dot(q,vec2(.95,-.2))*2.1-t*1.7+sin(q.y*.8); g+=vec2(.95,-.2)*cos(a)*.09*near*1.6;
  a=dot(q,vec2(.2,1.))*3.7+t*2.3+sin(q.x*1.3+t)*1.2; g+=vec2(.2,1.)*cos(a)*.13*near*1.8;
  g*=mix(.35,1.,near);
  vec3 n=normalize(vec3(-g.x,1.,-g.y));
  float fr=.06+.86*pow(1.-max(dot(-v,n),0.),3.2);
  vec3 r=reflect(v,n); r.y=abs(r.y)+.015;
  vec3 c=mix(uDeep,uNear,near*1.3)+uTint*(.16+.5*max(g.x+g.y,0.))*near;
  c=mix(c,skyBase(normalize(r))*.86,fr);
  // the town at the horizon as soft vertical streaks
  float az=atan(r.x,-r.z); float city=(.5+.5*sin(az*61.))*(.5+.5*sin(az*143.+1.))*exp(-r.y*11.)*step(r.z,0.);
  c+=uCity*city*.55;
  for(int i=0;i<${MAX_LIGHTS};i++){ if(float(i)>=uN)break;
    vec3 d=v-uLd[i].xyz; float w=uLd[i].w,x=dot(d,uR)+g.x*.16,y=dot(d,uU)+g.y*.10;
    float s=exp(-x*x/(w*w))*exp(-abs(y)/(w*2.2+.035));
    c+=uLc[i]*s*(.62+.38*sin(q.y*5.2+q.x*1.7+t*2.+float(i))); }
  for(int i=0;i<3;i++){ if(uRip[i].w>.001){ float d=length(vP.xz-uRip[i].xy)-uRip[i].z,w=.35+uRip[i].z*.10;
    c+=uRipC[i]*uRip[i].w*(exp(-d*d/(w*w))+.25*exp(-max(-d,0.)*.5)*step(d,0.)); } }
  if(uWake>.01){ vec2 o=vP.xz-uBoat.xy; float u=-dot(o,uBoat.zw),l=abs(dot(o,vec2(-uBoat.w,uBoat.z)));
    float len=smoothstep(26.,0.,u)*smoothstep(-1.4,1.2,u),arm=l-(.32+max(u,0.)*.17);
    float foam=exp(-arm*arm*(9./(1.+max(u,0.)*.25)))*.8+exp(-l*l*5.)*.45*smoothstep(9.,0.,u);
    float br=.68+.32*sin(q.x*2.6+q.y*.6+t)*sin(q.y*3.7+sin(q.x*2.1)*1.3);
    c+=vec3(.62,.95,1.)*foam*br*len*uWake*.75; }
  c=mix(c,skyBase(vec3(v.x,.012,v.z)),smoothstep(70.,420.,dist)*.7);
  gl_FragColor=vec4(c*uDim,1.);
}`,
  attributes: ["position"],
};

// Additive light shapes. style: 0 beam, 1 disc, 2 ring, 3 column, 4 speed lines, 5 trail, 6 halo
export const fxShader = {
  vertexSource: `precision highp float; attribute vec3 position; attribute vec2 uv; uniform mat4 world,viewProjection; uniform float uStyle,uShift; varying vec2 vU; varying float vF;
void main(){ vU=uv; vec3 p=position; vF=1.;
  if(uStyle>3.5&&uStyle<4.5){ p.z=mod(p.z+uShift,90.)-78.; vF=smoothstep(-78.,-45.,p.z)*smoothstep(10.,-2.,p.z); }
  gl_Position=viewProjection*world*vec4(p,1.); }`,
  fragmentSource: `precision highp float; varying vec2 vU; varying float vF; uniform vec4 uTint; uniform float uStyle,uTime;
void main(){ float a=0.; vec2 p=vU*2.-1.; float l=length(p);
  if(uStyle<.5){ float x=abs(p.x); a=pow(max(1.-x,0.),1.6)*pow(1.-vU.y,1.3)*smoothstep(0.,.03,vU.y); }
  else if(uStyle<1.5) a=pow(max(1.-l,0.),1.7);
  else if(uStyle<2.5) a=smoothstep(.12,0.,abs(l-.86))+.18*smoothstep(1.,.2,l)*step(l,.86);
  else if(uStyle<3.5) a=pow(1.-vU.y,2.2)*(.75+.25*sin(vU.x*50.+uTime*.8));
  else if(uStyle<4.5) a=(1.-abs(p.x))*smoothstep(0.,.5,vU.y)*smoothstep(1.,.7,vU.y);
  else if(uStyle<5.5) a=pow(max(1.-abs(p.x),0.),1.3)*pow(1.-vU.y,1.6);
  else a=exp(-l*l*5.)*smoothstep(1.,.7,l);
  gl_FragColor=vec4(uTint.rgb*a*uTint.a*vF,1.); }`,
  attributes: ["position", "uv"],
};

// Particles move on the GPU: a spawn writes start, velocity, colour, (birth, life, size, gravity) once.
export const sparkShader = {
  vertexSource: `precision highp float; attribute vec3 position; attribute vec3 normal; attribute vec4 color; attribute vec2 uv; attribute vec4 aux; uniform mat4 viewProjection; uniform vec3 uR,uU; uniform float uTime,uDrag; varying vec2 vU; varying vec4 vC;
void main(){ float t=uTime-aux.x,k=t/aux.y; vU=uv; vC=color;
  if(k<0.||k>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float d=uDrag*color.a; vec3 p=position+normal*(d>.01?(1.-exp(-d*t))/d:t); p.y-=aux.w*t*t*.5;
  float s=aux.z*(1.-k*.55)*(.35+.65*smoothstep(0.,.25,k)); vC.a=smoothstep(0.,.28,k)*pow(1.-k,1.2);
  gl_Position=viewProjection*vec4(p+(uR*uv.x+uU*uv.y)*s,1.); }`,
  fragmentSource: `precision highp float; varying vec2 vU; varying vec4 vC;
void main(){ float l=dot(vU,vU); if(l>1.)discard; float a=pow(1.-l,2.4); gl_FragColor=vec4((vC.rgb*a+vec3(.8)*pow(1.-l,14.))*vC.a,1.); }`,
  attributes: ["position", "normal", "color", "uv", "aux"],
};
