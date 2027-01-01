// 打つ瞬間の目線 (チーム専用): draws the scene (eyeShot.ts) on the graphics card, and with it each frame of the video:
// the match up to the hit, the flight into the hitter's eyes, the block as they see it with the way through lit, the
// ball, and the match again. The hall is the match's own empty picture (eyeHall.ts) laid back over the floor and walls.
import { t } from '../shared/i18n'
import { camOnWay, camRound, followHit, ease, lookAt, turned, V, type Cam, type V3 } from './eyeCam.ts'
import { boardsSeen, CROWD, HALL_R, standsOf, type Walls } from './eyeHall.ts'
import { chestNumber, solid, type Solid } from './eyeBody.ts'
import { ball as ballMesh, ballScale, colour, quad, tapes, type Colour, type Mesh } from './eyeMesh.ts'
import { rolled, type Cast, type Dig, type DigFrame } from './digShot.ts'
import { BALL, ballSpin, topspin, BLOCK_Y, flying, hitter, HOLD, ROUND, type EyeFrame, type EyeScene, type Figure } from './eyeShot.ts'

export interface Hall { px: Uint8ClampedArray; w: number; h: number; walls: Walls }

const VERT = `uniform vec3 C,R,D,F;uniform vec2 f;uniform float flip;uniform vec4 lean;layout(location=0)in vec3 p0;layout(location=1)in vec3 n;layout(location=2)in vec4 c;layout(location=3)in vec4 own;out vec3 P,N;out vec4 K,S;
void main(){S=own*vec4(2.,2.,2.,.1);vec3 p=p0+lean.xyz*clamp(p0.z/1.5,0.,1.)-vec3(0.,0.,lean.w);P=p;N=n;K=c;vec3 q=vec3(p.xy,p.z*flip)-C;float z=dot(q,F),a=.04,b=120.;gl_Position=vec4(dot(q,R)*f.x*2.,-dot(q,D)*f.y*2.,z*(b+a)/(b-a)-2.*a*b/(b-a),z);}`
// The hall's lamps as one broad light, nearly overhead. Seen from it: 28 m of floor, the net in the middle.
const LAMP = `const vec3 L=vec3(-.2170,.3256,.9203),LX=vec3(.9762,.0724,.2046),LY=vec3(0.,.9427,-.3335);const vec3 MID=vec3(4.5,9.,0.);`
const SHADOW = `${LAMP}uniform vec4 lean;layout(location=0)in vec3 p;void main(){vec3 q=p+lean.xyz*clamp(p.z/1.5,0.,1.)-vec3(0.,0.,lean.w)-MID;gl_Position=vec4(dot(q,LX)/14.,dot(q,LY)/14.,-dot(q,L)/16.,1.);}`
// How much of the lamps is hidden: softer the further what hides them is.
const SHADE = `${LAMP}uniform highp sampler2D dark;uniform float under,moment;uniform int taps;
float hid(vec3 P,float least,float most){if(under<.5)return 0.;vec3 q=P-MID;vec2 u=vec2(dot(q,LX),dot(q,LY))/28.+.5;if(u!=clamp(u,.01,.99))return 0.;float z=.5-dot(q,L)/32.,turn=6.283*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))+moment*.618),n=0.,sum=0.;
for(int i=0;i<taps/2;i++){float a=float(i)*2.4+turn,r=sqrt((float(i)+.5)/float(taps/2))*most/28.;float d=texture(dark,u+r*vec2(cos(a),sin(a))).r;if(d<z-.0006){sum+=z-d;n+=1.;}}
if(n<.5)return 0.;float wide=clamp(sum/n*32.*.13,least,most)/28.,s=0.;for(int i=0;i<taps;i++){float a=float(i)*2.4+turn,r=sqrt((float(i)+.5)/float(taps))*wide;s+=step(texture(dark,u+r*vec2(cos(a),sin(a))).r,z-.0006);}return s/float(taps);}`
// What is seen where the match's camera never looked: the hall's own tone, darker upwards.
const FAR = `uniform vec3 air,low;vec3 beyond(vec3 d){return d.z>0.?mix(air*.30,air*.05,smoothstep(0.,.45,d.z)):mix(air*.30,low*.16,smoothstep(0.,-.25,d.z));}`
const LIT = `vec3 film(vec3 x){return clamp(x*(1.+x*.18)/(1.+x*.32),0.,1.);}
vec3 lit(vec3 c,vec3 n,vec3 v,float open,float kind,float s){float d=dot(n,L),up=.5+.5*n.z;bool skin=kind>.5&&kind<1.5;
vec3 key=skin?vec3(smoothstep(-.28,1.,d),smoothstep(-.16,1.,d),smoothstep(-.12,1.,d)):vec3(max(d,0.)*.94+.06*smoothstep(-.3,.3,d));
vec3 e=c*(key*(1.-s*.82)*vec3(1.02,.99,.94)+open*(up*vec3(.40,.42,.46)+(1.-up)*(low*.55+.09)));
vec3 h=normalize(L+v);float g=max(dot(n,h),0.),rim=pow(1.-max(dot(n,v),0.),4.);
e+=c*open*max(dot(n,vec3(-.78,.55,.30)),0.)*.26;
e+=(skin?pow(g,22.)*.075+pow(g,90.)*.05:kind>1.5?pow(g,60.)*.22:pow(g,8.)*.018)*(1.-s)*open;
e+=rim*open*(kind<.5?.5*sqrt(c)*.22+.02:vec3(.07))*(.4+.6*up);return film(e);}`
// The hall: K.a 1 the floor, 0 what stands, .5 all round. Past the picture's edge, and past the sides (edge: from, to on the left; on the right), it goes over into `beyond`.
const ROOM = `${SHADE}${FAR}uniform vec3 C,C0,R0,D0,F0;uniform vec2 f0,size;uniform float lit,lane,off,has;uniform sampler2D tex,glass;uniform vec4 shade[24];uniform vec4 way,edge,stand,boards;uniform float rise;uniform vec3 from;in vec3 P,N;in vec4 K;out vec4 o;
float ln(float d,float w){float a=fwidth(d)+.002;return 1.-smoothstep(w-a,w+a,abs(d));}
vec3 hall(vec2 u,float b){return pow(texture(tex,u,b).rgb,vec3(2.2));}
// The stands as the picture has them behind the court, by metres along that wall and up it. stand: how far along the court the wall is, how high
// up it the picture goes, how far to both sides (below zero: seen from the other end) and how many pieces go round.
vec2 inHall(vec3 p){vec3 q=p-C0;return vec2(.5)+vec2(dot(q,R0),dot(q,D0))/max(dot(q,F0),.1)*f0;}
vec3 piece(float n,float s,float h,float half_,float turned){float more=(fract(n*.618+fract(n*n*.137)*.35)-.5)*2.*(abs(stand.z)-half_*1.2);if(turned>0.&&fract(n*.381+.2)>.5)s=-s;
return pow(textureLod(tex,inHall(vec3(4.5+(s*2.*half_+more)*sign(stand.z),stand.x,h)),1.4).rgb,vec3(2.2));}
vec3 row(float turn,float h,float count,float turned){float s=(turn/6.2832+.25)*count+.5,n=mod(floor(s),count),x=fract(s)-.5,w=3.1416*${HALL_R.toFixed(1)}/count,k=.5*(1.-smoothstep(0.,.13/w,.5-abs(x))); // one piece goes over into the next
vec3 c=piece(n,x,h,w,turned);if(k>0.)c=mix(c,piece(mod(n+sign(x)+count,count),x-sign(x),h,w,turned),k);return c;}
vec3 allRound(float turn,float h){float d=stand.y*.26,m=mod(h-stand.y,2.*d),k=smoothstep(rise,rise+.08,h);if(h>stand.y)h=stand.y-min(m,2.*d-m); // over the picture's top the empty seats again
vec3 c=vec3(0.);if(k<1.)c=row(turn,h,stand.w,0.)*(1.-k);if(k>0.)c+=row(turn,h,stand.w*${CROWD.toFixed(1)},1.)*k;return c;} // the boards' words stay whole, the people are mixed more, some of them the other way round
// Where the camera never looked, the stands behind the court go on all round it, on a cylinder that stays put as the head turns.
vec3 around(vec3 view){vec3 B=beyond(view);if(has>.5&&off>0.&&stand.w>0.&&view.z>-.72){
  vec2 q=C.xy-vec2(4.5,9.),ray=view.xy;
  float b=dot(q,ray),a=max(dot(ray,ray),.0001),dist=(sqrt(max(0.,b*b+a*(361.-dot(q,q))))-b)/a,h=C.z+dist*view.z;
  vec2 at=q+ray*dist;
  float weight=smoothstep(-.3,1.,h)*(1.-smoothstep(4.,8.,h));
  B=mix(B,vec3(dot(B,vec3(.3,.6,.1)))*vec3(.60,.62,.68),off*(1.-smoothstep(-.3,1.,h))); // the floor outside, dark as it is round the court
  if(weight>0.)B=mix(B,allRound(atan(at.y,at.x),h)*.68,weight*off*.86);
}return B;}
void main(){vec3 view=normalize(P-C);
if(K.a>.4&&K.a<.6){o=vec4(pow(around(view),vec3(1./2.2)),1.);return;}
vec3 q=P-C0;float z=dot(q,F0);vec2 u=vec2(.5)+vec2(dot(q,R0),dot(q,D0))/max(z,.01)*f0,c=clamp(u,.003,.997);float past=z<.3?1.:has>.5?length((u-c)*vec2(1.6,1.)):0.;
vec3 t;vec2 seen=P.x<4.5?boards.xy:boards.zw;
if(K.a>.1&&K.a<.4&&has>.5&&seen.y>seen.x){ // the boards at a side: past where the picture ends a plain one goes on, in their own colours
  float y=clamp(P.y,seen.x,seen.y),out_=abs(P.y-y);vec3 plain=vec3(0.);
  for(int i=0;i<4;i++)plain+=pow(textureLod(tex,inHall(vec3(P.x,mix(seen.x,seen.y,.2+.2*float(i)),.2+.5*P.z)),5.5).rgb,vec3(2.2))*.25;
  t=mix(pow(texture(tex,c,off).rgb,vec3(2.2)),plain*.7,off*smoothstep(-.9,.0,out_-min(P.y-seen.x,seen.y-P.y)*step(out_,0.)));past=0.;
}else t=has>.5?hall(c,min(K.a>.1?7.:2.5,past*90.)*off):vec3(.30,.20,.11)*K.a+.01;
float wall=K.a>.5?0.:1.3,out2=off*max(smoothstep(edge.z,edge.w+wall,P.x),smoothstep(edge.x,edge.y+wall,-P.x)),top=K.a>.1&&K.a<.4?smoothstep(.55,.95,P.z)*off:0.;
if(past>0.||out2>0.||top>0.){vec3 B=around(view);t=mix(mix(mix(t,B,smoothstep(0.,.2,past)),B,out2),B,top);} // only where it shows
if(K.a>.6){vec2 in2=smoothstep(vec2(.1,-1.4),vec2(.7,-.1),P.xy)*smoothstep(vec2(8.9,17.9),vec2(8.3,17.3),P.xy);
if(has>.5&&lit>0.&&in2.x*in2.y>0.&&past<=0.){vec3 m=pow(textureLod(tex,c,5.6).rgb,vec3(2.2));float a=dot(t,vec3(.3,.6,.1)),b=dot(m,vec3(.3,.6,.1));t=mix(t,m,lit*in2.x*in2.y*smoothstep(.97,.74,a/max(b,.001)));}
vec2 post=vec2(abs(P.x-4.5)-5.5,P.y-9.);float s=.48*exp(-35.*dot(post,post));for(int i=0;i<24;i++){if(shade[i].w<=0.)continue;float d=length(P.xy-shade[i].xy)/shade[i].z;s=max(s,shade[i].w*exp(-d*d*1.6));}t*=1.-s*.75*lit;t*=1.-.5*lit*hid(P,.03,.45);
if(P.y<6.4){float x=step(-.03,P.x)*step(P.x,9.03),y=step(-.03,P.y);float l=max(max(ln(P.x,.028),ln(P.x-9.,.028))*y,max(ln(P.y,.028),ln(P.y-6.,.028))*x);t=mix(t,vec3(.80)*(1.-s*.6*lit),l*.9);}
if(lit>0.){vec4 g=textureLod(glass,gl_FragCoord.xy/size,2.2)*.4+textureLod(glass,gl_FragCoord.xy/size,3.6)*.6;float r=.07+.42*pow(1.-max(-view.z,0.),3.);t=mix(t,pow(g.rgb/max(g.a,.01),vec3(2.2)),g.a*r*lit);}
if(lane>0.){vec2 a=way.xy-from.xy,b=way.zw-from.xy,p=P.xy-from.xy;float da=(a.x*p.y-a.y*p.x)/length(a),db=-(b.x*p.y-b.y*p.x)/length(b);t=mix(t,vec3(.05,.80,.62),smoothstep(-.02,.10,da)*smoothstep(-.02,.10,db)*step(P.y,8.6)*smoothstep(-.6,.2,P.y)*.55*lane);}}
o=vec4(pow(t,vec3(1./2.2)),1.);}`
const BODY = `${SHADE}${LIT.replace('vec3 film', 'uniform vec3 low;vec3 film')}uniform vec3 C;in vec3 P,N;in vec4 K;out vec4 o;
uniform vec4 contactBall;
in vec4 S; // where on the body at rest, metres (x to its side, y up, z ahead), and how far from the cloth's edge: what is on it stays on it as it moves. 0: not a body
float grain(vec3 p){vec3 q=abs(fract(p*165.)-.5);return q.x+q.y+q.z-.75;}
float chance(vec3 i){i=fract(i*vec3(.1031,.1030,.0973));i+=dot(i,i.yxz+33.33);return fract((i.x+i.y)*i.z);}
float cloud(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec2 e=vec2(0.,1.);
return mix(mix(mix(chance(i),chance(i+e.yxx),f.x),mix(chance(i+e.xyx),chance(i+e.yyx),f.x),f.y),mix(mix(chance(i+e.xxy),chance(i+e.yxy),f.x),mix(chance(i+e.xyy),chance(i+e.yyy),f.x),f.y),f.z);}
float seam(float d,float px){return 1.-smoothstep(.0007,.0007+max(px,.0012),abs(d));}
void main(){vec3 n=normalize(N),v=normalize(C-P);if(dot(n,v)<0.&&dot(n,v)>-.2)n=normalize(n-v*dot(n,v)*1.02);float kind=floor(K.a*.5+.001),open=clamp(K.a-kind*2.,0.,1.);vec3 c=pow(K.rgb,vec3(2.2));
float px=length(fwidth(S.xyz)),h=0.,strand=0.;bool own=dot(S.xyz,S.xyz)>1e-4;
#define SEEN(size) (1.-smoothstep(size*.18,size*.5,px))
if(!own){if(kind<.5)c*=1.+grain(P)*.12*smoothstep(3.5,1.2,length(C-P));}
else if(kind<.5){ // cloth: small creases, its weave from near by, and the seams down the sides and round the sleeves
  float crease=cloud(S.xyz*vec3(21.,11.,21.)+cloud(S.xyz*9.)*2.);h=.0042*crease*SEEN(.05);c*=.93+.14*crease;
  c*=1.+.22*(cloud(S.xyz*430.)-.5)*SEEN(.006);
  float side=S.y>-.17?max(seam(S.z-.012,px)*step(.09,abs(S.x)),S.y>.5?seam(abs(S.x)-.205,px):0.):0.;h-=.0009*side;c*=1.-.22*side;
}else if(kind<1.5){ // skin: not one even tone, redder at the fingers and the elbows
  float tone=cloud(S.xyz*24.),fine=cloud(S.xyz*85.);vec3 b=vec3(abs(S.x),S.yz);
  float red=max(smoothstep(.07,.19,length(b-vec3(.557,.378,.222)))*step(.5,b.x)*step(b.y,.40),.8*smoothstep(.075,.02,length(b-vec3(.425,.50,-.02))));
  c*=(.90+.14*tone+.06*fine)*mix(vec3(1.),vec3(1.06,.90,.86),clamp(red*.8+(tone-.5)*.5,0.,1.));
  h=.0009*cloud(S.xyz*48.)*SEEN(.02);c*=1.+.10*(cloud(S.xyz*380.)-.5)*SEEN(.006);
}else if(kind>2.5){ // hair: strands from the crown down, thinner towards its edge
  vec3 d=S.xyz-vec3(0.,1.13,.015);vec2 a=normalize(d.xz+1e-4);
  strand=.6*cloud(vec3(a*26.,S.y*16.))+.4*cloud(vec3(a*70.,S.y*26.));if(S.w<.011*strand*strand)discard;
  c*=.45+1.5*strand;h=.0022*strand*SEEN(.006);
}
vec3 ax=dFdx(P),ay=dFdy(P),gx=cross(ay,n),gy=cross(n,ax);float area=dot(ax,gx);
if(own)n=normalize(abs(area)*n-sign(area)*(dFdx(h)*gx+dFdy(h)*gy)+n*1e-12);
if(kind>2.5)kind=0.;
vec3 light=lit(c,n,v,open,kind,hid(P+n*.02,.018,.10));
if(strand>0.)light+=.10*strand*pow(max(dot(n,normalize(L+v)),0.),14.)*open;
if(contactBall.w>0.){
  vec3 toBall=contactBall.xyz-P;
  float occlusion=(1.-smoothstep(.09,.22,length(toBall)))*smoothstep(-.35,.5,dot(n,normalize(toBall)));
  light*=1.-.53*occlusion;
}
o=vec4(pow(light,vec3(1./2.2)),1.);}`
// The ball: on each of its six sides three panels, the middle one yellow, with a seam between them.
const BALL_LOOK = `// The ball, 18 panels: six blue bands shaped like an S, which meet three at a time at four places, like a pinwheel's arms; between them four
// rounded yellow triangles, each of three panels. All angles in degrees on the ball.
uniform float spin,compression;uniform vec3 axle;${SHADE}${LIT.replace('vec3 film', 'uniform vec3 low;vec3 film')}uniform vec3 C;in vec3 P,N;in vec4 K;out vec4 o;
// A band's own measure, its middle at 0: along it (it ends at 54.7 either way), and across.
vec2 along(vec3 q,float s){return degrees(vec2(atan((q.x+s*q.y)*.70711,s*q.z),asin(clamp((s*q.y-q.x)*.70711,-1.,1.))));}
float edge(float a){float t=clamp(a/60.,-1.,1.);return 15.19+t*(20.85+t*(-14.92+t*(-57.23+t*(9.86+t*30.70))));}
float within(vec3 q){vec2 f=along(q,q.z<0.?-1.:1.);return min(min(edge(f.x)-f.y,f.y+edge(-f.x)),59.-abs(f.x));}
// A yellow seam: from the triangle's middle to the band opposite, bent. y: the triangle's side of this band.
float bent(vec3 q,vec3 y,float off){vec2 f=along(q,y.z)*-y.x;float t=(54.74-f.y)/40.;return t>0.?abs(f.x-t*(25.47+t*(-18.62-t*2.65)))*cos(radians(f.y)):off;}
struct Spot{float in_;float rim;float seam;vec2 at;}; // in_: over 0 on a band; rim: to where the colour changes; seam: to the nearest seam of one colour; at: for the dimples
Spot spot(vec3 p){Spot r;vec3 a=abs(p),s=vec3(p.x<0.?-1.:1.,p.y<0.?-1.:1.,p.z<0.?-1.:1.);float bx=within(p.yzx),by=within(p.zxy),bz=within(p);r.in_=max(bx,max(by,bz));r.rim=abs(r.in_);
if(r.in_>0.){vec3 q=bz>=bx&&bz>=by?p:bx>=by?p.yzx:p.zxy;r.seam=60.;
vec3 near=a.z>=a.x&&a.z>=a.y?p:a.x>=a.y?p.yzx:p.zxy;vec2 f=along(near,near.z<0.?-1.:1.);bool other=f.x<0.;if(other)f=-f;f.x-=54.74;float d=length(f);
if(d<22.){float g=mod(degrees(atan(f.y,f.x))-19.,360.);r.seam=d*abs(sin(radians(mod(g+60.,120.)-60.)));r.seam+=60.*smoothstep(3.5,8.,r.seam);r.seam+=14.*smoothstep(14.,22.,d);r.rim=max(r.rim,12.6-d);if(d<14.)q=g>120.&&g<240.?near:(g<120.)!=other?near.zxy:near.yzx;}
r.at=along(q,q.z<0.?-1.:1.);r.at.x*=cos(radians(r.at.y));}
else{if(s.x*s.y*s.z>0.){if(a.x<=a.y&&a.x<=a.z)s.x=-s.x;else if(a.y<=a.z)s.y=-s.y;else s.z=-s.z;}
vec3 c=s*.57735,t=normalize(cross(c,vec3(0.,0.,1.))),u=cross(c,t);float off=degrees(acos(clamp(dot(p,c),-1.,1.)));vec2 g=vec2(dot(p,t),dot(p,u));r.at=g/max(length(g),1e-5)*off;
r.seam=min(bent(p,s,off),min(bent(p.yzx,s.yzx,off),bent(p.zxy,s.zxy,off)));}return r;}
const float PIT=2.5;
float high(vec3 p,float fine){Spot s=spot(p);float h=-.0105*exp(-s.seam*s.seam/5.)-.010*exp(-s.seam/6.)-.0045*exp(-s.rim*s.rim/1.6)-.008*exp(-s.rim/6.);
if(fine>0.){vec2 c=s.at/PIT;c.y*=1.1547;c.x+=.5*mod(floor(c.y),2.);vec2 k=fract(c)-.5;k.y/=1.1547;h-=.0016*fine*(1.-smoothstep(.10,.27,length(k)))*smoothstep(.5,1.3,min(s.seam,s.rim));}return h;}
float navy(vec3 p){return step(0.,max(within(p),max(within(p.yzx),within(p.zxy))));}
void main(){vec3 n0=normalize(N),v=normalize(C-P);float sc=cos(spin),ss=sin(spin);vec3 sv=-axle,n=n0*sc+cross(sv,n0)*ss+sv*dot(sv,n0)*(1.-sc);
mat3 M=mat3(vec3(-0.4294,-0.1406,-0.8921),vec3(-0.8734,-0.1866,0.4498),vec3(0.2297,-0.9723,0.0427));vec3 q=normalize(n*M);
float px=length(fwidth(q)),fine=smoothstep(.022,.008,px),e=max(.0035,px*.7),w=px*.5+.0005;
vec3 t=normalize(abs(q.z)<.9?cross(q,vec3(0.,0.,1.)):cross(q,vec3(1.,0.,0.))),u=cross(q,t);float h=high(q,fine);
vec3 m=normalize(M*(q-t*(high(normalize(q+t*e),fine)-h)/e-u*(high(normalize(q+u*e),fine)-h)/e));m=m*sc-cross(sv,m)*ss+sv*dot(sv,m)*(1.-sc);if(dot(m,v)<.02)m=normalize(m+v*(.02-dot(m,v)));
float k=(navy(normalize(q+(t+u)*w))+navy(normalize(q+(t-u)*w))+navy(normalize(q-(t+u)*w))+navy(normalize(q-(t-u)*w)))*.25; // softened over a dot
// Transform the lighting normal by the inverse scale without sliding the panels.
vec3 axis=normalize(vec3(.12,.62,.78));
m=normalize(m+axis*dot(axis,m)*compression);
Spot s=spot(q);float hide=hid(P+n0*.02,.018,.10),sun=smoothstep(-.1,.8,dot(m,L))*(1.-.8*hide);
vec3 c=mix(mix(vec3(1.30,.72,.006),vec3(1.,.63,.003),sun),vec3(.020,.004,.185),k); // yellow goes warmer where it is dark
c*=mix(mix(.80,.55,k),1.,smoothstep(0.,.9+px*57.,s.seam))*mix(.82,1.,smoothstep(0.,.7+px*57.,s.rim));
vec3 g=lit(c,m,v,1.,.2,hide);float b=max(dot(m,normalize(L+v)),0.);vec3 f=reflect(-v,m);float glance=.35+.65*pow(1.-max(dot(m,v),0.),3.);g+=(1.-hide)*(pow(b,18.)*.04+pow(b,90.)*.20)+glance*(smoothstep(.1,.95,f.z)*.050+smoothstep(.2,-.6,f.z)*low*.05);
o=vec4(pow(min(g,1.),vec3(1./2.2)),1.);}
`
const NET = `uniform float base,least;in vec3 P,N;in vec4 K;out vec4 o;void main(){vec2 q=vec2(P.x,P.z-base)*10.,h=(fract(q)-.5)*.1,g=.05-abs(h),w=fwidth(P.xz)*.75+.0001,a=(1.-smoothstep(vec2(.0022),vec2(.0022)+w,g))*min(vec2(1.),vec2(.0055)/w+.25);
float top=a.y*smoothstep(.0,.0022,h.y<0.?.05+h.y:0.);float k=max(a.x,a.y)*.92;if(k<=least)discard;o=vec4(vec3(.055,.055,.062)+top*.13,k);}`
const FLAT = `in vec3 P,N;in vec4 K;out vec4 o;void main(){o=K;}`
const TEXT = `${SHADE}${LIT.replace('vec3 film', 'uniform vec3 low;vec3 film')}uniform sampler2D tex;uniform vec3 C;in vec3 P,N;in vec4 K;out vec4 o;void main(){vec3 n=normalize(N);o=vec4(pow(lit(vec3(1.),n,normalize(C-P),.95,0.,hid(P+n*.02,.018,.10)),vec3(1./2.2)),texture(tex,K.xy).a);}`

// The last step. moves: spread along the way each
// dot goes between two cameras, A and B, as a turning camera blurs. lens: 0 a camera's flat picture, whose sides are stretched (twice as wide at 47° out as in the middle); 1 as on a
// cylinder (Panini's): the sides keep their size, and what is upright stays so. sharp: how far off things are sharp; soft: how much
// of the picture's width what is endlessly far spreads over.
const WHOLE = `layout(location=0)in vec3 p;out vec2 U;void main(){U=vec2((gl_VertexID&1)*4-1,(gl_VertexID&2)*2-1);gl_Position=vec4(U,0.,1.);}`
const LENS = `uniform highp sampler2D src,deep;uniform vec2 part,tan1;uniform float lens,sharp,soft,close;uniform int looks,moves;uniform float seed;uniform vec3 C,R,D,F,CA,RA,DA,FA,CB,RB,DB,FB;uniform vec2 f,fA,fB;in vec2 U;out vec4 o;
float far(vec2 u){float d=texture(deep,u*part).r*2.-1.;return 9.6/(120.04-d*119.96);}
// How shut in a place is by what is close to it: of two looks on opposite sides, how much nearer they are together than the place itself. On
// anything flat that is nothing (1/z runs evenly over a flat thing); what is well in front, as the net is, does not count.
float shut(vec2 u,float z,float turn){if(z>24.)return 0.;const float R=.17;vec2 dot1=1./(vec2(textureSize(deep,0))*part),r=min(vec2(.09),R/z*vec2(.5)/tan1);u=(floor(u/dot1)+.5)*dot1;z=far(u);float w=1./z,sum=0.;
for(int i=0;i<12;i++){float a=float(i)*2.4+turn,q=.12+.88*sqrt((float(i)+.5)/12.);vec2 v=floor(q*r*vec2(cos(a),sin(a))/dot1+.5)*dot1;vec2 d=(vec2(1./far(u+v),1./far(u-v))-w)*z*z;
vec2 by=1.-smoothstep(R*.9,R*1.6,d);sum+=clamp((d.x+d.y)/(q*R)-.06,0.,1.)*by.x*by.y;}return min(1.,sum/12.*1.5);}
vec3 dim(float k){return vec3(1.)-k*vec3(.58,.66,.68);}
float spread(float z){return soft*clamp(abs(1.-sharp/z),0.,1.);}
void main(){float c1=1./sqrt(1.+tan1.x*tan1.x),wide=(lens+1.)/(lens+c1)*tan1.x*c1;vec2 q=U*vec2(wide,wide*tan1.y/tan1.x);
float k=q.x*q.x/((lens+1.)*(lens+1.)),c=(sqrt(max(0.,k*k*lens*lens-(k+1.)*(k*lens*lens-1.)))-k*lens)/(k+1.),S=(lens+1.)/(lens+c);
vec2 u=vec2(q.x/(S*c),q.y/(S*c))/tan1*.5+.5;vec2 lo=.5/vec2(textureSize(src,0))/part;u=clamp(u,lo,1.-lo);
float turn=6.283*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
if(moves>0){float z=far(u);vec2 e=(u-.5)/f*z;vec3 P=C+R*e.x-D*e.y+F*z,a=P-CA,b=P-CB;float za=dot(a,FA),zb=dot(b,FB);vec2 go=vec2(0.);
if(za>.15&&zb>.15)go=vec2(dot(b,RB),-dot(b,DB))/zb*fB-vec2(dot(a,RA),-dot(a,DA))/za*fA;go*=min(1.,.12/max(length(go),1e-5));
vec3 all=vec3(0.);float other=6.283*fract(turn/6.283+seed*.618);for(int i=0;i<moves;i++)all+=texture(src,clamp(u+go*((float(i)+turn/6.283)/float(moves)-.5),lo,1.-lo)*part).rgb;o=vec4(all/float(moves)*dim(shut(u,z,other)*(1.-smoothstep(.004,.03,length(go)))*close),1.);return;}
vec3 mine=texture(src,u*part).rgb;if(close>0.)mine*=dim(shut(u,far(u),turn)*close);if(soft<=0.){o=vec4(mine,1.);return;}
float z0=far(u),s0=spread(z0),n=1.,edge=1./float(textureSize(src,0).x)/part.x*1.5;vec3 sum=mine;
for(int i=0;i<looks;i++){float r=sqrt((float(i)+.5)/float(looks))*soft,a=float(i)*2.4+turn;vec2 v=clamp(u+r*vec2(cos(a),sin(a)*tan1.x/tan1.y),lo,1.-lo);float z=far(v),w=spread(z);if(z>z0+.05)w=min(w,s0);w=smoothstep(r-edge,r+edge,w);sum+=texture(src,v*part).rgb*w;n+=w;}
o=vec4(sum/n,1.);}`

const SOFT = 0.0042
const EYE_F = 0.52 // the eyes' focal length in picture widths: about 88° across
const NUMBERS = 6

const SHADOWS = 4096 // the shadows' picture, corners to a side
const BLUR = 5 // at most: moments in one frame while the camera moves; between them each dot is spread along its own way

interface Buffer { vao: WebGLVertexArrayObject; buf: WebGLBuffer; at?: WebGLBuffer; own?: WebGLBuffer; n: number }
const MOST = 5e7 // of the bodies kept, corners drawn in all: some 120 of the finest (five megabytes each), many more of a preview's
interface Look { figures?: boolean; me?: boolean; arm?: boolean; swing?: number; ball?: V3 | null; gap?: number; off?: number; lens?: number; sharp?: number; soft?: number; move?: [Cam, Cam]; dig?: Dig; sec?: number; self?: boolean; after?: number }

export class EyeDrawer {
  readonly canvas: HTMLCanvasElement
  private readonly gl: WebGL2RenderingContext
  private readonly progs: Record<'room' | 'body' | 'ball' | 'net' | 'flat' | 'text' | 'shadow' | 'lens', WebGLProgram>
  private readonly at = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>()
  private kept = new Map<string, Buffer>()
  private bodies = new Map<string, Buffer>() // by what they are: a figure that has not changed is not built again
  private readonly dark: { tex: WebGLTexture; buf: WebGLFramebuffer }
  private readonly glass: { tex: WebGLTexture; buf: WebGLFramebuffer; w: number; h: number } // the floor's shine: what stands on it, upside down
  private readonly raw: WebGLFramebuffer // drawn into, four looks to a dot
  private readonly flatPic: { color: WebGLTexture; deep: WebGLTexture; buf: WebGLFramebuffer } // and evened out, for the lens
  private readonly none: WebGLVertexArrayObject
  private shadowed = false
  private unused = new Set<string>()
  private quick = false
  private moment = 0 // counts the moments laid over each other: the grain of the shadows differs and evens out
  private seed = 0
  private taps = 20 // looks at the shadows' picture for one point
  private readonly shadowSize: number
  private air: V3 = [0.05, 0.055, 0.065]
  private low: V3 = [0.3, 0.2, 0.11]
  private hallTex: WebGLTexture | null = null
  private textTex: WebGLTexture | null = null
  private scene: EyeScene | null = null
  private numbers: string[] = []
  private walls: Walls = { end: 7, left: null, right: null, top: 1 }
  private eye!: V3
  private look!: V3
  private near!: V3 // looked at while waiting: nearer the hands
  private zoom = 1.42

  // w × h: the frames' size. fine: drawn at twice that, with rounder shapes (the video; not the picture beside the marks).
  constructor(readonly w: number, readonly h: number, private readonly fine: boolean) {
    this.canvas = Object.assign(document.createElement('canvas'), { width: fine ? w * 2 : w, height: fine ? h * 2 : h })
    const gl = this.canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, alpha: false })
    if (!gl) throw new Error(t('このパソコンでは3Dを描けません'))
    this.gl = gl
    const prog = (frag: string, vert = VERT) => {
      const p = gl.createProgram()!
      for (const [kind, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
        const s = gl.createShader(kind)!
        gl.shaderSource(s, `#version 300 es\nprecision highp float;\n${src}`); gl.compileShader(s); gl.attachShader(p, s)
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('eye: shader', gl.getShaderInfoLog(s))
      }
      gl.linkProgram(p)
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${t('このパソコンでは3Dを描けません')} (${gl.getProgramInfoLog(p) ?? ''})`)
      return p
    }
    this.progs = { room: prog(ROOM), body: prog(BODY), ball: prog(BALL_LOOK), net: prog(NET), flat: prog(FLAT), text: prog(TEXT), shadow: prog('void main(){}', SHADOW), lens: prog(LENS, WHOLE) }
    const target = (tex: WebGLTexture, depthOnly: boolean, tw: number, th: number) => {
      const buf = gl.createFramebuffer()!
      gl.bindFramebuffer(gl.FRAMEBUFFER, buf)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, depthOnly ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
      if (!depthOnly) {
        const d = gl.createRenderbuffer()
        gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, tw, th); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      return buf
    }
    const plain = (min: number, mag: number) => { for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, mag], [gl.TEXTURE_MIN_FILTER, min]]) gl.texParameteri(gl.TEXTURE_2D, k, v) }
    const S = Math.min(fine ? SHADOWS : SHADOWS / 2, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number), dark = gl.createTexture()!
    this.shadowSize = S
    gl.bindTexture(gl.TEXTURE_2D, dark); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, S, S); plain(gl.NEAREST, gl.NEAREST)
    this.dark = { tex: dark, buf: target(dark, true, S, S) }
    const gw = w >> 1, gh = h >> 1, glass = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, glass); gl.texStorage2D(gl.TEXTURE_2D, 6, gl.RGBA8, gw, gh); plain(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR)
    this.glass = { tex: glass, buf: target(glass, false, gw, gh), w: gw, h: gh }
    const W = this.canvas.width, H = this.canvas.height, looks = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number)
    this.raw = gl.createFramebuffer()!; this.none = gl.createVertexArray()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.raw)
    for (const [kind, at] of [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
      const r = gl.createRenderbuffer()
      gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, looks, kind, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r)
    }
    const color = gl.createTexture()!, deep = gl.createTexture()!, buf = gl.createFramebuffer()!
    gl.bindTexture(gl.TEXTURE_2D, color); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H); plain(gl.LINEAR, gl.LINEAR)
    gl.bindTexture(gl.TEXTURE_2D, deep); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, W, H); plain(gl.NEAREST, gl.NEAREST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, buf)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, deep, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    this.flatPic = { color, deep, buf }
  }

  dispose(): void {
    this.forget()
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  private forget() { for (const b of this.kept.values()) this.free(b); this.kept.clear(); this.shadowed = false }
  private free(b: Buffer) { this.gl.deleteBuffer(b.buf); if (b.at) this.gl.deleteBuffer(b.at); if (b.own) this.gl.deleteBuffer(b.own); this.gl.deleteVertexArray(b.vao) }

  private texture(src: TexImageSource | Hall): WebGLTexture {
    const gl = this.gl, x = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, x)
    if ('px' in src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, src.w, src.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(src.px.buffer, src.px.byteOffset, src.px.byteLength))
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src)
    gl.generateMipmap(gl.TEXTURE_2D)
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    return x
  }

  setHall(hall: Hall | null): void {
    if (this.hallTex) this.gl.deleteTexture(this.hallTex)
    this.hallTex = hall && this.texture(hall)
    this.walls = hall?.walls ?? { end: 7, left: null, right: null, top: 1 }
    if (hall) { // the tones round the court and of its floor, for the light that comes back from them
      const mean = (y0: number, y1: number): V3 => {
        const sum: V3 = [0, 0, 0]
        let n = 0
        for (let y = Math.floor(hall.h * y0); y < hall.h * y1; y += 9) for (let x = 0; x < hall.w; x += 9) { for (let c = 0; c < 3; c++) sum[c] += (hall.px[(y * hall.w + x) * 4 + c] / 255) ** 2.2; n++ }
        return V.mul(sum, 1 / Math.max(1, n))
      }
      const sky = mean(0, 0.3), grey = (sky[0] + sky[1] + sky[2]) / 3
      this.air = V.add(V.mix(sky, [grey, grey, grey * 1.12], 0.65), [0.006, 0.007, 0.01]); this.low = mean(0.5, 0.9)
    }
    this.forget()
  }

  // numbers: the blockers' shirts, from the hitter's left; '' for none.
  // quick: whoever has changed is built roughly, while a mark is being dragged.
  setScene(s: EyeScene, numbers: string[], quick = false): void {
    this.scene = s
    this.quick = quick
    this.forget()
    this.unused = new Set(this.bodies.keys())
    const all = s.blockers.flatMap(b => b.hands), mean = (i: number) => all.reduce((v, h) => v + h[i], 0) / all.length
    const x = s.gap ? (s.gap.x0 + s.gap.x1) / 2 : mean(0), z = mean(2)
    this.eye = V.add(s.eye, [-0.11 * s.hand, 0.24, 0.02])
    this.look = [x, 8.72, z + 0.15]
    this.near = [x, BLOCK_Y, z - 0.15]
    // As near as every hand still shows.
    const c = lookAt(this.eye, this.near, EYE_F), wide = Math.max(...all.map(h => { const q = V.sub(h, c.C); return Math.abs(V.dot(q, c.R) / Math.max(0.1, V.dot(q, c.F))) }))
    this.zoom = Math.max(0.7, Math.min(1.38, 0.4 / (wide + 0.08) / EYE_F))
    if (this.textTex) this.gl.deleteTexture(this.textTex)
    const pic = Object.assign(document.createElement('canvas'), { width: 256 * NUMBERS, height: 256 }), g = pic.getContext('2d')!
    Object.assign(g, { font: '700 210px Bahnschrift, "DIN Condensed", Arial', textAlign: 'center', fillStyle: '#fff' })
    numbers.slice(0, NUMBERS).forEach((n, i) => g.fillText(n, 128 + i * 256, 205, 230))
    this.textTex = this.texture(pic)
    this.numbers = numbers
  }

  private upload(m: Mesh | Solid): Buffer {
    const gl = this.gl, buf = gl.createBuffer()!, vao = gl.createVertexArray()!
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, 'v' in m ? m.v : new Float32Array(m), gl.STATIC_DRAW)
    for (const [i, n, off] of [[0, 3, 0], [1, 3, 12], [2, 4, 24]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, off) }
    if (!('v' in m)) return { vao, buf, n: m.length / 10 }
    const own = m.own && gl.createBuffer()!
    if (own) { gl.bindBuffer(gl.ARRAY_BUFFER, own); gl.bufferData(gl.ARRAY_BUFFER, m.own!, gl.STATIC_DRAW); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.SHORT, true, 8, 0) }
    const at = gl.createBuffer()!
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, at); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW)
    return { vao, buf, at, own, n: m.i.length }
  }
  private keep(key: string, make: (m: Mesh) => Solid | void): Buffer {
    let b = this.kept.get(key)
    if (!b) { const m: Mesh = []; b = this.upload(make(m) ?? m); this.kept.set(key, b) }
    return b
  }
  // close: seen from near by, so built finer.
  private body(f: Figure, close: boolean, only?: 0 | 1): Buffer {
    const key = `${close}/${only ?? ''}/${JSON.stringify(f)}`
    const rough = `rough/${key}`, had = this.bodies.get(key) ?? (this.quick ? this.bodies.get(rough) : undefined), as = this.quick && !this.bodies.has(key) ? rough : key
    const b = had ?? this.upload(solid(f, this.quick ? 0.04 : (this.fine ? 1 : close && this.posing ? 3.4 : 2) * (close ? 0.01 : 0.014), only))
    this.bodies.set(as, b)
    // A dig has a body for every pose: the ones built first go, all but those standing (they are in every frame).
    if (!had) {
      let all = 0; for (const x of this.bodies.values()) all += x.n
      if (all > MOST) for (const [k, old] of this.bodies) { if (k !== as && k.includes('true/')) { all -= old.n; this.free(old); this.bodies.delete(k) } if (all <= MOST * 0.85) break }
    }
    this.unused.delete(as)
    return b
  }
  // As far down and as far over as they are at the moment.
  private posing = false // a pose of many: in a preview built roughly, or it would take too long
  private stoop(p: WebGLProgram, c: Cast, f: Figure | null) { const [x, y, z] = (f && c.lean.get(f)) ?? [0, 0, 0]; this.gl.uniform4f(this.loc(p, 'lean'), x, y, z, (f && c.down.get(f)) ?? 0) }
  private draw(b: Buffer) { this.gl.bindVertexArray(b.vao); if (b.at) this.gl.drawElements(this.gl.TRIANGLES, b.n, this.gl.UNSIGNED_INT, 0); else this.gl.drawArrays(this.gl.TRIANGLES, 0, b.n) }
  private once(make: (m: Mesh) => void) { const m: Mesh = []; make(m); const b = this.upload(m); this.draw(b); this.free(b) }

  private loc(p: WebGLProgram, name: string): WebGLUniformLocation | null {
    let m = this.at.get(p)
    if (!m) this.at.set(p, m = new Map())
    if (!m.has(name)) m.set(name, this.gl.getUniformLocation(p, name))
    return m.get(name)!
  }
  private use(p: WebGLProgram, c: Cam) {
    const gl = this.gl
    gl.useProgram(p)
    if (p === this.progs.body) gl.uniform4f(this.loc(p, 'contactBall'), 0, 0, 0, 0)
    for (const [k, v] of [['C', c.C], ['R', c.R], ['D', c.D], ['F', c.F]] as const) gl.uniform3fv(this.loc(p, k), v)
    gl.uniform2f(this.loc(p, 'f'), c.f, c.f * this.w / this.h)
    gl.uniform1f(this.loc(p, 'flip'), 1); gl.uniform4f(this.loc(p, 'lean'), 0, 0, 0, 0); gl.uniform1f(this.loc(p, 'under'), 1); gl.uniform1i(this.loc(p, 'taps'), this.taps); gl.uniform1f(this.loc(p, 'moment'), this.moment)
    gl.uniform3fv(this.loc(p, 'air'), this.air); gl.uniform3fv(this.loc(p, 'low'), this.low)
    for (const [i, [name, tex]] of ([['tex', null], ['dark', this.dark.tex], ['glass', this.glass.tex]] as const).entries()) {
      gl.uniform1i(this.loc(p, name), i)
      if (tex) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex) }
    }
    gl.activeTexture(gl.TEXTURE0)
  }

  // rough: at the frame's own size, for one of several laid over each other.
  private render(cam: Cam, o: Look, rough = false): void {
    const t0 = o.sec ?? 0
    const all = this.scene!, gl = this.gl, { room, body, ball, net, flat, text, shadow, lens } = this.progs, N = this.fine ? 22 : 12
    const cast = o.dig?.cast(t0)
    this.posing = !!cast && cast.key !== 0
    const s = cast ? { ...all, far: all.far.filter((_, i) => o.self || i !== o.dig!.mine) } : all
    const W = rough ? this.w : this.canvas.width, H = rough ? this.h : this.canvas.height
    this.taps = rough ? 10 : 20; this.moment = rough ? (this.moment + 1) % 16 : 0
    const swing = o.swing ?? 0, me = cast?.me ?? hitter(s, s.shirt, s.shorts, swing), gap = s.gap, side = (d: number | null) => (d === null ? [4.2, 6.5] : [d + 0.05, d + 0.5]), blocks = cast?.blocks ?? s.blockers.map(b => b.figure)
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    const { axial, radial, compression } = ballScale(o.dig?.squash(t0) ?? 0)
    const ballAs = (m: Mesh) => { // flattened a little where it is hit
      ballMesh(m, o.ball!, this.fine ? 24 : 12)
      if (!compression) return
      const d = V.norm([0.12, 0.62, 0.78])
      for (let i = 0; i < m.length; i += 10) { const v: V3 = [m[i] - o.ball![0], m[i + 1] - o.ball![1], m[i + 2] - o.ball![2]], along = V.dot(v, d), side = V.sub(v, V.mul(d, along)), w = V.add(V.mul(d, along * axial), V.mul(side, radial)); for (let j = 0; j < 3; j++) m[i + j] = o.ball![j] + w[j] }
    }
    if (cast) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.dark.buf); gl.viewport(0, 0, this.shadowSize, this.shadowSize); gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.useProgram(shadow)
      for (const f of [...blocks, me]) { this.stoop(shadow, cast, f); this.draw(this.body(f, true)) }
      for (const f of [...all.far, ...all.mates]) { this.stoop(shadow, cast, f); this.draw(this.body(f, false)) }
      this.stoop(shadow, cast, null)
      this.draw(this.keep('tapes', m => tapes(m, s.net, N)))
      if (o.ball) this.once(ballAs)
    }
    if (!this.shadowed && !cast) { // nobody moves but the hitter's arm: once for the scene
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.dark.buf); gl.viewport(0, 0, this.shadowSize, this.shadowSize); gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.useProgram(shadow)
      for (const f of [...blocks, hitter(s, s.shirt, s.shorts)]) this.draw(this.body(f, true))
      for (const f of [...s.far, ...s.mates]) this.draw(this.body(f, false))
      this.draw(this.keep('tapes', m => tapes(m, s.net, N)))
      this.shadowed = true
      for (const k of this.unused) if (this.bodies.has(k)) { this.free(this.bodies.get(k)!); this.bodies.delete(k) }
      this.unused.clear()
    }
    const people = (list: Figure[], close: boolean, flip = 1) => { this.use(body, cam); gl.uniform1f(this.loc(body, 'flip'), flip); for (const f of list) { if (cast) this.stoop(body, cast, f); this.draw(this.body(f, close)) } }
    const from = o.dig?.touch ? o.dig.ball(o.dig.touch) : s.ball, axle = topspin(from, o.dig ? o.dig.ball(o.dig.sec) : s.flight(0.05) ?? s.ball)
    const drawBall = (flip = 1) => { this.use(ball, cam); gl.uniform1f(this.loc(ball, 'flip'), flip); gl.uniform1f(this.loc(ball, 'spin'), ballSpin(t0, o.dig)); gl.uniform3fv(this.loc(ball, 'axle'), axle); gl.uniform1f(this.loc(ball, 'compression'), compression); this.once(ballAs) }
    if (o.figures) { // the floor's shine
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.glass.buf); gl.viewport(0, 0, this.glass.w, this.glass.h)
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      people([...blocks, ...(o.me || o.dig ? [me] : [])], true, -1); people([...s.far, ...s.mates], false, -1)
      if (o.ball) drawBall(-1)
      gl.bindTexture(gl.TEXTURE_2D, this.glass.tex); gl.generateMipmap(gl.TEXTURE_2D)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.raw); gl.viewport(0, 0, W, H)
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

    this.use(room, cam)
    for (const [k, v] of [['C0', s.cam.C], ['R0', s.cam.R], ['D0', s.cam.D], ['F0', s.cam.F]] as const) gl.uniform3fv(this.loc(room, k), v)
    gl.uniform2f(this.loc(room, 'f0'), s.cam.f, s.cam.f * s.aspect); gl.uniform2f(this.loc(room, 'size'), W, H)
    const [l0, l1] = side(s.near ? this.walls.left : this.walls.right), [r0, r1] = side(s.near ? this.walls.right : this.walls.left)
    gl.uniform4f(this.loc(room, 'edge'), l0, l1, 9 + r0, 9 + r1)
    for (const [k, v] of [['lit', o.figures ? 1 : 0], ['lane', gap ? o.gap ?? 0 : 0], ['off', o.off ?? 0], ['has', this.hallTex ? 1 : 0]] as const) gl.uniform1f(this.loc(room, k), v)
    gl.uniform3fv(this.loc(room, 'from'), s.ball)
    const stand = standsOf(s.cam, s.aspect, s.near, this.walls.end)
    gl.uniform4f(this.loc(room, 'stand'), stand.y, stand.high, s.near ? stand.wide : -stand.wide, stand.pieces)
    gl.uniform1f(this.loc(room, 'rise'), this.walls.top)
    const boards = (wall: number | null, left: boolean) => (wall === null ? null : boardsSeen(s.cam, s.aspect, left ? -wall : 9 + wall)) ?? [0, 0]
    gl.uniform4f(this.loc(room, 'boards'), ...(boards(s.near ? this.walls.left : this.walls.right, true) as [number, number]), ...(boards(s.near ? this.walls.right : this.walls.left, false) as [number, number]))
    if (gap) gl.uniform4f(this.loc(room, 'way'), gap.x0 - 0.01, BLOCK_Y, gap.x1 + 0.01, BLOCK_Y)
    const shade = [...s.far, ...s.mates].flatMap(p => p.feet.flatMap(q => [q[0], q[1], 0.2, q[2] > 0.1 ? 0 : 0.62]))
    for (const p of [...blocks, me]) shade.push(p.hip[0], p.hip[1], 0.55, 0.2 + 0.25 * ease((cast?.down.get(p) ?? 0) / 0.5))
    gl.uniform4fv(this.loc(room, 'shade'), [...shade, ...new Array<number>(96).fill(0)].slice(0, 96))
    gl.bindTexture(gl.TEXTURE_2D, this.hallTex)
    this.draw(this.keep('room', m => {
      const at = (x: number, y: number, z: number): V3 => (s.near ? [x, y, z] : turned([x, y, z])), up: V3 = [0, 0, 1], floor: Colour = [0, 0, 0, 1], wall: Colour = [0, 0, 0, 0], y = -this.walls.end
      quad(m, at(-60, y, 0), at(70, y, 0), at(70, 45, 0), at(-60, 45, 0), up, floor)
      quad(m, at(-60, y, 0), at(70, y, 0), at(70, y, 60), at(-60, y, 60), up, wall)
      for (const x of [this.walls.left === null ? null : -this.walls.left, this.walls.right === null ? null : 9 + this.walls.right]) {
        if (x !== null) quad(m, at(x, y, 0), at(x, 20, 0), at(x, 20, 0.95), at(x, y, 0.95), up, [0, 0, 0, 0.25])
      }
    }))

    gl.depthMask(false); gl.depthRange(1, 1); gl.depthFunc(gl.LEQUAL) // the surroundings behind all that, so that they are worked out only where they show
    this.draw(this.keep('beyond', m => {
      const k: Colour = [0, 0, 0, 0.5], c = (i: number): V3 => [i & 1 ? 54 : -45, i & 2 ? 54 : -36, i & 4 ? 45 : -20]
      for (const [a, b, d, e] of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) quad(m, c(a), c(b), c(d), c(e), [0, 0, 1], k)
    }))
    gl.depthMask(true); gl.depthRange(0, 1); gl.depthFunc(gl.LESS)

    if (o.figures) {
      if (o.dig) { people([...blocks, me], true); people([...s.far, ...s.mates], false); if (o.ball) drawBall() } else { people(blocks, true); people(s.far, false) }
      this.use(text, cam)
      gl.bindTexture(gl.TEXTURE_2D, this.textTex)
      s.blockers.forEach((_, i) => { if (i >= NUMBERS || !this.numbers[i]) return
        const f = blocks[i]
        if (cast) this.stoop(text, cast, f)
        const which = cast?.key ?? ''
        this.draw(this.keep(`number${i}/${which}`, () => chestNumber(f, i, NUMBERS)))
        if (cast) this.draw(this.keep(`back${i}/${which}`, () => chestNumber(f, i, NUMBERS, true))) })
    }
    if (gap && o.gap) { // the way through, over the net between the hands
      this.use(flat, cam)
      gl.depthMask(false)
      this.once(m => {
        const y = BLOCK_Y + 0.01, a = (k: number): Colour => [0.1, 0.95, 0.74, k * o.gap!], z0 = s.net + 0.01, z1 = z0 + 0.56, z2 = z0 + 0.91
        const sheet = (x0: number, x1: number, lo: number, hi: number, ka: number, kb: number) => {
          const c: [V3, Colour][] = [[[x0, y, lo], a(ka)], [[x1, y, lo], a(ka)], [[x1, y, hi], a(kb)], [[x0, y, hi], a(kb)]]
          for (const i of [0, 1, 2, 0, 2, 3]) m.push(...c[i][0], 0, 1, 0, ...c[i][1])
        }
        sheet(gap.x0, gap.x1, z0, z1, 0.19, 0.14); sheet(gap.x0, gap.x1, z1, z2, 0.14, 0)
        for (const x of [gap.x0, gap.x1]) { sheet(x - 0.008, x + 0.008, z0, z1, 0.95, 0.95); sheet(x - 0.008, x + 0.008, z1, z2, 0.95, 0) }
      })
      gl.depthMask(true)
    }
    if (o.ball && o.ball[1] < 9 && !o.dig) drawBall()
    this.use(net, cam)
    gl.uniform1f(this.loc(net, 'base'), s.net - 1)
    const mesh = this.keep('net', m => quad(m, [-0.35, 9, s.net - 1], [9.35, 9, s.net - 1], [9.35, 9, s.net], [-0.35, 9, s.net], [0, 1, 0], colour('#000000')))
    gl.depthMask(false); gl.uniform1f(this.loc(net, 'least'), 0); this.draw(mesh)
    gl.depthMask(true); gl.colorMask(false, false, false, false); gl.uniform1f(this.loc(net, 'least'), 0.35); this.draw(mesh) // where its cords are, for the focus
    gl.colorMask(true, true, true, true)
    this.use(body, cam)
    this.draw(this.keep('tapes', m => tapes(m, s.net, N)))
    if (o.ball && o.ball[1] >= 9 && !o.dig) drawBall()
    if (o.figures && !o.dig) people(s.mates, false)
    if (o.dig && !o.self) { // their own arms
      const mine = o.dig.arms(t0)
      this.use(body, cam); gl.uniform1f(this.loc(body, 'under'), 0)
      if (o.ball) gl.uniform4f(this.loc(body, 'contactBall'), ...o.ball, 1)
      for (const i of [0, 1] as const) { const b = this.upload(solid(mine, !this.fine ? 0.03 : rough ? 0.018 : 0.012, i)); this.draw(b); this.free(b) }
    }
    if (o.figures && (o.me || o.arm) && !o.dig) {
      const only = o.me ? undefined : s.hand > 0 ? 1 : 0
      this.use(body, cam)
      if (only !== undefined) gl.uniform1f(this.loc(body, 'under'), 0) // the shadows are of the arm as it was at the hit
      if (swing > 0 && swing < 1) { const b = this.upload(solid(me, this.fine ? 0.014 : 0.03, only)); this.draw(b); this.free(b) } // no two frames alike
      else this.draw(this.body(me, true, only))
    }

    // Evened out, then through the lens.
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.raw); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.flatPic.buf)
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND)
    gl.useProgram(lens)
    for (const [i, name, tex] of [[0, 'src', this.flatPic.color], [1, 'deep', this.flatPic.deep]] as const) { gl.uniform1i(this.loc(lens, name), i); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex) }
    gl.activeTexture(gl.TEXTURE0)
    gl.uniform2f(this.loc(lens, 'part'), W / this.canvas.width, H / this.canvas.height); gl.uniform2f(this.loc(lens, 'tan1'), 0.5 / cam.f, 0.5 * this.h / this.w / cam.f)
    for (const [k, v] of [['lens', o.lens ?? 0], ['sharp', o.sharp ?? 1], ['soft', o.soft ?? 0], ['close', o.figures ? 1 : 0]] as const) gl.uniform1f(this.loc(lens, k), v)
    gl.uniform1i(this.loc(lens, 'looks'), this.fine && !rough ? 32 : 18); gl.uniform1i(this.loc(lens, 'moves'), o.move ? 12 : 0)
    gl.uniform1f(this.loc(lens, 'seed'), o.move ? this.seed++ % 64 : 0) // the grain of the small shadows, otherwise for each of the moments laid over each other
    if (o.move) for (const [k, c] of [['', cam], ['A', o.move[0]], ['B', o.move[1]]] as const) {
      for (const [n, v] of [['C', c.C], ['R', c.R], ['D', c.D], ['F', c.F]] as const) gl.uniform3fv(this.loc(lens, n + k), v)
      gl.uniform2f(this.loc(lens, `f${k}`), c.f, c.f * this.w / this.h)
    }
    gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  private put(out: CanvasRenderingContext2D, cam: Cam, o: Look, alpha = 1, rough = false) {
    if (alpha <= 0) return
    this.render(cam, { figures: true, ...o }, rough)
    out.globalAlpha = alpha
    if (rough) out.drawImage(this.canvas, 0, this.canvas.height - this.h, this.w, this.h, 0, 0, this.w, this.h)
    else out.drawImage(this.canvas, 0, 0, this.w, this.h)
    out.globalAlpha = 1
  }

  // The hitter's own view, n frames into the wait; near: 1 when all the way at the hands.
  private view(n: number, near: number): Cam {
    return lookAt(V.add(this.eye, [Math.sin(n / 21) * 0.008, Math.cos(n / 17) * 0.006, Math.sin(n / 26) * 0.008]), V.mix(this.look, this.near, near), EYE_F * (1 + (this.zoom - 1) * near))
  }

  // How many moments make one frame between two cameras: by how far the picture moves meanwhile. 1: it stands still.
  private moments(a: Cam, b: Cam): number {
    const px = (V.len(V.sub(a.F, b.F)) + V.len(V.sub(a.C, b.C)) / 5) * a.f * 1280
    return this.fine ? Math.max(1, Math.min(BLUR, Math.ceil(px / 16))) : 1
  }

  // Sharp at the hands, the hall behind them soft: k 0 not yet, 1 all the way.
  private atHands(cam: Cam, k: number): Pick<Look, 'lens' | 'sharp' | 'soft'> { return { lens: 1, sharp: V.dot(V.sub(this.near, cam.C), cam.F), soft: SOFT * k } }

  // What they see, for the marks' own check.
  still(out: CanvasRenderingContext2D): void { const cam = this.view(0, 1); this.put(out, cam, { ball: null, off: 1, gap: 1, ...this.atHands(cam, 1) }) }

  // One frame of the video. real: the match's own picture, for the frames that show it.
  frame(out: CanvasRenderingContext2D, f: EyeFrame, real: CanvasImageSource | null, jersey: number): void {
    const s = this.scene!, { w, h } = this
    out.imageSmoothingQuality = 'high'
    const match = (a: number) => { if (real && a > 0) { out.globalAlpha = a; out.drawImage(real, 0, 0, w, h); out.globalAlpha = 1 } }
    if (f.kind === 'real') { match(1); return }
    if (f.kind === 'in') { this.put(out, s.cam, { me: true, ball: s.ball }); match(1 - f.k); return }
    if (f.kind === 'fly') {
      const way = (j: number) => camOnWay(s.cam, this.eye, this.look, EYE_F, ease(f.k + j * 0.5 / flying(s.near))), M = this.moments(way(-0.5), way(0.5))
      for (let j = 0; j < M; j++) { // several moments in one
        const at = (j + 0.5) / M - 0.5, e = ease(f.k + at * 0.5 / flying(s.near)), cam = way(at), own = V.len(V.sub(cam.C, s.eye)) < 0.95 // their own head would be in the way
        this.put(out, cam, { me: !own, arm: own, ball: s.ball, off: ease(e * 2.2), lens: ease(e * 1.4 - 0.4), move: [way(at - 0.5 / M), way(at + 0.5 / M)] }, 1 / (j + 1), M > 1)
      }
      this.edges(out, ease(f.k))
      return
    }
    if (f.kind === 'round') { // short moments: there is a court to be read
      const C = this.view(0, 0).C, at = (j: number) => camRound(C, this.look, EYE_F, Math.max(0, Math.min(1, f.k + j * 0.3 / ROUND))), M = this.moments(at(-0.5), at(0.5))
      for (let j = 0; j < M; j++) this.put(out, at((j + 0.5) / M - 0.5), { ball: s.ball, off: 1, lens: 1, move: [at(j / M - 0.5), at((j + 1) / M - 0.5)] }, 1 / (j + 1), M > 1)
      if (f.n < 8) this.put(out, camRound(C, this.look, EYE_F, f.k), { arm: true, ball: s.ball, off: 1, lens: 1, move: [at(-0.5), at(0.5)] }, 1 - ease((f.n + 1) / 8))
      this.edges(out, 1)
      return
    }
    if (f.kind === 'hold') {
      const gap = ease((f.n - 6) / 12), cam = this.view(f.n, ease(f.n / 20))
      this.put(out, cam, { ball: s.ball, off: 1, gap, ...this.atHands(cam, ease(f.n / 18)) })
      this.edges(out, 1)
      this.caption(out, jersey, ease((f.n - 2) / 8))
      return
    }
    // The ball goes, and what is sharp goes with it: from the hands to the court behind them.
    const secs = (k: number) => 0.56 * (k * 0.55 + 0.45 * k * k), sec = secs(f.k), cam = followHit(this.view(f.n + HOLD, 1), s.flight, sec), hands = this.atHands(cam, 1), arm = ease(f.k / 0.05) * (1 - ease((sec - 0.13) / 0.12))
    const look = (at: number): Look => ({ ...hands, sec: at, ball: s.flight(at), off: 1, gap: 1 - ease(sec / 0.11), swing: ease(at / 0.1), sharp: hands.sharp! + (7 - hands.sharp!) * ease((sec - 0.05) / 0.2), soft: SOFT * (1 - 0.3 * ease((sec - 0.05) / 0.2)) })
    const M = this.fine && f.n < 20 ? 3 : 1, part = (j: number) => Math.max(0, secs(f.k + ((j + 0.5) / M - 0.5) * 0.6 / BALL))
    if (arm < 1) for (let j = 0; j < M; j++) this.put(out, cam, look(part(j)), 1 / (j + 1), M > 1)
    if (arm >= 1) for (let j = 0; j < M; j++) this.put(out, cam, { ...look(part(j)), arm: true }, 1 / (j + 1), M > 1)
    else this.put(out, cam, { ...look(sec), arm: true }, arm)
    this.edges(out, 1)
    this.caption(out, jersey, 1 - f.out)
    match(f.out)
  }

  // What the digger sees at the hit, for the marks' own check.
  digStill(out: CanvasRenderingContext2D, d: Dig): void { const cam = d.cam(0, 0, 1.3); this.put(out, cam, { dig: d, sec: 0, ball: d.ball(0), off: 1, gap: 1, lens: 1, sharp: V.dot(V.sub(d.ball(0), cam.C), cam.F), soft: SOFT * 0.55 }) }

  // One frame of the digger's video.
  digs(out: CanvasRenderingContext2D, d: Dig, f: DigFrame, real: CanvasImageSource | null, jersey: number): void {
    const s = this.scene!, { w, h } = this
    out.imageSmoothingQuality = 'high'
    const match = (a: number) => { if (real && a > 0) { out.globalAlpha = a; out.drawImage(real, 0, 0, w, h); out.globalAlpha = 1 } }
    if (f.kind === 'real') { match(1); return }
    if (f.kind === 'in') { this.put(out, s.cam, { dig: d, self: true, ball: s.ball }); match(1 - f.k); return }
    if (f.kind === 'fly') { // off slowly, over fast and leaning into the turn, and gently in
      const c1 = d.cam(-d.lead, 0, 1), to = V.add(c1.C, V.mul(c1.F, 8.6)), pace = (x: number) => { const a = ease(x); return a + (ease(a) - a) * 0.55 }
      const way = (j: number) => { const e = pace(f.k + j * 0.5 / 70); return rolled(camOnWay(s.cam, c1.C, to, c1.f, e), -0.16 * Math.sin(Math.PI * e) ** 2) }, M = this.moments(way(-0.5), way(0.5))
      for (let j = 0; j < M; j++) {
        const at = (j + 0.5) / M - 0.5, e = pace(f.k + at * 0.5 / 70), cam = way(at)
        this.put(out, cam, { dig: d, sec: f.sec, self: V.len(V.sub(cam.C, c1.C)) > 1.1, ball: d.ball(f.sec), off: ease(e * 2.2), lens: ease(e * 1.4 - 0.4), move: [way(at - 0.5 / M), way(at + 0.5 / M)] }, 1 / (j + 1), M > 1)
      }
      this.edges(out, pace(f.k))
      return
    }
    const cams = (t: number) => d.cam(t, f.n, f.zoom, f.after), px = f.span > 0 ? this.moments(cams(f.sec - f.span), cams(f.sec)) * 2 : 1, M = !this.fine ? (f.span > 0.02 ? 2 : 1) : f.span > 0.02 ? Math.max(8, Math.min(14, px)) : f.span > 0.0015 ? Math.max(3, Math.min(6, px)) : 1, at = (j: number) => f.sec - f.span * 0.55 * (1 - (j + 0.5) / M)
    for (let j = 0; j < M; j++) {
      const t = at(j), cam = cams(t), b = d.ball(t), far = V.dot(V.sub(b, cam.C), cam.F)
      this.put(out, cam, { dig: d, sec: t, ball: b, off: 1, lens: 1, gap: f.gap, ...(M > 1 ? { move: [cams(at(j - 0.5)), cams(at(j + 0.5))] as [Cam, Cam] } : {}), sharp: Math.max(0.55, far), soft: SOFT * (0.55 + 0.9 * ease((3.5 - far) / 3)) }, 1 / (j + 1), M > 1)
    }
    this.edges(out, 1)
    this.caption(out, jersey, f.tag > 0 ? 1 - f.out : 0, t('受ける瞬間の、自分の目'), f.says, f.tag, f.pop, f.hot)
    match(f.out)
  }

  // The picture's edges a little darker, as eyes and lenses have them.
  private edges(c: CanvasRenderingContext2D, a: number) {
    if (a <= 0) return
    const { w, h } = this, g = c.createRadialGradient(w / 2, h / 2, h * 0.45, w / 2, h / 2, w * 0.62)
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${0.26 * a})`)
    c.fillStyle = g; c.fillRect(0, 0, w, h)
  }

  private caption(c: CanvasRenderingContext2D, jersey: number, a: number, own?: string, pace = '', come = 1, pop = 1, hot = false) {
    if (a <= 0) return
    const k = this.w / 1280, says = own ?? t('打つ瞬間の、自分の目')
    c.save()
    c.globalAlpha = a
    const spring = (x: number) => (x >= 1 ? 1 : x <= 0 ? 0 : 1 - Math.exp(-5.5 * x) * Math.cos(6.5 * x))
    c.translate(48 * k - (own ? (1 - spring(come)) * 460 * k : 0), this.h - 98 * k); c.scale(k, k); c.transform(1, 0, -0.12, 1, 0, 0)
    c.textBaseline = 'middle'
    c.font = '800 21px "Segoe UI", "Yu Gothic UI", "Hiragino Sans", sans-serif'
    const wide = c.measureText(says).width + 34
    c.fillStyle = '#D8102E'; c.fillRect(0, 0, 50, 46)
    c.fillStyle = '#0E1116'; c.fillRect(50, 0, wide, 46)
    c.fillStyle = '#fff'; c.textAlign = 'left'; c.fillText(says, 66, 24)
    c.font = '700 30px Bahnschrift, "DIN Condensed", Arial'; c.textAlign = 'center'; c.fillText(String(jersey), 25, 25)
    if (pace) { c.font = '800 21px "Segoe UI", "Yu Gothic UI", sans-serif'; const p = c.measureText(pace.replace(/[0-9]/g, '0')).width + 30, up = 46 * spring(pop); c.fillStyle = hot ? '#19C79E' : '#fff'; c.beginPath(); c.rect(50 + wide, 46 - up, p, Math.min(46, up)); c.clip(); c.fillRect(50 + wide, 0, p, 46); c.fillStyle = '#0E1116'; c.textAlign = 'left'; c.fillText(pace, 65 + wide, 24) }
    c.restore()
  }
}
