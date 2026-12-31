// Kimi Lab: the airflow solver. D3Q19 lattice-Boltzmann, regularised collision with a Smagorinsky large-eddy
// closure, single precision, WebAssembly SIMD. No libc: the host gives the memory and calls the exports.
//
// Layout: structure of arrays, z fastest, one ghost layer on every side. Populations are stored as f - w (the
// resting fluid is zero), which keeps single precision honest at low speed and makes wall forces gauge forces.
// Obstacles: before each step the populations that leave a solid cell towards the fluid are written into the solid
// cell's own slot (half-way bounce-back), so the collision sweep has no branches.
#include <wasm_simd128.h>
typedef unsigned char u8; typedef unsigned int u32; typedef int i32;
#define Q 19
#define EXPORT(n) __attribute__((export_name(n)))

static const int cx[Q]={0, 1,-1,0,0,0,0, 1,-1,1,-1, 1,-1,1,-1, 0,0,0,0};
static const int cy[Q]={0, 0,0,1,-1,0,0, 1,-1,-1,1, 0,0,0,0, 1,-1,1,-1};
static const int cz[Q]={0, 0,0,0,0,1,-1, 0,0,0,0, 1,-1,-1,1, 1,-1,-1,1};
static const int op[Q]={0, 2,1,4,3,6,5, 8,7,10,9, 12,11,14,13, 16,15,18,17};
static const float W[Q]={1.f/3, 1.f/18,1.f/18,1.f/18,1.f/18,1.f/18,1.f/18,
  1.f/36,1.f/36,1.f/36,1.f/36,1.f/36,1.f/36,1.f/36,1.f/36,1.f/36,1.f/36,1.f/36,1.f/36};

static int nx,ny,nz,SX,SY,N;              // interior size, strides, cells with ghosts
static float *A,*B;                       // the two sets of populations
static u8 *solid; static float *mask;     // part number (0 = air); all-ones bits where solid
static float *nu;                         // per x-plane viscosity (a sponge near the outlet)
static float *mean;                       // rho', ux, uy, uz summed
static u32 *lk; static float *lkw,*lkn; static int nl,maxl;   // links: fluid cell, dir | part<<8, slot written; wall term
static float Uin, Uground, Cs2; static int ground, inlet, outlet, nmean, wallfn; static float nuw;
static double force[64*3], pforce[64*3];
static float sx[64],sz[64],so[64];        // wheels: axis and rate, for the wall model
static int open_; static float *far_[5];   // faces whose air is given (bit 0 front, 1 back, 2 near side, 3 far side, 4 top): rho', u, v, w a cell
extern u8 __heap_base;

EXPORT("bytes") double bytes(int x,int y,int z,int links){
  double n=(double)(x+2)*(y+2)*(z+2);
  return n*(4.0*Q*2+1+4+16)+ (x+2)*4.0 + links*28.0 + 4096; }

static u32 at; static void* take(u32 b){ void*p=(void*)at; at=(at+b+63)&~63u; return p; }

EXPORT("init") int init(int x,int y,int z,int links){
  nx=x;ny=y;nz=z;SY=nz+2;SX=(ny+2)*SY;N=(nx+2)*SX;maxl=links;nl=0;nmean=0;
  at=((u32)&__heap_base+63)&~63u;
  double need=bytes(x,y,z,links)+at+65536;
  double have=(double)__builtin_wasm_memory_size(0)*65536;
  if(need>have){ if(__builtin_wasm_memory_grow(0,(u32)((need-have)/65536)+1)==(u32)-1) return 0; }
  A=take(4u*Q*N);B=take(4u*Q*N);solid=take(N);mask=take(4u*N);nu=take(4u*(nx+2));mean=take(16u*N);
  lk=take(12u*links);lkw=take(4u*links);lkn=take(12u*links);
  for(int i=0;i<64;i++) so[i]=0; wallfn=0; open_=0;
  __builtin_memset(A,0,8u*Q*N);__builtin_memset(solid,0,N);__builtin_memset(mask,0,4u*N);__builtin_memset(mean,0,16u*N);
  return 1; }

EXPORT("ptr") u32 ptr(int k){ return k==0?(u32)solid:k==1?(u32)nu:k==2?(u32)mean:k==3?(u32)force:k==4?(u32)pforce:k==5?(u32)A:k==6?(u32)lkw:k==7?(u32)lk:(u32)lkn; }

EXPORT("config") void config(float u,float ug,int gnd,int in,int out,float cs){ Uin=u;Uground=ug;ground=gnd;inlet=in;outlet=out;Cs2=cs*cs; }

// Wall model: 0 = plain no-slip (low speed, everything resolved); 1 = turbulent wall law with the air's real viscosity.
EXPORT("walls") void setwalls(int on,float v){ wallfn=on; nuw=v; }

// Faces whose air is given instead of mirrored: layers of wind, side wind, or a close-up inside a bigger run.
static int fcells(int f){ return f<2?SX:f<4?(nx+2)*SY:(nx+2)*(ny+2); }
EXPORT("face") u32 face(int f){ u32 b=16u*fcells(f), need=at+b+65536, have=__builtin_wasm_memory_size(0)*65536u;
  if(need>have) if(__builtin_wasm_memory_grow(0,(need-have)/65536+1)==(u32)-1) return 0;
  far_[f]=take(b); open_|=1<<f; return (u32)far_[f]; }

// Reads the solid map: the links between air and solid, and the resting start.
EXPORT("links") int links(void){
  nl=0; for(int k=0;k<N;k++) ((u32*)mask)[k]=solid[k]?0xffffffffu:0;
  for(int x=1;x<=nx;x++)for(int y=1;y<=ny;y++)for(int z=1;z<=nz;z++){
    int k=x*SX+y*SY+z; if(solid[k]) continue;
    for(int i=1;i<Q;i++){
      // a link that crosses a mirror (the sides, the ceiling, the floor when it is not a road) meets the solid's image:
      // what comes back is written, mirrored, into the solid cell inside
      int Y=y+cy[i],Z=z+cz[i],my=(Y<1||Y>ny),mz=(Z<1||Z>nz); if(Z<1&&ground) continue;
      if((Y<1&&(open_&4))||(Y>ny&&(open_&8))||(Z>nz&&(open_&16))) continue;
      if(my) Y=y; if(mz) Z=z;
      int s=(x+cx[i])*SX+Y*SY+Z; if(!solid[s]) continue;
      int o=op[i],j=0; for(;j<Q;j++) if(cx[j]==cx[o]&&cy[j]==(my?-cy[o]:cy[o])&&cz[j]==(mz?-cz[o]:cz[o])) break;
      if(nl>=maxl) return -1;
      lk[3*nl]=k; lk[3*nl+1]=i|(solid[s]<<8); lk[3*nl+2]=j*N+s; lkw[nl]=0;
      lkn[3*nl]=lkn[3*nl+1]=lkn[3*nl+2]=0; nl++; } }
  return nl; }

// Wheels: the surface of a part moves as a solid rotation about an axis along y through (px,pz), rate om.
EXPORT("spin") void spin(int part,float px,float pz,float om){
  sx[part]=px;sz[part]=pz;so[part]=om;
  for(int l=0;l<nl;l++){ if((int)(lk[3*l+1]>>8)!=part) continue; int i=lk[3*l+1]&255,k=lk[3*l];
    float X=k/SX+0.5f*cx[i]-px, Z=k%SY+0.5f*cz[i]-pz;
    float uw=om*Z, ww=-om*X;                         // wall velocity at the link's middle
    lkw[l]=6.f*W[i]*(-(cx[i]*uw+cz[i]*ww)); } }

static inline float eq(int i,float r,float ux,float uy,float uz){   // equilibrium minus w
  float cu=cx[i]*ux+cy[i]*uy+cz[i]*uz, uu=ux*ux+uy*uy+uz*uz;
  return W[i]*(r+(1.f+r)*(3.f*cu+4.5f*cu*cu-1.5f*uu)); }

EXPORT("start") void start(float u){
  for(int k=0;k<N;k++){ float v=solid[k]?0:u; for(int i=0;i<Q;i++) A[i*N+k]=eq(i,0,v,0,0); }
  nmean=0; __builtin_memset(mean,0,16u*N); __builtin_memset(force,0,sizeof force); __builtin_memset(pforce,0,sizeof pforce); }

// The same from a field: the host writes rho', u, v, w into the averages first.
EXPORT("seed") void seed(void){
  for(int k=0;k<N;k++){ float r=solid[k]?0:mean[k],u=solid[k]?0:mean[N+k],v=solid[k]?0:mean[2*N+k],w=solid[k]?0:mean[3*N+k]; for(int i=0;i<Q;i++) A[i*N+k]=eq(i,r,u,v,w); }
  nmean=0; __builtin_memset(mean,0,16u*N); __builtin_memset(force,0,sizeof force); __builtin_memset(pforce,0,sizeof pforce); }

static float rho_at(int k){ float r=0; for(int i=0;i<Q;i++) r+=A[i*N+k]; return r; }

#ifndef EDGE0
#define EDGE0 .1f
#endif
static float pow18(float q){ return __builtin_sqrtf(__builtin_sqrtf(q)); }      // q^(1/4)
static void walls(void){
  if(!wallfn) // solids: half-way bounce-back and the force on each part (momentum exchange, gauge)
   for(int l=0;l<nl;l++){ u32 k=lk[3*l],m=lk[3*l+1]; int i=m&255,p=(m>>8)&63;
    float in=A[i*N+k], out=in+lkw[l]; A[lk[3*l+2]]=out;
    float t=in+out; force[p*3]+=t*cx[i]; force[p*3+1]+=t*cy[i]; force[p*3+2]+=t*cz[i]; }
  else{ // what leaves the wall is an equilibrium at the local pressure, sliding along the true surface (its direction
        // comes from the part's mesh) just slower than the air beside it: slower by what the turbulent wall law, or the
        // laminar layer, takes out. No direction (a sharp edge) means plain bounce-back, where the air must let go.
   for(int l=0;l<nl;){ u32 k=lk[3*l]; int e=l; while(e<nl&&lk[3*e]==k) e++;            // all links of one cell
    float r=0,ux=0,uy=0,uz=0; for(int j=0;j<Q;j++){ float f=A[j*N+k]; r+=f;ux+=cx[j]*f;uy+=cy[j]*f;uz+=cz[j]*f; }
    float ir=1.f/(1.f+r); ux*=ir;uy*=ir;uz*=ir;
    float miss=0,sw=0,out[Q];
    for(int m=l;m<e;m++){ int d=lk[3*m+1],i=d&255,p=(d>>8)&63,o=op[i]; float in=A[i*N+k],*n=lkn+3*m;
     if(n[0]==0&&n[1]==0&&n[2]==0){ out[m-l]=in+lkw[m]; continue; }
     float wx=0,wz=0; if(so[p]!=0){ wx=so[p]*((int)k%SY-sz[p]); wz=-so[p]*((int)k/SX-sx[p]); }
     float nn=n[0]*n[0]+n[1]*n[1]+n[2]*n[2],a=ux-wx,b=uy,c=uz-wz,un=a*n[0]+b*n[1]+c*n[2],go=0,sp=__builtin_sqrtf(a*a+b*b+c*c)+1e-9f;
     if(nn>2.f){ un*=.25f; a=un*n[0];b=un*n[1];c=un*n[2]; }      // a sharp edge: along it only
     else{ float near=nn>1.2f?.8f:1.f; un*=near; float x=n[0]*near,y=n[1]*near,z=n[2]*near; a-=un*x;b-=un*y;c-=un*z;
       go=(un/sp-(nn>1.2f?EDGE0:.5f))*5.f; go=go<0?0:go>1?1:go; }      // already leaving the surface (easily, just past a sharp edge): let go
     float U=__builtin_sqrtf(a*a+b*b+c*c)+1e-9f, q=nuw/(.5f*U), tur=.0225f*pow18(q), t=q>tur?q:tur, keep=1.f-6.f*t;
     if(keep<0) keep=0;
     a=a*keep+wx;b*=keep;c=c*keep+wz; out[m-l]=(1-go)*eq(o,r,a,b,c)+go*in;
     miss+=in-out[m-l]; sw+=W[i]; }
    if(sw>0) miss/=sw;                                  // no air is lost or made at the wall: the rest goes back as pressure
    for(int m=l;m<e;m++){ int d=lk[3*m+1],i=d&255,p=(d>>8)&63; float*n=lkn+3*m,in=A[i*N+k],o=out[m-l];
     if(n[0]!=0||n[1]!=0||n[2]!=0) o+=miss*W[i];
     A[lk[3*m+2]]=o; float t=in+o; force[p*3]+=t*cx[i]; force[p*3+1]+=t*cy[i]; force[p*3+2]+=t*cz[i]; }
    l=e; } }
  // inlet and outlet planes
  if(inlet) for(int k=0;k<SX;k++){ float r=rho_at(k+SX); if(solid[k+SX]) r=0; for(int i=0;i<Q;i++) if(cx[i]>0) A[i*N+k]=eq(i,r,Uin,0,0); }
  if(outlet){ int o=(nx+1)*SX; for(int k=0;k<SX;k++){ float r=rho_at(o-SX+k); for(int i=0;i<Q;i++) if(cx[i]<0) A[i*N+o+k]=A[i*N+o-SX+k]-W[i]*r; } }
  // sides: a mirror (free slip); with y=1 the half-model's symmetry plane
  for(int i=0;i<Q;i++){ if(!cy[i]) continue; int j=0; for(;j<Q;j++) if(cx[j]==cx[i]&&cy[j]==-cy[i]&&cz[j]==cz[i]) break;
    for(int x=0;x<=nx+1;x++){ float*d,*s;
      if(cy[i]>0){ d=A+i*N+x*SX; s=A+j*N+x*SX+SY; } else { d=A+i*N+x*SX+(ny+1)*SY; s=A+j*N+x*SX+ny*SY; }
      for(int z=0;z<SY;z++) d[z]=s[z]; } }
  // ceiling: a mirror. Floor: a mirror, or the moving road
  for(int i=0;i<Q;i++){ if(!cz[i]) continue; int j=0; for(;j<Q;j++) if(cx[j]==cx[i]&&cy[j]==cy[i]&&cz[j]==-cz[i]) break;
    if(cz[i]>0&&ground) continue;
    { int g=cz[i]>0?0:nz+1, f=cz[i]>0?1:nz;
      for(int x=0;x<=nx+1;x++)for(int y=0;y<=ny+1;y++) A[i*N+x*SX+y*SY+g]=A[j*N+x*SX+y*SY+f]; }
  }
  if(ground) for(int x=0;x<=nx+1;x++)for(int y=0;y<=ny+1;y++){
    // the road: air sliding over it is pulled towards the road's speed by the same wall law as any surface, and what
    // goes down comes back up, so nothing is pumped into a pocket under a car
    int g=x*SX+y*SY,k=g+1;
    if(solid[k]){ for(int i=0;i<Q;i++) if(cz[i]>0){ int X=x+cx[i],Y=y+cy[i]; if(X<0||X>nx+1||Y<0||Y>ny+1) continue; int q=X*SX+Y*SY+1; A[i*N+g]=solid[q]?0:A[op[i]*N+q]; } continue; }
    float r=0,ux=0,uy=0,in=0; for(int j=0;j<Q;j++){ float f=A[j*N+k]; r+=f;ux+=cx[j]*f;uy+=cy[j]*f; if(cz[j]<0) in+=f; }
    float ir=1.f/(1.f+r); ux*=ir;uy*=ir; if(x==0||x==nx+1){ ux=(open_&1)?far_[0][4*(y*SY+1)+1]:Uin;uy=0; }
    float a=ux-Uground,U=__builtin_sqrtf(a*a+uy*uy)+1e-9f,v=wallfn?nuw:nu[x],q=v/(.5f*U),tur=wallfn?.0225f*pow18(q):0,t=q>tur?q:tur,keep=1.f-6.f*t; if(keep<0) keep=0;
    ux=Uground+a*keep;uy*=keep; float out=0; for(int i=0;i<Q;i++) if(cz[i]>0) out+=(A[i*N+g]=eq(i,r,ux,uy,0));
    if(x>0&&x<=nx){ float m=(in-out)*6.f; for(int i=0;i<Q;i++) if(cz[i]>0) A[i*N+g]+=m*W[i]; } }
  for(int f=0;f<5;f++) if(open_>>f&1){ const float*a=far_[f]; int n=fcells(f);
    for(int c=0;c<n;c++){ int k,in=0; if(f<2){ k=(f?(nx+1)*SX:0)+c; in=k+(f?-SX:SX); } else if(f<4){ int x=c/SY; k=x*SX+(f==3?(ny+1)*SY:0)+c%SY; in=k+(f==3?-SY:SY); } else { k=(c/(ny+2))*SX+(c%(ny+2))*SY+nz+1; in=k-1; }
      if(f!=4&&ground&&k%SY==0) continue;                 // the road keeps its own rule
      float r=a[4*c]; if(r>9.f){ r=solid[in]?0:rho_at(in); }            // no pressure given: take the air's own beside it
      for(int i=0;i<Q;i++) A[i*N+k]=eq(i,r,a[4*c+1],a[4*c+2],a[4*c+3]); } } }

#define L(i) wasm_v128_load(a[i]+z)
#define add wasm_f32x4_add
#define sub wasm_f32x4_sub
#define mul wasm_f32x4_mul
#define S(v) wasm_f32x4_splat(v)
EXPORT("step") void step(int n,int avg){
  for(int it=0;it<n;it++){
    walls();
    for(int x=1;x<=nx;x++){
      float tau=3.f*nu[x]+0.5f; v128_t vt=S(tau),vt2=S(tau*tau),vk=S(18.f*1.41421356f*Cs2),one=S(1),half=S(.5f),third=S(1.f/3);
      for(int y=1;y<=ny;y++){
        int r=x*SX+y*SY; const float*a[Q]; float*b[Q];
        for(int i=0;i<Q;i++){ a[i]=A+i*N+r-cx[i]*SX-cy[i]*SY-cz[i]; b[i]=B+i*N+r; }
        float*m=mean+r; const float*mk=mask+r;
        for(int z=1;z<=nz;z+=4){                    // the tail runs into the padding, which walls() rewrites
          v128_t f0=L(0),f1=L(1),f2=L(2),f3=L(3),f4=L(4),f5=L(5),f6=L(6),f7=L(7),f8=L(8),f9=L(9),f10=L(10),f11=L(11),
            f12=L(12),f13=L(13),f14=L(14),f15=L(15),f16=L(16),f17=L(17),f18=L(18);
          v128_t s78=add(f7,f8),s910=add(f9,f10),s1112=add(f11,f12),s1314=add(f13,f14),s1516=add(f15,f16),s1718=add(f17,f18);
          v128_t xy=add(s78,s910),xz=add(s1112,s1314),yz=add(s1516,s1718);
          v128_t s12=add(f1,f2),s34=add(f3,f4),s56=add(f5,f6);
          v128_t rp=add(add(add(f0,s12),add(s34,s56)),add(xy,add(xz,yz)));
          v128_t rho=add(one,rp);
          v128_t jx=add(add(sub(f1,f2),add(sub(f7,f8),sub(f9,f10))),add(sub(f11,f12),sub(f13,f14)));
          v128_t jy=add(add(sub(f3,f4),sub(sub(f7,f8),sub(f9,f10))),add(sub(f15,f16),sub(f17,f18)));
          v128_t jz=add(add(sub(f5,f6),sub(sub(f11,f12),sub(f13,f14))),sub(sub(f15,f16),sub(f17,f18)));
          v128_t ir=wasm_f32x4_div(one,rho), ux=mul(jx,ir),uy=mul(jy,ir),uz=mul(jz,ir);
          v128_t p=mul(rp,third);
          v128_t exx=mul(jx,ux),eyy=mul(jy,uy),ezz=mul(jz,uz),exy=mul(jx,uy),exz=mul(jx,uz),eyz=mul(jy,uz);
          v128_t pxx=sub(sub(add(s12,add(xy,xz)),p),exx),pyy=sub(sub(add(s34,add(xy,yz)),p),eyy),pzz=sub(sub(add(s56,add(xz,yz)),p),ezz);
          v128_t pxy=sub(sub(s78,s910),exy),pxz=sub(sub(s1112,s1314),exz),pyz=sub(sub(s1516,s1718),eyz);
          v128_t q=wasm_f32x4_sqrt(add(add(mul(pxx,pxx),add(mul(pyy,pyy),mul(pzz,pzz))),mul(S(2),add(mul(pxy,pxy),add(mul(pxz,pxz),mul(pyz,pyz))))));
          v128_t te=mul(half,add(vt,wasm_f32x4_sqrt(add(vt2,mul(vk,mul(q,ir))))));
          v128_t g=sub(one,wasm_f32x4_div(one,te));
          v128_t Axx=add(exx,mul(g,pxx)),Ayy=add(eyy,mul(g,pyy)),Azz=add(ezz,mul(g,pzz)),Axy=add(exy,mul(g,pxy)),Axz=add(exz,mul(g,pxz)),Ayz=add(eyz,mul(g,pyz));
          // third-order moments, recursively from the second (the six D3Q19 can carry): keeps thin-viscosity flow stable
          #define T3(a,b,Aab,Aaa,eaa) mul(S(9),sub(add(mul(add(a,a),Aab),mul(b,Aaa)),mul(add(eaa,eaa),b)))
          v128_t xxy=T3(ux,uy,Axy,Axx,exx),xxz=T3(ux,uz,Axz,Axx,exx),yyx=T3(uy,ux,Axy,Ayy,eyy),yyz=T3(uy,uz,Ayz,Ayy,eyy),
            zzx=T3(uz,ux,Axz,Azz,ezz),zzy=T3(uz,uy,Ayz,Azz,ezz);
          v128_t t0=sub(rp,mul(S(1.5f),add(Axx,add(Ayy,Azz))));
          v128_t ms=wasm_v128_load(mk+z);
          #define PUT(i,v) wasm_v128_store(b[i]+z,wasm_v128_andnot(v,ms))
          PUT(0,mul(S(1.f/3),t0));
          v128_t w1=S(1.f/18),w2=S(1.f/36),c3=S(3),c45=S(4.5f);
          #define AX(i,j,J,AA,T1,T2) { v128_t e=add(t0,mul(c45,AA)),o=sub(mul(c3,J),add(T1,T2)); PUT(i,mul(w1,add(e,o))); PUT(j,mul(w1,sub(e,o))); }
          AX(1,2,jx,Axx,yyx,zzx) AX(3,4,jy,Ayy,xxy,zzy) AX(5,6,jz,Azz,xxz,yyz)
          #define DG(i,j,k,l,J1,J2,A1,A2,A12,T1,T2) { v128_t e=add(t0,mul(c45,add(A1,A2))),c=mul(S(9),A12),o=add(mul(c3,add(J1,J2)),add(T1,T2)),o2=add(mul(c3,sub(J1,J2)),sub(T1,T2)); \
            v128_t ep=add(e,c),em=sub(e,c); PUT(i,mul(w2,add(ep,o))); PUT(j,mul(w2,sub(ep,o))); PUT(k,mul(w2,add(em,o2))); PUT(l,mul(w2,sub(em,o2))); }
          DG(7,8,9,10,jx,jy,Axx,Ayy,Axy,yyx,xxy) DG(11,12,13,14,jx,jz,Axx,Azz,Axz,zzx,xxz) DG(15,16,17,18,jy,jz,Ayy,Azz,Ayz,zzy,yyz)
          if(avg){
            #define ACC(k,v) wasm_v128_store(m+(k)*N+z,add(wasm_v128_load(m+(k)*N+z),wasm_v128_andnot(v,ms)))
            ACC(0,rp); ACC(1,ux); ACC(2,uy); ACC(3,uz); }
        } } }
    if(avg) nmean++;
    float*t=A;A=B;B=t; } }

EXPORT("means") int means(void){ return nmean; }
EXPORT("clear") void clear(void){ nmean=0; __builtin_memset(mean,0,16u*N); __builtin_memset(force,0,sizeof force); }

// The fields now: rho', u, v, w for the interior, or for one plane along y (iy>0), into out (4 floats a cell).
EXPORT("fields") void fields(float*out,int iy){
  int y0=iy>0?iy:1,y1=iy>0?iy:ny,o=0;
  for(int x=1;x<=nx;x++)for(int y=y0;y<=y1;y++)for(int z=1;z<=nz;z++){ int k=x*SX+y*SY+z; float r=0,ux=0,uy=0,uz=0;
    for(int i=0;i<Q;i++){ float f=A[i*N+k]; r+=f;ux+=cx[i]*f;uy+=cy[i]*f;uz+=cz[i]*f; }
    if(solid[k]) r=ux=uy=uz=0; float ir=1.f/(1.f+r); out[o++]=r;out[o++]=ux*ir;out[o++]=uy*ir;out[o++]=uz*ir; } }

// Pressure part of the force from the averaged density: sum of -p n over the faces of each part.
EXPORT("pressure") void pressure(void){
  __builtin_memset(pforce,0,sizeof pforce); if(!nmean) return;
  for(int l=0;l<nl;l++){ int i=lk[3*l+1]&255; if(i>6) continue; int p=(lk[3*l+1]>>8)&63;
    double pr=mean[lk[3*l]]/nmean/3.0; pforce[p*3]+=pr*cx[i]; pforce[p*3+1]+=pr*cy[i]; pforce[p*3+2]+=pr*cz[i]; } }

EXPORT("alloc") u32 alloc(u32 b){ u32 need=at+b+65536, have=__builtin_wasm_memory_size(0)*65536u;
  if(need>have) if(__builtin_wasm_memory_grow(0,(need-have)/65536+1)==(u32)-1) return 0; return (u32)take(b); }
