// Kimi Lab: atoms. Molecular dynamics with two kinds of force: metals held together by their shared electrons
// (Cleri and Rosato's second-moment tight-binding potential, Phys. Rev. B 48, 22, 1993), and closed-shell atoms that
// only touch and weakly attract (Lennard-Jones). Lengths in angstrom, energy in eV, time in ps, mass in eV ps^2/A^2.
typedef unsigned int u32; typedef unsigned char u8;
#define EXPORT(n) __attribute__((export_name(n)))
#define MAXT 6
extern u8 __heap_base; static u32 at; static void*take(u32 b){ void*p=(void*)at; at=(at+b+63)&~63u; return p; }
static int n,cap; static double *x,*v,*f,*x0,*m,*sq,*rho,*epot; static int *ty,*img,*fix,*coord,*head,*next,*nb,*nbs; static double *xl;
static double box[3]; static int per[3]; static double vir[9]; static double Etot; static u32 rng=12345;
static double P[MAXT][MAXT][6]; static int metal; 
#define NT 6000
static float tab[MAXT*(MAXT+1)/2][NT+2][4]; static double tw; static int tidx[MAXT][MAXT]; static double rc,rc1,skin=0.6; static int nbcap;

static inline double sqrt_(double a){ return __builtin_sqrt(a); }
static double ex(double a){ // e^a, good to 1e-12 for the range used here
  double k=__builtin_floor(a*1.4426950408889634+0.5), r=a-k*0.6931471805599453, s=1,t=1; for(int i=1;i<14;i++){ t*=r/i; s+=t; }
  union{ double d; unsigned long long u; } z; long long e=(long long)k+1023; if(e<=0) return 0; if(e>2046) e=2046; z.u=(unsigned long long)e<<52; return s*z.d; }
static double lnx(double a){ union{ double d; unsigned long long u; } z; z.d=a; int e=(int)((z.u>>52)&2047)-1023; z.u=(z.u&0xfffffffffffffull)|0x3ff0000000000000ull; double y=z.d; if(y>1.41421356){ y*=.5; e++; } double t=(y-1)/(y+1),t2=t*t,s=0,p=t; for(int i=1;i<22;i+=2){ s+=p/i; p*=t2; } return 2*s+e*0.6931471805599453; }
static double uni(void){ rng^=rng<<13; rng^=rng>>17; rng^=rng<<5; return rng*2.3283064365386963e-10+1e-12; }
static double cosx(double a){ a-=6.283185307179586*__builtin_floor(a*0.15915494309189535+.5); double a2=a*a,t=1,s=1; for(int i=1;i<14;i++){ t*=-a2/((2*i-1)*(2*i)); s+=t; } return s; }
static double gauss(void){ return sqrt_(-2*lnx(uni()))*cosx(6.283185307179586*uni()); }

EXPORT("init") int init(int c,int seed){ cap=c; n=0; rng=seed?seed:12345; at=((u32)&__heap_base+63)&~63u; nbcap=c*90;
  double need=(double)c*(8.0*(3*6+4)+4*8)+nbcap*4.0+4*200000+1e5, have=(double)__builtin_wasm_memory_size(0)*65536; if(need+at>have) if(__builtin_wasm_memory_grow(0,(u32)((need+at-have)/65536)+2)==(u32)-1) return 0;
  x=take(24*c);v=take(24*c);f=take(24*c);x0=take(24*c);xl=take(24*c);m=take(8*c);sq=take(8*c);rho=take(8*c);epot=take(8*c);ty=take(4*c);img=take(12*c);fix=take(4*c);coord=take(4*c);next=take(4*c);nbs=take(4*c+4);head=take(800000);nb=take(4*nbcap); return 1; }
EXPORT("ptr") u32 ptr(int k){ return k==0?(u32)x:k==1?(u32)v:k==2?(u32)ty:k==3?(u32)epot:k==4?(u32)coord:k==5?(u32)fix:k==6?(u32)vir:k==7?(u32)f:(u32)x0; }
EXPORT("box") void setbox(double a,double b,double c,int pa,int pb,int pc){ box[0]=a;box[1]=b;box[2]=c;per[0]=pa;per[1]=pb;per[2]=pc; }
EXPORT("model") void model(int met,double cut){ metal=met; rc=cut; rc1=met?cut*0.86:cut; }
EXPORT("pair") void pairp(int a,int b,double p0,double p1,double p2,double p3,double p4){ double q[5]={p0,p1,p2,p3,p4}; for(int i=0;i<5;i++) P[a][b][i]=P[b][a][i]=q[i];
  double s6=p1*p1*p1*p1*p1*p1/(rc*rc*rc*rc*rc*rc); P[a][b][5]=P[b][a][5]=metal?0:4*p0*(s6*s6-s6); }
EXPORT("add") int addatom(int t,double a,double b,double c,double mass){ if(n>=cap) return -1; x[3*n]=x0[3*n]=a;x[3*n+1]=x0[3*n+1]=b;x[3*n+2]=x0[3*n+2]=c; ty[n]=t; m[n]=mass; fix[n]=0; img[3*n]=img[3*n+1]=img[3*n+2]=0; for(int k=0;k<3;k++) v[3*n+k]=f[3*n+k]=0; return n++; }
static inline void mi(double*d){ for(int k=0;k<3;k++) if(per[k]){ if(d[k]>box[k]*.5) d[k]-=box[k]; else if(d[k]<-box[k]*.5) d[k]+=box[k]; } }

static int build(void){ double R=rc+skin; int g[3]; double lo[3]={1e9,1e9,1e9},hi[3]={-1e9,-1e9,-1e9},w[3];
  for(int i=0;i<n;i++)for(int k=0;k<3;k++){ if(per[k]){ while(x[3*i+k]<0){ x[3*i+k]+=box[k]; img[3*i+k]--; } while(x[3*i+k]>=box[k]){ x[3*i+k]-=box[k]; img[3*i+k]++; } } if(x[3*i+k]<lo[k]) lo[k]=x[3*i+k]; if(x[3*i+k]>hi[k]) hi[k]=x[3*i+k]; }
  for(int k=0;k<3;k++){ if(per[k]){ lo[k]=0; hi[k]=box[k]; } double L=hi[k]-lo[k]+1e-6; g[k]=(int)(L/R); if(g[k]<1) g[k]=1; if(g[k]>58) g[k]=58; w[k]=L/g[k]; }
  int G=g[0]*g[1]*g[2]; for(int i=0;i<G;i++) head[i]=-1;
  for(int i=0;i<n;i++){ int c[3]; for(int k=0;k<3;k++){ c[k]=(int)((x[3*i+k]-lo[k])/w[k]); if(c[k]>=g[k]) c[k]=g[k]-1; if(c[k]<0) c[k]=0; } int q=(c[0]*g[1]+c[1])*g[2]+c[2]; next[i]=head[q]; head[q]=i; }
  int p=0; double R2=R*R;
  for(int i=0;i<n;i++){ nbs[i]=p; int c[3]; for(int k=0;k<3;k++){ c[k]=(int)((x[3*i+k]-lo[k])/w[k]); if(c[k]>=g[k]) c[k]=g[k]-1; if(c[k]<0) c[k]=0; }
    int seen[27],ns=0; for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int d=-1;d<=1;d++){ int e[3]={c[0]+a,c[1]+b,c[2]+d},ok=1; for(int k=0;k<3;k++){ if(per[k]) e[k]=(e[k]+g[k])%g[k]; else if(e[k]<0||e[k]>=g[k]) ok=0; } if(!ok) continue; int q=(e[0]*g[1]+e[1])*g[2]+e[2],dup=0; for(int s=0;s<ns;s++) if(seen[s]==q) dup=1; if(dup) continue; seen[ns++]=q;
      for(int j=head[q];j>=0;j=next[j]) if(j>i){ double r[3]={x[3*j]-x[3*i],x[3*j+1]-x[3*i+1],x[3*j+2]-x[3*i+2]}; mi(r); if(r[0]*r[0]+r[1]*r[1]+r[2]*r[2]<R2){ if(p>=nbcap) return 0; nb[p++]=j; } } } }
  nbs[n]=p; for(int i=0;i<3*n;i++) xl[i]=x[i]; return 1; }
static int stale(void){ double h=skin*skin*.25; for(int i=0;i<n;i++){ double d[3]={x[3*i]-xl[3*i],x[3*i+1]-xl[3*i+1],x[3*i+2]-xl[3*i+2]}; mi(d); if(d[0]*d[0]+d[1]*d[1]+d[2]*d[2]>h) return 1; } return 0; }

EXPORT("force") double force(void){ for(int i=0;i<9;i++) vir[i]=0; for(int i=0;i<3*n;i++) f[i]=0; double c2=rc*rc,E=0; for(int i=0;i<n;i++){ epot[i]=0; coord[i]=0; rho[i]=0; }
  if(metal){
    for(int i=0;i<n;i++){ double xi=x[3*i],yi=x[3*i+1],zi=x[3*i+2]; for(int p=nbs[i];p<nbs[i+1];p++){ int j=nb[p]; double r[3]={x[3*j]-xi,x[3*j+1]-yi,x[3*j+2]-zi}; mi(r); double r2=r[0]*r[0]+r[1]*r[1]+r[2]*r[2]; if(r2>=c2) continue; int q=tidx[ty[i]][ty[j]]; double w=r2*tw; int k=(int)w; w-=k; float*A=tab[q][k],*B=tab[q][k+1];
      double a=A[0]+w*(B[0]-A[0]),b=A[2]+w*(B[2]-A[2]); epot[i]+=a; epot[j]+=a; rho[i]+=b; rho[j]+=b; double c=P[ty[i]][ty[j]][4]*1.22; if(r2<c*c){ coord[i]++; coord[j]++; } } }
    for(int i=0;i<n;i++){ double s=sqrt_(rho[i]); epot[i]-=s; E+=epot[i]; sq[i]=s>1e-12?.5/s:0; }
    for(int i=0;i<n;i++){ double xi=x[3*i],yi=x[3*i+1],zi=x[3*i+2]; for(int p=nbs[i];p<nbs[i+1];p++){ int j=nb[p]; double r[3]={x[3*j]-xi,x[3*j+1]-yi,x[3*j+2]-zi}; mi(r); double r2=r[0]*r[0]+r[1]*r[1]+r[2]*r[2]; if(r2>=c2) continue; int q=tidx[ty[i]][ty[j]]; double w=r2*tw; int k=(int)w; w-=k; float*A=tab[q][k],*B=tab[q][k+1];
      double g=A[1]+w*(B[1]-A[1])-(sq[i]+sq[j])*(A[3]+w*(B[3]-A[3]));       // the repulsion is counted once for each atom of the pair
      for(int c=0;c<3;c++){ f[3*i+c]+=g*r[c]; f[3*j+c]-=g*r[c]; for(int l=0;l<3;l++) vir[3*c+l]-=g*r[c]*r[l]; } } }
  } else for(int i=0;i<n;i++)for(int p=nbs[i];p<nbs[i+1];p++){ int j=nb[p]; double r[3]={x[3*j]-x[3*i],x[3*j+1]-x[3*i+1],x[3*j+2]-x[3*i+2]}; mi(r); double r2=r[0]*r[0]+r[1]*r[1]+r[2]*r[2]; if(r2>=c2) continue; double*q=P[ty[i]][ty[j]],i2=q[1]*q[1]/r2,i6=i2*i2*i2,e=4*q[0]*(i6*i6-i6)-q[5],g=-24*q[0]*(2*i6*i6-i6)/r2;
      epot[i]+=.5*e; epot[j]+=.5*e; E+=e; if(r2<q[1]*q[1]*2.0){ coord[i]++; coord[j]++; } for(int k=0;k<3;k++){ f[3*i+k]+=g*r[k]; f[3*j+k]-=g*r[k]; for(int l=0;l<3;l++) vir[3*k+l]-=g*r[k]*r[l]; } }
  return Etot=E; }
/* The potential as a table over distance squared: repulsion and its slope, bond and its slope (slopes over distance). */
EXPORT("rebuild") int rebuild(void){ if(metal){ tw=NT/(rc*rc); int q=0; for(int a=0;a<2;a++)for(int b=a;b<2;b++){ tidx[a][b]=tidx[b][a]=q; double*p=P[a][b]; for(int k=0;k<=NT+1;k++){ double r2=k/tw; if(r2<1) r2=1; double d=sqrt_(r2),u=d/p[4]-1,s=1,ds=0; if(d>rc1){ double w=1/(rc-rc1),t=(d-rc1)*w; if(t>1) t=1; s=1-t*t*t*(10-t*(15-6*t)); ds=-30*t*t*(1-t)*(1-t)*w; }
    double A=p[0]*ex(-p[2]*u),B=p[1]*p[1]*ex(-2*p[3]*u); tab[q][k][0]=A*s;tab[q][k][1]=2*A*(ds-p[2]/p[4]*s)/d;tab[q][k][2]=B*s;tab[q][k][3]=B*(ds-2*p[3]/p[4]*s)/d; } q++; } }
  return build(); }
EXPORT("heat") void setT(double kT){ double s[3]={0,0,0},M=0; for(int i=0;i<n;i++){ double q=sqrt_(kT/m[i]); for(int k=0;k<3;k++){ v[3*i+k]=fix[i]?0:q*gauss(); if(!fix[i]) s[k]+=m[i]*v[3*i+k]; } if(!fix[i]) M+=m[i]; } if(M>0) for(int i=0;i<n;i++) if(!fix[i]) for(int k=0;k<3;k++) v[3*i+k]-=s[k]/M; }
EXPORT("kinetic") double kinetic(void){ double e=0; for(int i=0;i<n;i++) if(!fix[i]) e+=.5*m[i]*(v[3*i]*v[3*i]+v[3*i+1]*v[3*i+1]+v[3*i+2]*v[3*i+2]); return e; }
/* n steps. kT<0: leave the energy alone; otherwise a gentle Langevin bath of rate g (1/ps). rate: stretch along z per ps
   (atoms marked 1 and 2 are the grips when z is open; the box stretches when it is periodic). */
EXPORT("run") int run(int steps,double dt,double kT,double g,double rate,double press,double pt){ if(stale()&&!build()) return 0; force();
  for(int s=0;s<steps;s++){
    for(int i=0;i<n;i++) for(int k=0;k<3;k++){ if(!fix[i]) v[3*i+k]+=.5*dt*f[3*i+k]/m[i]; else v[3*i+k]=0; x[3*i+k]+=dt*v[3*i+k]; }
    if(rate!=0){ double e=rate*dt; if(per[2]){ box[2]*=1+e; for(int i=0;i<n;i++) x[3*i+2]*=1+e; } else for(int i=0;i<n;i++) if(fix[i]) x[3*i+2]+=(fix[i]==1?-.5:.5)*e*box[2]; }
    if(pt>0){ double V=box[0]*box[1]*box[2],K=2*kinetic(); for(int k=0;k<3;k++) if(per[k]&&!(k==2&&rate!=0)){ double pk=(K/3+vir[4*k])/V, mu=1+dt/pt*(pk-press)*.35; if(mu>1.002) mu=1.002; if(mu<.998) mu=.998; box[k]*=mu; for(int i=0;i<n;i++) x[3*i+k]*=mu; } }
    if(stale()&&!build()) return 0; force();
    for(int i=0;i<n;i++) if(!fix[i]) for(int k=0;k<3;k++) v[3*i+k]+=.5*dt*f[3*i+k]/m[i];
    if(kT>=0){ double c=ex(-g*dt),d=sqrt_(kT*(1-c*c)); for(int i=0;i<n;i++) if(!fix[i]){ double q=d/sqrt_(m[i]); for(int k=0;k<3;k++) v[3*i+k]=c*v[3*i+k]+q*gauss(); } }
  } return 1; }
EXPORT("boxat") double boxat(int k){ return box[k]; }
EXPORT("msd") double msd(int t){ double s=0; int c=0; for(int i=0;i<n;i++) if(t<0||ty[i]==t){ for(int k=0;k<3;k++){ double d=x[3*i+k]+img[3*i+k]*box[k]-x0[3*i+k]; s+=d*d; } c++; } return c?s/c:0; }
EXPORT("mark") void mark(void){ for(int i=0;i<n;i++) for(int k=0;k<3;k++) x0[3*i+k]=x[3*i+k]+img[3*i+k]*box[k]; }
EXPORT("count") int count(void){ return n; }
EXPORT("clear") void clear(void){ n=0; }
/* pairs within reach, counted by distance */
EXPORT("rdf") int rdf(double*h,int bins,double rm){ for(int i=0;i<bins;i++) h[i]=0; double R=rc+skin; if(rm>R) rm=R; for(int i=0;i<n;i++)for(int p=nbs[i];p<nbs[i+1];p++){ int j=nb[p]; double r[3]={x[3*j]-x[3*i],x[3*j+1]-x[3*i+1],x[3*j+2]-x[3*i+2]}; mi(r); double d=sqrt_(r[0]*r[0]+r[1]*r[1]+r[2]*r[2]); int b=(int)(d/rm*bins); if(b<bins) h[b]+=2; } return n; }
EXPORT("alloc") u32 alloc(u32 b){ if(at+b+65536>(u32)__builtin_wasm_memory_size(0)*65536u) __builtin_wasm_memory_grow(0,b/65536+2); return (u32)take(b); }
