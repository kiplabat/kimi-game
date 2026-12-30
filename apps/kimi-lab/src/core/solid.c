// Kimi Lab: the strength solver. Linear elasticity on a grid of brick cells (8 corners each), each full, empty or part
// full; conjugate gradients with a multigrid preconditioner, matrix-free, single precision, WebAssembly SIMD.
// Cells are unit cubes with a stiffness of 1 times their own factor; the host turns that into metres and pascals.
#include <wasm_simd128.h>
typedef unsigned int u32; typedef unsigned char u8;
#define EXPORT(n) __attribute__((export_name(n)))
#define ML 6
extern u8 __heap_base; static u32 at; static void*take(u32 b){ void*p=(void*)at; at=(at+b+63)&~63u; return p; }
typedef struct { int x,y,z,ne,nn; float*E,*u,*r,*d,*t; u8*fix; int*act; int na; } Lev;
static Lev L[ML]; static int nl; static float K[24][24] __attribute__((aligned(16))); static float*p_,*q_,*z_,*b_,*g_,*w_; static double*U_; static double KD[24][24]; static float nu_; static float*c_[3]; static double B0[6][24], C0[6][6];
static const int CX[8]={0,1,1,0,0,1,1,0},CY[8]={0,0,1,1,0,0,1,1},CZ[8]={0,0,0,0,1,1,1,1};
static float sqrtf_(float a){ return __builtin_sqrtf(a); }

static void element(float nu){ nu_=nu; double E=1,l=E*nu/((1+nu)*(1-2*nu)),m=E/(2*(1+nu)); for(int i=0;i<6;i++)for(int j=0;j<6;j++) C0[i][j]=0; for(int i=0;i<3;i++){ for(int j=0;j<3;j++) C0[i][j]=l; C0[i][i]=l+2*m; C0[i+3][i+3]=m; }
  double k[24][24]; for(int i=0;i<24;i++)for(int j=0;j<24;j++) k[i][j]=0; double g=0.5773502691896257;
  for(int q=0;q<9;q++){ double X=q==8?0:(CX[q]?g:-g),Y=q==8?0:(CY[q]?g:-g),Z=q==8?0:(CZ[q]?g:-g),dn[8][3]; for(int a=0;a<8;a++){ double sx=CX[a]?1:-1,sy=CY[a]?1:-1,sz=CZ[a]?1:-1; dn[a][0]=sx*(1+sy*Y)*(1+sz*Z)/4; dn[a][1]=sy*(1+sx*X)*(1+sz*Z)/4; dn[a][2]=sz*(1+sx*X)*(1+sy*Y)/4; }
    double b[6][24]; for(int i=0;i<6;i++)for(int j=0;j<24;j++) b[i][j]=0; for(int a=0;a<8;a++){ b[0][3*a]=dn[a][0]; b[1][3*a+1]=dn[a][1]; b[2][3*a+2]=dn[a][2]; b[3][3*a]=dn[a][1]; b[3][3*a+1]=dn[a][0]; b[4][3*a+1]=dn[a][2]; b[4][3*a+2]=dn[a][1]; b[5][3*a]=dn[a][2]; b[5][3*a+2]=dn[a][0]; }
    if(q==8){ for(int i=0;i<6;i++)for(int j=0;j<24;j++) B0[i][j]=b[i][j]; break; }
    for(int i=0;i<24;i++)for(int j=0;j<24;j++){ double s=0; for(int c=0;c<6;c++)for(int d=0;d<6;d++) s+=b[c][i]*C0[c][d]*b[d][j]; k[i][j]+=s/8; } }
  // Wilson's bending modes (three bubbles, condensed out): bricks that bend instead of shearing
  double kua[24][9],kaa[9][9]; for(int i=0;i<24;i++)for(int j=0;j<9;j++) kua[i][j]=0; for(int i=0;i<9;i++)for(int j=0;j<9;j++) kaa[i][j]=0;
  for(int q=0;q<8;q++){ double x[3]={CX[q]?g:-g,CY[q]?g:-g,CZ[q]?g:-g},b[6][24],ba[6][9]; for(int i=0;i<6;i++){ for(int j=0;j<24;j++) b[i][j]=0; for(int j=0;j<9;j++) ba[i][j]=0; } for(int a=0;a<8;a++){ double sx=CX[a]?1:-1,sy=CY[a]?1:-1,sz=CZ[a]?1:-1,d0=sx*(1+sy*x[1])*(1+sz*x[2])/4,d1=sy*(1+sx*x[0])*(1+sz*x[2])/4,d2=sz*(1+sx*x[0])*(1+sy*x[1])/4; b[0][3*a]=d0;b[1][3*a+1]=d1;b[2][3*a+2]=d2;b[3][3*a]=d1;b[3][3*a+1]=d0;b[4][3*a+1]=d2;b[4][3*a+2]=d1;b[5][3*a]=d2;b[5][3*a+2]=d0; }
    for(int m=0;m<3;m++){ double d=-4*x[m]; int c=3*m; if(m==0){ ba[0][c]=d; ba[3][c+1]=d; ba[5][c+2]=d; } if(m==1){ ba[3][c]=d; ba[1][c+1]=d; ba[4][c+2]=d; } if(m==2){ ba[5][c]=d; ba[4][c+1]=d; ba[2][c+2]=d; } }
    for(int c=0;c<6;c++)for(int d=0;d<6;d++) if(C0[c][d]!=0){ for(int j=0;j<9;j++){ double w=C0[c][d]*ba[d][j]/8; if(w!=0){ for(int i=0;i<24;i++) kua[i][j]+=b[c][i]*w; for(int i=0;i<9;i++) kaa[i][j]+=ba[c][i]*w; } } } }
  double inv[9][18]; for(int i=0;i<9;i++)for(int j=0;j<18;j++) inv[i][j]=j<9?kaa[i][j]:(j-9==i); for(int c=0;c<9;c++){ int pv=c; for(int r=c+1;r<9;r++) if(__builtin_fabs(inv[r][c])>__builtin_fabs(inv[pv][c])) pv=r; for(int j=0;j<18;j++){ double t=inv[c][j]; inv[c][j]=inv[pv][j]; inv[pv][j]=t; } double d=inv[c][c]; for(int j=0;j<18;j++) inv[c][j]/=d; for(int r=0;r<9;r++) if(r!=c){ double f=inv[r][c]; for(int j=0;j<18;j++) inv[r][j]-=f*inv[c][j]; } }
  for(int i=0;i<24;i++)for(int j=0;j<24;j++){ double s=0; for(int a=0;a<9;a++)for(int b=0;b<9;b++) s+=kua[i][a]*inv[a][9+b]*kua[j][b]; k[i][j]-=s; }
  for(int i=0;i<24;i++)for(int j=0;j<24;j++) { KD[i][j]=k[i][j]; K[i][j]=k[i][j]; } }

EXPORT("init") int init(int x,int y,int z,float nu,int levels){ at=((u32)&__heap_base+63)&~63u; nl=levels>ML?ML:levels; double need=0; int a=x,b=y,c=z; for(int l=0;l<nl;l++){ need+=(double)a*b*c*8+(double)(a+1)*(b+1)*(c+1)*(3*17+3)+2048; a=(a+1)/2;b=(b+1)/2;c=(c+1)/2; } double nn=(double)(x+1)*(y+1)*(z+1); need+=nn*3*4*7+nn*3*8+8192+at; double have=(double)__builtin_wasm_memory_size(0)*65536; if(need>4.0e9) return 0; if(need>have) if(__builtin_wasm_memory_grow(0,(u32)((need-have)/65536)+2)==(u32)-1) return 0;
  a=x;b=y;c=z; for(int l=0;l<nl;l++){ Lev*v=&L[l]; v->x=a;v->y=b;v->z=c;v->ne=a*b*c;v->nn=(a+1)*(b+1)*(c+1); v->E=take(4*v->ne);v->act=take(4*v->ne);v->u=take(12*v->nn+16);v->r=take(12*v->nn+16);v->d=take(12*v->nn+16);v->t=take(12*v->nn+16);v->fix=take(3*v->nn); __builtin_memset(v->E,0,4*v->ne);__builtin_memset(v->fix,0,3*v->nn);__builtin_memset(v->u,0,12*v->nn); a=(a+1)/2;b=(b+1)/2;c=(c+1)/2; }
  int n=3*L[0].nn; p_=take(4*n+16);q_=take(4*n+16);z_=take(4*n+16);b_=take(4*n+16);g_=take(4*n+16);w_=take(4*n+16);U_=take(8*n+16); __builtin_memset(b_,0,4*n); for(int i=0;i<3;i++) c_[i]=take(12*L[nl-1].nn+16); element(nu); return 1; }
EXPORT("ptr") u32 ptr(int k){ return k==0?(u32)L[0].E:k==1?(u32)L[0].fix:k==2?(u32)b_:k==3?(u32)L[0].u:k==4?(u32)K:(u32)g_; }
#define ND(v,i,j,k) (((i)*((v)->y+1)+(j))*((v)->z+1)+(k))
static inline void nodes(Lev*v,int e,int*n){ int k=e%v->z,j=(e/v->z)%v->y,i=e/(v->z*v->y); for(int a=0;a<8;a++) n[a]=ND(v,i+CX[a],j+CY[a],k+CZ[a]); }

static void apply(Lev*v,const float*x,float*y){ __builtin_memset(y,0,12*v->nn); for(int q=0;q<v->na;q++){ int e=v->act[q],n[8]; nodes(v,e,n); float s=v->E[e]; v128_t r[6]; for(int i=0;i<6;i++) r[i]=wasm_f32x4_splat(0); for(int a=0;a<8;a++)for(int c=0;c<3;c++){ v128_t w=wasm_f32x4_splat(x[3*n[a]+c]*s); const float*k=K[3*a+c]; for(int i=0;i<6;i++) r[i]=wasm_f32x4_add(r[i],wasm_f32x4_mul(w,wasm_v128_load(k+4*i))); } float o[24] __attribute__((aligned(16))); for(int i=0;i<6;i++) wasm_v128_store(o+4*i,r[i]); for(int a=0;a<8;a++)for(int c=0;c<3;c++) y[3*n[a]+c]+=o[3*a+c]; }
  int m=3*v->nn; for(int i=0;i<m;i++) if(v->fix[i]) y[i]=0; }

/* Reads stiffness factors and fixings: builds the coarser grids and the diagonals. */
EXPORT("setup") int setup(void){ for(int l=0;l<nl;l++){ Lev*v=&L[l]; if(l){ Lev*f=&L[l-1]; for(int e=0;e<v->ne;e++) v->E[e]=0; for(int e=0;e<f->ne;e++){ int k=e%f->z,j=(e/f->z)%f->y,i=e/(f->z*f->y); v->E[(i/2*v->y+j/2)*v->z+k/2]+=f->E[e]*.25f; /* 8 children at 1/8, times 2 for the size: a cube twice as wide is twice as stiff */ }
      for(int i=0;i<=v->x;i++)for(int j=0;j<=v->y;j++)for(int k=0;k<=v->z;k++){ int c=ND(v,i,j,k),I=2*i>f->x?f->x:2*i,J=2*j>f->y?f->y:2*j,M=2*k>f->z?f->z:2*k,g=ND(f,I,J,M); for(int d=0;d<3;d++) v->fix[3*c+d]=f->fix[3*g+d]==1; } }
    v->na=0; __builtin_memset(v->d,0,12*v->nn); for(int e=0;e<v->ne;e++) if(v->E[e]>0){ v->act[v->na++]=e; int n[8]; nodes(v,e,n); for(int a=0;a<8;a++)for(int c=0;c<3;c++) v->d[3*n[a]+c]+=v->E[e]*K[3*a+c][3*a+c]; }
    for(int i=0;i<3*v->nn;i++){ if(v->d[i]<=0) v->fix[i]=2; else if(v->fix[i]==2) v->fix[i]=0; v->d[i]=v->fix[i]?0:1.f/v->d[i]; } }
  return L[0].na; }

static void smooth(Lev*v,const float*b,float*x,int it,float w){ int m=3*v->nn; for(int k=0;k<it;k++){ apply(v,x,v->t); for(int i=0;i<m;i+=4) wasm_v128_store(x+i,wasm_f32x4_add(wasm_v128_load(x+i),wasm_f32x4_mul(wasm_f32x4_splat(w),wasm_f32x4_mul(wasm_v128_load(v->d+i),wasm_f32x4_sub(wasm_v128_load(b+i),wasm_v128_load(v->t+i)))))); } }
static void restrictr(Lev*f,Lev*c){ __builtin_memset(c->r,0,12*c->nn); for(int i=0;i<=f->x;i++)for(int j=0;j<=f->y;j++)for(int k=0;k<=f->z;k++){ int n=ND(f,i,j,k); float*s=f->t+3*n; if(s[0]==0&&s[1]==0&&s[2]==0) continue; for(int a=0;a<=(i&1);a++)for(int b=0;b<=(j&1);b++)for(int d=0;d<=(k&1);d++){ int I=i/2+a,J=j/2+b,M=k/2+d; if(I>c->x||J>c->y||M>c->z) continue; float w=((i&1)?.5f:1)*((j&1)?.5f:1)*((k&1)?.5f:1); int g=ND(c,I,J,M); for(int q=0;q<3;q++) c->r[3*g+q]+=w*s[q]; } } for(int i=0;i<3*c->nn;i++) if(c->fix[i]) c->r[i]=0; }
static void prolong(Lev*c,Lev*f,float*x){ for(int i=0;i<=f->x;i++)for(int j=0;j<=f->y;j++)for(int k=0;k<=f->z;k++){ int n=ND(f,i,j,k); for(int a=0;a<=(i&1);a++)for(int b=0;b<=(j&1);b++)for(int d=0;d<=(k&1);d++){ int I=i/2+a,J=j/2+b,M=k/2+d; if(I>c->x||J>c->y||M>c->z) continue; float w=((i&1)?.5f:1)*((j&1)?.5f:1)*((k&1)?.5f:1); int g=ND(c,I,J,M); for(int q=0;q<3;q++) if(!f->fix[3*n+q]) x[3*n+q]+=w*c->u[3*g+q]; } } }
static double dot(const float*a,const float*b,int n);
/* The coarsest grid is solved properly: long thin parts depend on it. */
static void last(Lev*v,const float*b,float*x){ int m=3*v->nn; float*z=v->t,*P=c_[0],*Q=c_[1],*R=c_[2]; __builtin_memset(x,0,4*m); for(int i=0;i<m;i++){ R[i]=v->fix[i]?0:b[i]; P[i]=v->d[i]*R[i]; } double r0=dot(R,R,m),rz=dot(R,P,m); if(r0<=0) return; for(int k=0;k<400;k++){ apply(v,P,Q); double pq=dot(P,Q,m); if(!(pq>0)) break; float a=rz/pq; for(int i=0;i<m;i++){ x[i]+=a*P[i]; R[i]-=a*Q[i]; } if(dot(R,R,m)<1e-6*r0) break; for(int i=0;i<m;i++) z[i]=v->d[i]*R[i]; double r2=dot(R,z,m); float be=r2/rz; rz=r2; for(int i=0;i<m;i++) P[i]=z[i]+be*P[i]; } }
static void cycle(int l,const float*b,float*x){ Lev*v=&L[l]; __builtin_memset(x,0,12*v->nn); if(l==nl-1){ last(v,b,x); return; } smooth(v,b,x,2,.5f); apply(v,x,v->t); int m=3*v->nn; for(int i=0;i<m;i++) v->t[i]=v->fix[i]?0:b[i]-v->t[i]; Lev*c=&L[l+1]; restrictr(v,c); cycle(l+1,c->r,c->u); prolong(c,v,x); smooth(v,b,x,2,.5f); }
static double dot(const float*a,const float*b,int n){ double s=0; for(int i=0;i<n;){ v128_t t=wasm_f32x4_splat(0); int e=i+4096<n?i+4096:n; for(;i+3<e;i+=4) t=wasm_f32x4_add(t,wasm_f32x4_mul(wasm_v128_load(a+i),wasm_v128_load(b+i))); s+=wasm_f32x4_extract_lane(t,0)+wasm_f32x4_extract_lane(t,1)+wasm_f32x4_extract_lane(t,2)+wasm_f32x4_extract_lane(t,3); for(;i<e;i++) s+=(double)a[i]*b[i]; } return s; }

/* Solves K u = b from the u that is there. Returns the size of what is left over what was asked, after at most it rounds. */
static double rz,bb,r0_; 
/* What is left, worked out in double precision from the answer so far: thin, bendy parts lose it in single precision. */
static void refresh(void){ Lev*v=&L[0]; int n=3*v->nn; for(int i=0;i<n;i++){ U_[i]+=w_[i]; w_[i]=0; v->r[i]=b_[i]; g_[i]=0; } for(int q=0;q<v->na;q++){ int e=v->act[q],k[8]; nodes(v,e,k); double x[24],o=0; const double*U=U_; double x0=U[3*k[0]],y0=U[3*k[0]+1],z0=U[3*k[0]+2]; for(int a=0;a<8;a++){ x[3*a]=U[3*k[a]]-x0; x[3*a+1]=U[3*k[a]+1]-y0; x[3*a+2]=U[3*k[a]+2]-z0; } for(int i=0;i<24;i++){ o=0; for(int j=0;j<24;j++) o+=KD[i][j]*x[j]; /* two floats keep the sum honest */ int d=3*k[i/3]+i%3; double t=(double)v->r[d]+g_[d]-o*v->E[e]; v->r[d]=(float)t; g_[d]=(float)(t-v->r[d]); } } for(int i=0;i<n;i++) if(v->fix[i]) v->r[i]=0; cycle(0,v->r,z_); for(int i=0;i<n;i++) p_[i]=z_[i]; rz=dot(v->r,z_,n); r0_=dot(v->r,v->r,n); }
/* Solves K u = b from the u that is there. */
EXPORT("begin") double begin(void){ Lev*v=&L[0]; int n=3*v->nn; for(int i=0;i<n;i++){ if(v->fix[i]){ b_[i]=0; v->u[i]=0; } U_[i]=v->u[i]; w_[i]=0; } bb=dot(b_,b_,n); refresh(); return bb; }
/* At most it rounds; returns the size of what is left over what was asked. */
EXPORT("solve") double solve(int it,double tol){ Lev*v=&L[0]; int n=3*v->nn,fresh=0; double rr=dot(v->r,v->r,n),aim=tol*tol*bb; if(bb<=0) return 0; for(int k=0;k<it;k++){ if(rr<=aim||rr<1e-5*r0_){ if(fresh&&rr<=aim) break; double was=r0_; refresh(); rr=r0_; fresh=1; if(rr<=aim||rr>was*.8) break; } apply(v,p_,q_); double pq=dot(p_,q_,n); if(!(pq>0)) break; float a=rz/pq; for(int i=0;i<n;i++){ w_[i]+=a*p_[i]; v->r[i]-=a*q_[i]; } fresh=0; rr=dot(v->r,v->r,n); for(int i=0;i<n;i++) g_[i]=z_[i]; cycle(0,v->r,z_); double r2=0,old=0; for(int i=0;i<n;i+=4096){ int e=i+4096<n?4096:n-i; r2+=dot(v->r+i,z_+i,e); old+=dot(v->r+i,g_+i,e); } double be=(r2-old)/rz; float f=be>0?be:0; rz=r2; for(int i=0;i<n;i++) p_[i]=z_[i]+f*p_[i]; } for(int i=0;i<n;i++) v->u[i]=(float)(U_[i]+w_[i]); return __builtin_sqrt(rr/bb); }

/* For every cell: von Mises stress (unit stiffness, unit cell), and the work stored. th: free stretch of each cell or 0. */
EXPORT("stress") void stress(float*vm,float*en,float*th,float*comp){ Lev*v=&L[0]; for(int e=0;e<v->ne;e++){ vm[e]=en[e]=0; } for(int q=0;q<v->na;q++){ int e=v->act[q],n[8]; nodes(v,e,n); double s[6],ep[6]; for(int i=0;i<6;i++){ ep[i]=0; for(int a=0;a<8;a++)for(int c=0;c<3;c++) ep[i]+=B0[i][3*a+c]*v->u[3*n[a]+c]; } if(th) for(int i=0;i<3;i++) ep[i]-=th[e]; for(int i=0;i<6;i++){ s[i]=0; for(int j=0;j<6;j++) s[i]+=C0[i][j]*ep[j]; } double a=s[0]-s[1],b=s[1]-s[2],c=s[2]-s[0]; vm[e]=sqrtf_(.5*(a*a+b*b+c*c)+3*(s[3]*s[3]+s[4]*s[4]+s[5]*s[5])); if(comp) for(int i=0;i<6;i++) comp[6*e+i]=s[i]; double w=0; for(int i=0;i<24;i++){ float ui=v->u[3*n[i/3]+i%3]; double t=0; for(int j=0;j<24;j++) t+=K[i][j]*v->u[3*n[j/3]+j%3]; w+=ui*t; } en[e]=w; } }
/* Push from a free stretch th of each cell (heat): added to the loads. */
EXPORT("warm") void warm(float*th){ Lev*v=&L[0]; double cs=C0[0][0]+2*C0[0][1]; for(int q=0;q<v->na;q++){ int e=v->act[q],n[8]; nodes(v,e,n); double s=cs*th[e]*v->E[e]; for(int a=0;a<8;a++)for(int c=0;c<3;c++) b_[3*n[a]+c]+=s*(B0[0][3*a+c]+B0[1][3*a+c]+B0[2][3*a+c]); } }
/* Weight: the same push on every corner, by how much material hangs on it. mode 1: write the mass instead (for vibration). */
EXPORT("weigh") void weigh(float gx,float gy,float gz,float*mass){ Lev*v=&L[0]; if(mass) __builtin_memset(mass,0,4*v->nn); for(int q=0;q<v->na;q++){ int e=v->act[q],n[8]; nodes(v,e,n); float w=v->E[e]*.125f; for(int a=0;a<8;a++){ if(mass) mass[n[a]]+=w; else { b_[3*n[a]]+=w*gx; b_[3*n[a]+1]+=w*gy; b_[3*n[a]+2]+=w*gz; } } } }
EXPORT("multiply") void multiply(void){ apply(&L[0],L[0].u,q_); __builtin_memcpy(g_,q_,12*L[0].nn); }
EXPORT("alloc") u32 alloc(u32 b){ double need=(double)at+b+65536,have=(double)__builtin_wasm_memory_size(0)*65536; if(need>have) if(__builtin_wasm_memory_grow(0,(u32)((need-have)/65536)+2)==(u32)-1) return 0; return (u32)take(b); }

