// One starting condition turned like a dial: every star's initial speed times q. Where does one star end up, how is the mass spread, and what is the exact derivative of both?
// CPU only:  g++ -O3 -march=native -ffast-math -fopenmp -o /tmp/sweep sweep.cpp && /tmp/sweep N EPS K QLO QHI TEND EVERY out.bin [paths.bin or -] [seed, 4] [time step, 0.02]
// Plummer sphere (G = M = a = 1), exact forces, kick-drift-kick, dt 0.02. The derivative d/dq is carried along by the exact tangent of every step (for one input it equals what the adjoint gives).
// out: float64 [K][times][position, its derivative, velocity, its derivative][star][x, y, z]. paths: float32 [K][every 0.2 from 0][star][x, y]. S = mean of exp(-r^2/2), the smooth share of mass near the centre also used in orbits.cpp.
#include <bits/stdc++.h>
using namespace std; typedef double D;
int main(int ac,char**av){int N=atoi(av[1]);D E2=pow(atof(av[2]),2);int K=atoi(av[3]);D a=atof(av[4]),b=atof(av[5]),TE=atof(av[6]),ev=atof(av[7]),dt=ac>11?atof(av[11]):.02;bool pth=ac>9&&string(av[9])!="-";mt19937_64 g(ac>10?atoi(av[10]):4);uniform_real_distribution<D>U;normal_distribution<D>G;vector<D>x0(3*N),v0(3*N);
auto dir=[&](D*o,D r){D p=G(g),q=G(g),s=G(g),m=r/sqrt(p*p+q*q+s*s);o[0]=p*m;o[1]=q*m;o[2]=s*m;};
for(int i=0;i<N;i++){D r;do r=1/sqrt(pow(U(g),-2./3)-1);while(r>8);D q,y;do{q=U(g);y=.1*U(g);}while(y>q*q*pow(1-q*q,3.5));dir(&x0[3*i],r);dir(&v0[3*i],q*sqrt(2.)*pow(1+r*r,-.25));}
for(auto*z:{&x0,&v0})for(int c=0;c<3;c++){D m=0;for(int i=0;i<N;i++)m+=(*z)[3*i+c]/N;for(int i=0;i<N;i++)(*z)[3*i+c]-=m;}
int ns=lround(TE/dt),e=lround(ev/dt),nt=ns/e+1,W=12*N,np=ns/10+1;vector<D>out((size_t)K*nt*W);vector<float>pa(pth?(size_t)K*np*2*N:0);
#pragma omp parallel for schedule(dynamic,1)
for(int k=0;k<K;k++){D q=a+(b-a)*k/max(1,K-1);vector<D>X[3],V[3],x[3],v[3],F[3],f[3];for(int c=0;c<3;c++){for(auto*z:{&X[c],&V[c],&x[c],&v[c],&F[c],&f[c]})z->assign(N,0);for(int i=0;i<N;i++){X[c][i]=x0[3*i+c];V[c][i]=q*v0[3*i+c];v[c][i]=v0[3*i+c];}}
 auto force=[&]{D*A=X[0].data(),*B=X[1].data(),*C=X[2].data(),*p=x[0].data(),*r=x[1].data(),*s=x[2].data();for(int i=0;i<N;i++){D a0=0,a1=0,a2=0,t0=0,t1=0,t2=0;
#pragma omp simd reduction(+:a0,a1,a2,t0,t1,t2)
 for(int j=0;j<N;j++){D d=A[j]-A[i],h=B[j]-B[i],l=C[j]-C[i],u=p[j]-p[i],w=r[j]-r[i],z=s[j]-s[i],R=1/(d*d+h*h+l*l+E2),m=R*sqrt(R)/N,y=-3*m*R*(d*u+h*w+l*z);a0+=m*d;a1+=m*h;a2+=m*l;t0+=m*u+y*d;t1+=m*w+y*h;t2+=m*z+y*l;}F[0][i]=a0;F[1][i]=a1;F[2][i]=a2;f[0][i]=t0;f[1][i]=t1;f[2][i]=t2;}};
 force();for(int n=0;n<=ns;n++){if(pth&&n%10==0){float*o=&pa[((size_t)k*np+n/10)*2*N];for(int i=0;i<N;i++){o[2*i]=X[0][i];o[2*i+1]=X[1][i];}}if(n%e==0){D*o=&out[((size_t)k*nt+n/e)*W];for(int i=0;i<N;i++)for(int c=0;c<3;c++){o[3*i+c]=X[c][i];o[3*N+3*i+c]=x[c][i];o[6*N+3*i+c]=V[c][i];o[9*N+3*i+c]=v[c][i];}}if(n==ns)break;
 for(int c=0;c<3;c++)for(int i=0;i<N;i++){V[c][i]+=dt/2*F[c][i];v[c][i]+=dt/2*f[c][i];X[c][i]+=dt*V[c][i];x[c][i]+=dt*v[c][i];}force();for(int c=0;c<3;c++)for(int i=0;i<N;i++){V[c][i]+=dt/2*F[c][i];v[c][i]+=dt/2*f[c][i];}}}
FILE*h=fopen(av[8],"wb");fwrite(out.data(),8,out.size(),h);fclose(h);if(pth){h=fopen(av[9],"wb");fwrite(pa.data(),4,pa.size(),h);fclose(h);}}
