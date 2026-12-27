// Sky, water and light effects. All colours are gamma space, like the vertex-coloured models.
// The same curve and vignette that Babylon applies to the models (contrast, vignette in core.js); off while the bloom pipeline grades the picture.
const GRADE = `
  uniform vec4 uGrade;
  vec3 grade(vec3 c){
    c=clamp(c,0.,1.);
    c=mix(c,c*c*(3.-2.*c),uGrade.x);
    vec2 p=gl_FragCoord.xy*uGrade.zw-.5;
    return c*(1.-uGrade.y*smoothstep(.12,.62,dot(p,p)*1.25));
  }
`;
// Net of light in shallow water: folded waves, brightest where they meet
const CAUSTIC = `
  float caustic(vec2 uv,float t){
    vec2 p=mod(uv*6.2832,6.2832)-250.,i=p;
    float c=1.;
    for(int n=0;n<3;n++){
      float a=t*(1.-3.5/float(n+1));
      i=p+vec2(cos(a-i.x)+sin(a+i.y),sin(a-i.y)+cos(a+i.x));
      c+=1./length(vec2(p.x/(sin(i.x+a)/.005),p.y/(cos(i.y+a)/.005)));
    }
    return pow(abs(1.17-pow(c/3.,1.4)),8.);
  }
`;
const SKY = `
  uniform vec4 uSky[7];
  uniform vec3 uGlow,uSun;
  uniform float uSunR,uSunP,uTime,uDim;
  vec3 skyBase(vec3 d){
    float h=max(d.y,0.);
    vec2 a=normalize(d.xz+1e-5),b=normalize(uSun.xz);
    float s=max(dot(a,b),0.);
    float hh=h+(1.-pow(s,4.))*.085*smoothstep(.4,0.,h); // the brightest band stays around the sun
    vec3 c=uSky[0].rgb;
    for(int i=1;i<7;i++) c=mix(c,uSky[i].rgb,smoothstep(uSky[i-1].w,uSky[i].w,hh));
    float g=acos(clamp(dot(normalize(d),uSun),-1.,1.))/uSunR;
    c+=uGlow*uSunP*(.26*exp(-max(g-1.,0.)*1.7)+.07*exp(-g*.4));
    return c;
  }
`;

export const skyShader = {
  vertexSource: `
  precision highp float;
  attribute vec3 position;
  uniform mat4 viewProjection;
  uniform vec3 uEye;
  varying vec3 vD;
  void main(){
    vD=position;
    vec4 p=viewProjection*vec4(position*500.+uEye,1.);
    gl_Position=vec4(p.xy,p.w*.99999,p.w);
  }
`,
  fragmentSource: `
  precision highp float;
  varying vec3 vD;
  uniform vec3 uS1,uS2,uS3,uB1,uB2;
  uniform float uStars,uBars,uBeat;
  ${SKY}${GRADE}
  float hash(vec2 p){
    return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);
  }
  void main(){
    vec3 d=normalize(vD);
    vec3 c=skyBase(d);
    if(d.y>.02){
      vec2 q=vec2(atan(d.x,-d.z)*70.,asin(d.y)*70.),i=floor(q),f=fract(q)-.5;
      float r=hash(i);
      if(r>.90){
        vec2 o=(vec2(hash(i+3.1),hash(i+7.7))-.5)*.6;
        float l=length(f-o);
        float tw=.7+.3*sin(uTime*(1.+r*3.)+r*90.);
        c+=vec3(.8,.88,1.)*uStars*tw*smoothstep(.10,.0,l)*smoothstep(.04,.3,d.y)*(r-.88)*8.;
      }
    }
    vec3 rt=normalize(cross(uSun,vec3(0.,1.,0.))),up=cross(rt,uSun);
    if(dot(d,uSun)>0.){
      vec2 s=vec2(dot(d,rt),dot(d,up))/uSunR;
      float l=length(s),w=fwidth(l)*1.2;
      float disc=smoothstep(1.+w,1.-w,l);
      float k=(.32-s.y)*4.6,fr=fract(k),gap=clamp(.12+(.32-s.y)*.36,0.,.62),wk=fwidth(k)*1.1;
      float bar=s.y>.32?1.:1.-smoothstep(1.-gap-wk,1.-gap+wk,fr)*(1.-smoothstep(1.-wk,1.,fr));
      vec3 sc=mix(uS2,uS1,smoothstep(-.1,.85,s.y));
      sc=mix(uS3,sc,smoothstep(-1.05,.05,s.y));
      c=mix(c,sc*(1.+.12*uBeat),disc*bar*uSunP);
      // Wreath of bars around the sun, driven by the beat
      if(uBars>.01&&l>1.){
        float an=atan(s.x,s.y)*15.,id=abs(floor(an)+.5),f=abs(fract(an)-.5),h=.5+.5*sin(id*1.9+uTime*1.1)
          *sin(id*.71-uTime*.8);
        h=uBars*(.12+.62*h*h)*(.7+.55*uBeat);
        float r=l-1.09,aa=fwidth(an)*.8;
        float b=smoothstep(-w,w,r)*smoothstep(h+w,h-w,r)*smoothstep(.34+aa,.34-aa,f);
        c=mix(c,mix(uB1,uB2,clamp(r/.62,0.,1.)),b*.92*min(1.,uBars*2.));
      }
    }
    gl_FragColor=vec4(grade(c)*uDim,1.);
  }
`,
  attributes: ["position"],
};

export const MAX_LIGHTS = 12,
  RINGS = 6;
export const waterShader = {
  vertexSource: `
  precision highp float;
  attribute vec3 position;
  uniform mat4 viewProjection;
  uniform vec3 uEye;
  varying vec3 vP;
  void main(){
    vP=vec3(position.x*900.+uEye.x,0.,position.z*900.+uEye.z);
    gl_Position=viewProjection*vec4(vP,1.);
  }
`,
  fragmentSource: `
  precision highp float;
  varying vec3 vP;
  uniform vec3 uEye,uR,uU,uDeep,uNear,uTint,uCity;
  uniform vec2 uScroll;
  uniform vec4 uLd[${MAX_LIGHTS}];
  uniform vec3 uLc[${MAX_LIGHTS}];
  uniform float uN,uWarm;
  uniform vec4 uRip[${RINGS}];
  uniform vec3 uRipC[${RINGS}];
  uniform vec4 uShal[5];
  uniform vec3 uShalC,uB1,uB2;
  uniform float uGrid,uBeat;
  uniform vec4 uBoat;
  uniform float uWake;
  ${SKY}${GRADE}${CAUSTIC}
  void main(){
    vec3 e=vP-uEye;
    float dist=length(e);
    vec3 v=e/dist;
    vec2 q=vP.xz+uScroll;
    float t=uTime;
    float near=1./(1.+dist*.03);
    vec2 g=vec2(0.);
    float a=dot(q,vec2(.31,.95))*.55+t*.9;
    g+=vec2(.31,.95)*cos(a)*.10;
    a=dot(q,vec2(-.8,.6))*.9+t*1.15;
    g+=vec2(-.8,.6)*cos(a)*.08;
    a=dot(q,vec2(.95,-.2))*2.1-t*1.7+sin(q.y*.8);
    g+=vec2(.95,-.2)*cos(a)*.09*near*1.6;
    a=dot(q,vec2(.2,1.))*3.7+t*2.3+sin(q.x*1.3+t)*1.2;
    g+=vec2(.2,1.)*cos(a)*.13*near*1.8;
    g*=mix(.35,1.,near);
    // Rings of waves: they bend the surface, everything it mirrors and the light lines on it
    vec2 bend=vec2(0.);
    vec3 rings=vec3(0.);
    for(int i=0;i<${RINGS};i++){
      if(uRip[i].w>.002){
        vec2 o=vP.xz-uRip[i].xy;
        float l=length(o)+1e-3,w=.5+uRip[i].z*.10,d=(l-uRip[i].z)/w,k=uRip[i].w*exp(-d*d*.8);
        g+=o/l*k*cos(d*3.6)*.62;
        bend+=o/l*k*sin(d*2.4)*w;
        rings+=uRipC[i]*uRip[i].w*(exp(-d*d*5.)+.30*exp(-(d+1.5)*(d+1.5)*5.)+.14*exp(max(-d,0.)*-.7)*step(d,0.));
      }
    }
    vec3 n=normalize(vec3(-g.x,1.,-g.y));
    float fr=.06+.86*pow(1.-max(dot(-v,n),0.),3.2);
    vec3 r=reflect(v,n);
    r.y=abs(r.y)+.015;
    vec3 c=mix(uDeep,uNear,near*1.3)+uTint*(.16+.5*max(g.x+g.y,0.))*near;
    c=mix(c,skyBase(normalize(r))*.86,fr);
    // the town at the horizon as soft vertical streaks
    float az=atan(r.x,-r.z);
    float city=(.5+.5*sin(az*61.))*(.5+.5*sin(az*143.+1.))*exp(-r.y*11.)*step(r.z,0.);
    c+=uCity*city*.55;
    for(int i=0;i<${MAX_LIGHTS};i++){
      if(float(i)>=uN)break;
      vec3 d=v-uLd[i].xyz;
      float w=uLd[i].w,x=dot(d,uR)+g.x*.16,y=dot(d,uU)+g.y*.10;
      float s=exp(-x*x/(w*w))*exp(-abs(y)/(w*2.2+.035));
      c+=uLc[i]*s*(.62+.38*sin(q.y*5.2+q.x*1.7+t*2.+float(i)));
    }
    // Shallow water around the islands
    for(int i=0;i<5;i++){
      if(uShal[i].w>.01){
        vec2 o=vP.xz-uShal[i].xy;
        float m=smoothstep(uShal[i].z*1.95,uShal[i].z*.95,length(o)+g.x*uShal[i].z*.25)*uShal[i].w;
        if(m>.01){
          float s=uShal[i].z*1.5;
          c=mix(c,uShalC*.55,m*.5);
          c+=uShalC*caustic(o/s+g*.05,t*.45+float(i))*m*.85;
        }
      }
    }
    c+=rings*(.8+.4*(g.x+g.y));
    if(uGrid>.01){
      vec2 s=(q+bend*1.5+g*.35)/vec2(3.6,5.2),w=fwidth(s)*1.1+.008,f=abs(fract(s-.5)-.5),
        n=(1.-smoothstep(w*.5,w*1.7,f))*min(vec2(1.),.10/w),h=exp(-f*16.)*.16;
      c+=(uB1*(n.x+h.x)+mix(uB1,uB2,.65)*(n.y+h.y))*uGrid*(.5+.5*uBeat)*exp(-dist*.011);
    }
    if(uWake>.01){
      vec2 o=vP.xz-uBoat.xy;
      float u=-dot(o,uBoat.zw),l=abs(dot(o,vec2(-uBoat.w,uBoat.z)));
      float len=smoothstep(26.,0.,u)*smoothstep(-1.4,1.2,u),arm=l-(.32+max(u,0.)*.17);
      float foam=exp(-arm*arm*(9./(1.+max(u,0.)*.25)))*.8+exp(-l*l*5.)*.45*smoothstep(9.,0.,u);
      float br=.68+.32*sin(q.x*2.6+q.y*.6+t)*sin(q.y*3.7+sin(q.x*2.1)*1.3);
      c+=vec3(.62,.95,1.)*foam*br*len*uWake*.75;
    }
    c=mix(c,skyBase(vec3(v.x,.012,v.z)),smoothstep(70.,420.,dist)*.7);
    gl_FragColor=vec4(grade(c)*uDim,1.);
  }
`,
  attributes: ["position"],
};

// Additive light shapes. style: 0 beam, 1 disc, 2 ring, 3 column, 4 speed lines, 5 trail, 6 halo, 7 net of light
export const fxShader = {
  vertexSource: `
  precision highp float;
  attribute vec3 position;
  attribute vec2 uv;
  uniform mat4 world,viewProjection;
  uniform float uStyle,uShift;
  varying vec2 vU;
  varying float vF;
  void main(){
    vU=uv;
    vec3 p=position;
    vF=1.;
    if(uStyle>3.5&&uStyle<4.5){
      p.z=mod(p.z+uShift,90.)-78.;
      vF=smoothstep(-78.,-45.,p.z)*smoothstep(10.,-2.,p.z);
    }
    gl_Position=viewProjection*world*vec4(p,1.);
  }
`,
  fragmentSource: `
  precision highp float;
  varying vec2 vU;
  varying float vF;
  uniform vec4 uTint;
  uniform float uStyle,uTime;
  ${CAUSTIC}
  void main(){
    float a=0.;
    vec2 p=vU*2.-1.;
    float l=length(p);
    if(uStyle<.5){
      float x=abs(p.x);
      a=pow(max(1.-x,0.),1.6)*pow(1.-vU.y,1.3)*smoothstep(0.,.03,vU.y);
    }
    else if(uStyle<1.5) a=pow(max(1.-l,0.),1.7);
    else if(uStyle<2.5) a=smoothstep(.12,0.,abs(l-.86))+.18*smoothstep(1.,.2,l)*step(l,.86);
    else if(uStyle<3.5) a=pow(1.-vU.y,2.2)*(.75+.25*sin(vU.x*50.+uTime*.8));
    else if(uStyle<4.5) a=(1.-abs(p.x))*smoothstep(0.,.5,vU.y)*smoothstep(1.,.7,vU.y);
    else if(uStyle<5.5) a=pow(max(1.-abs(p.x),0.),1.3)*pow(1.-vU.y,1.6);
    else if(uStyle<6.5) a=exp(-l*l*5.)*smoothstep(1.,.7,l);
    else a=caustic(vU*1.7,uTime*.5)*smoothstep(1.,.93,l)*1.2;
    gl_FragColor=vec4(uTint.rgb*a*uTint.a*vF,1.);
  }
`,
  attributes: ["position", "uv"],
};

// Particles move on the GPU: a spawn writes start, velocity, colour, (birth, life, size, gravity) once.
export const sparkShader = {
  vertexSource: `
  precision highp float;
  attribute vec3 position;
  attribute vec3 normal;
  attribute vec4 color;
  attribute vec2 uv;
  attribute vec4 aux;
  uniform mat4 viewProjection;
  uniform vec3 uR,uU;
  uniform float uTime,uDrag;
  varying vec2 vU;
  varying vec4 vC;
  void main(){
    float t=uTime-aux.x,k=t/aux.y;
    vU=uv;
    vC=color;
    if(k<0.||k>=1.){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    float d=uDrag*color.a;
    vec3 p=position+normal*(d>.01?(1.-exp(-d*t))/d:t);
    p.y-=aux.w*t*t*.5;
    float s=aux.z*(1.-k*.55)*(.35+.65*smoothstep(0.,.25,k));
    vC.a=smoothstep(0.,.28,k)*pow(1.-k,1.2);
    // Fast sparks are drawn as streaks along their way across the screen
    vec3 v=normal*exp(-d*t)-vec3(0.,aux.w*t,0.);
    vec2 m=vec2(dot(v,uR),dot(v,uU));
    float q=length(m),st=min(q*.045,s*11.);
    m=q>.01?m/q:vec2(0.,1.);
    s*=mix(1.,.5,min(1.,st/(s*3.)));
    vec2 o=m*uv.y*(s+st)+vec2(m.y,-m.x)*uv.x*s;
    gl_Position=viewProjection*vec4(p+uR*o.x+uU*o.y,1.);
  }
`,
  fragmentSource: `
  precision highp float;
  varying vec2 vU;
  varying vec4 vC;
  void main(){
    float l=dot(vU,vU);
    if(l>1.)discard;
    float a=pow(1.-l,2.4);
    gl_FragColor=vec4((vC.rgb*a+vec3(.8)*pow(1.-l,14.))*vC.a*.8,1.);
  }
`,
  attributes: ["position", "normal", "color", "uv", "aux"],
};

// The neon sign around the HTML board, drawn on a rectangle of the screen. Everything is measured in px of the window:
// a tube of several pieces with holders, a finer one behind it, the plate, a striped sun behind the upper edge and the
// light of the tube on the water below.
export const signShader = {
  vertexSource: `
  precision highp float;
  attribute vec3 position;
  uniform vec4 uArea;
  uniform vec2 uSize;
  varying vec2 vP;
  void main(){
    vP=mix(uArea.xy,uArea.zw,position.xy);
    gl_Position=vec4(vP.x/uSize.x*2.-1.,1.-vP.y/uSize.y*2.,.0,1.);
  }
`,
  fragmentSource: `
  precision highp float;
  varying vec2 vP;
  uniform vec4 uBox,uTitle,uSunAt;
  uniform vec3 uTone;
  uniform vec2 uShift;
  uniform float uMix,uTime,uAge,uRun,uBeat,uOpen;
  float box(vec2 p,vec2 b,float r){
    vec2 q=abs(p)-b+r;
    return length(max(q,0.))+min(max(q.x,q.y),0.)-r;
  }
  float hash(float n){
    return fract(sin(n*91.7)*4375.5);
  }
  float ignite(float u){
    return u<0.?0.:u<.12?.55*u/.12:u<.34?.55*(1.-(u-.12)/.22)+.06:u<.62?.06+.94*smoothstep(.34,.62,u):1.;
  }
  vec3 hue(float k){
    return k<.5?mix(vec3(.06,.86,.86),vec3(1.,.2,.56),smoothstep(.12,.5,k))
      :mix(vec3(1.,.2,.56),vec3(1.,.36,.05),smoothstep(.5,.85,k));
  }
  void main(){
    const float rad=20.;
    vec2 b=uBox.zw,p=vP-uBox.xy;
    float d=box(p,b,rad),L=4.*(b.x+b.y);
    vec4 o=vec4(0.); // premultiplied
    // sun behind the upper edge
    if(uSunAt.w>0.){
      vec2 q=vP-uSunAt.xy+uShift*1.6;
      float R=uSunAt.z,l=length(q),up=-q.y/R;
      if(vP.y<uBox.y-b.y+6.){
        float a=smoothstep(R+.7,R-.7,l),gap=smoothstep(.9,-.9,abs(fract(up*5.2+.18)-.5)
          *R/5.2-mix(3.4,.6,clamp(up*1.5,0.,1.)));
        vec3 c=mix(vec3(1.,.22,.5),vec3(1.,.8,.2),smoothstep(.05,.85,up));
        float k=ignite(uAge-.55);
        vec3 dark=vec3(.09,.05,.24);
        o=vec4(mix(c*(.22+.85*k),dark,step(up,.72)*gap),1.)*a;
        float ring=exp(-abs(l-R-3.)*.9);
        o.rgb+=vec3(1.,.55,.2)*(ring*.9+exp(-abs(l-R)/11.)*.35)*k*step(R,l+1.);
        o.a=max(o.a,ring*.4);
      }
    }
    // the finer tube behind
    {
      vec2 q=p-vec2(5.,6.)-uShift;
      float e=abs(box(q,b+3.,23.)),k=ignite(uAge-.35);
      vec3 c=mix(hue(1.-clamp(.5+.5*dot(q/b,vec2(.5,-.5)),0.,1.)),uTone,uMix*.7);
      o.rgb+=c*(smoothstep(1.7,.4,e)*.75+exp(-e/7.)*.16)*k;
      o.a=max(o.a,smoothstep(1.7,.4,e)*.7);
    }
    // plate, also behind the lettering
    float plate=d;
    if(uTitle.w>0.) plate=min(plate,box(vP-uTitle.xy,uTitle.zw,10.));
    float pa=smoothstep(.8,-.8,plate);
    o=mix(o,vec4(.071,.055,.215,1.),pa);
    // the tube
    vec2 q=p;
    vec2 h=b;
    if(uTitle.w>0.){
      float top=uTitle.y-(uBox.y-b.y);
      q.y-=top*.5;
      h.y-=top*.5;
    }
    float t=box(q,h+3.,rad+3.),e=abs(t),k=clamp(.5+.5*(q.x/h.x*.62-q.y/h.y*.38),0.,1.);
    // way along the outline from the upper left corner, 0..1
    vec2 g=abs(q)-h;
    float s=g.y>g.x?(q.y<0.?q.x+h.x:2.*h.x+2.*h.y+h.x-q.x):(q.x>0.?2.*h.x+q.y+h.y:4.*h.x+2.*h.y+h.y-q.y);
    s/=L;
    float ends=1e3,hold=1e3;
    vec2 at;
    for(int i=0;i<5;i++){
      at=i==0?vec2(h.x*.30,-h.y-3.):i==1?vec2(h.x+3.,h.y*.22):i==2?vec2(h.x*.46,h.y+3.):i==3?vec2(-h.x*.52,h.y+3.)
        :vec2(-h.x-3.,-h.y*.1);
      if(i==0&&uTitle.w>0.) at.x=max(at.x,uTitle.x-uBox.x+uTitle.z+34.);
      if(i==0&&at.x>h.x-30.) continue;
      vec2 r=q-at;
      ends=min(ends,length(r));
      vec2 along=(i==1||i==4)?vec2(0.,1.):vec2(1.,0.);
      float n=abs(dot(r,along));
      hold=min(hold,box(vec2(n-15.,dot(r,along.yx)),vec2(2.6,5.6),1.6));
    }
    float open1=smoothstep(3.6,5.,ends);
    if(uTitle.w>0.&&q.y<-h.y*.5&&q.y<0.) {
      float w=abs(vP.x-uTitle.x)-uTitle.z;
      if(abs(vP.y-uTitle.y)<uTitle.w+14.){
        open1*=smoothstep(-1.,1.,w);
        ends=min(ends,max(w,0.)+3.);
      }
    }
    float seg=floor(s*5.+.35),on=ignite(uAge-.08-hash(seg+2.)*.55)*(1.+.22*uBeat);
    vec3 c=mix(hue(k),uTone,uMix);
    float run=0.;
    if(uRun>=0.){
      float a=fract(uRun-s+1.);
      run=exp(-a*L/90.)*step(a,.6)+exp(-(1.-a)*L/14.);
    }
    float warm=mix(.35,1.,smoothstep(4.,16.,ends)),glow=(exp(-e/5.)*.55+exp(-e/20.)*.26)
      *mix(.5,1.,smoothstep(0.,14.,ends));
    float body=smoothstep(3.5,2.3,e)*open1,core=smoothstep(1.9,.3,e)*open1;
    float inside=smoothstep(4.,-16.,d);
    o=mix(o,vec4(c*.16,1.),body*.9);
    o.rgb+=(c*(body*.95+glow*mix(1.,.55,inside))+vec3(1.,.95,.9)*core*.62)*on*warm+(c*.7+.5)*run
      *(body+exp(-e/9.)*.55)*open1;
    o.a=max(o.a,glow*.25*on);
    if(hold<1.){
      float a=smoothstep(.7,-.5,hold);
      o=mix(o,vec4(mix(vec3(.20,.16,.42),c*.5+.18,.35*on)+.14*smoothstep(1.,-2.,hold),1.),a);
    }
    // its light on the water
    float y=vP.y-uBox.y-b.y-10.;
    if(y>0.&&uBox.y+b.y<9e3){
      float x=p.x+sin(y*.21+uTime*1.7)*(2.+y*.07),r=smoothstep(b.x+6.,b.x-14.,abs(x)),w=.35+.65
        *smoothstep(-.2,.9,sin(y*.62-uTime*1.9+sin(x*.035+uTime*.6)*1.7));
      o.rgb+=mix(hue(clamp(.31+.31*x/b.x,0.,1.)),uTone,uMix)*r*w*exp(-y/30.)*.42*on*(1.-o.a);
    }
    gl_FragColor=vec4(o.rgb,o.a)*uOpen;
  }
`,
  attributes: ["position"],
};
