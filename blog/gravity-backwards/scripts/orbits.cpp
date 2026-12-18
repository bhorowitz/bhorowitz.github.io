// Orbits in a halo under an exact force, Barnes-Hut and the stochastic tree. Numbers of the blog's section on orbits.
// CPU only:  g++ -O3 -march=native -fopenmp -o /tmp/orbits orbits.cpp && /tmp/orbits > out/orbits.log
// Plummer sphere (G = M = a = 1), N equal stars, softening EPS, kick-drift-kick leapfrog. Reference: direct sum. Every run starts from the same stars.
// Forces: exact; BH; dice = stochastic tree; sample = 300 stars picked at random, weighted by (N-1)/300. Fresh dice every step, or frozen (the same for a star at all times).
// dist: median distance of a star from itself in the reference run. heat: change of the total energy / |E0|. r10, r50, r90: radii holding that share of the mass.
#include <bits/stdc++.h>
#include <omp.h>
using namespace std; typedef double D; typedef array<D,3> V; D EPS=.05; int N=2000;
struct Nd{V c,x0;D s;int n,nk,k[8],up;vector<int>idx;bool leaf;};vector<Nd>T;vector<V>X;
int build(const vector<int>&id,V o,D s,int d){int me=T.size();T.push_back({});Nd nd;for(int a=0;a<3;a++){nd.c[a]=0;nd.x0[a]=o[a];for(int i:id)nd.c[a]+=X[i][a];nd.c[a]/=id.size();}nd.s=s;nd.n=id.size();nd.nk=0;nd.leaf=id.size()<=1||d>=24;if(nd.leaf)nd.idx=id;else{vector<int>b[8];for(int i:id){int c=0;for(int a=0;a<3;a++)if(X[i][a]>=o[a]+s/2)c|=1<<a;b[c].push_back(i);}for(int c=0;c<8;c++)if(b[c].size()){V p=o;for(int a=0;a<3;a++)if(c>>a&1)p[a]+=s/2;nd.k[nd.nk++]=build(b[c],p,s/2,d+1);}}T[me]=nd;return me;}
inline void pull(const V&c,const V&t,D m,V&o){D d[3],r=EPS*EPS;for(int a=0;a<3;a++){d[a]=c[a]-t[a];r+=d[a]*d[a];}D w=m/(r*sqrt(r))/N;for(int a=0;a<3;a++)o[a]+=w*d[a];}
D rat(const Nd&a,const V&t){D r=0;for(int i=0;i<3;i++)r+=(a.c[i]-t[i])*(a.c[i]-t[i]);return sqrt(r)/(a.s*sqrt(3.));}
bool ins(const Nd&a,const V&t){for(int i=0;i<3;i++)if(t[i]<a.x0[i]||t[i]>=a.x0[i]+a.s)return 0;return 1;}
void F(const Nd&a,int i,D m,V&o,long&w){if(a.leaf){for(int j:a.idx)if(j!=i)pull(X[j],X[i],m,o);w+=a.idx.size();}else{pull(a.c,X[i],m*a.n,o);w++;}}
V tree(int i,D b,int S,mt19937_64&g,long&w){uniform_real_distribution<D>U;const V&t=X[i];V o{0,0,0};int st[512],ns=0;st[ns++]=0;while(ns){int k=st[--ns];Nd&a=T[k];if(!(a.leaf||(!ins(a,t)&&rat(a,t)>=b))){for(int c=0;c<a.nk;c++)st[ns++]=a.k[c];continue;}F(a,i,1,o,w);if(!a.leaf)for(int s=0;s<S;s++){int q=k;D P=1;while(!T[q].leaf){Nd&A=T[q];int p=U(g)*A.n,c=0,ac=0;for(;c<A.nk-1;c++){ac+=T[A.k[c]].n;if(p<ac)break;}Nd&K=T[A.k[c]];D pr=min(1.,max(1.,rat(A,t))/max(1e-9,rat(K,t)))*.999;if(U(g)>pr)break;P*=pr;for(int e=0;e<A.nk;e++)F(T[A.k[e]],i,1/(P*S),o,w);F(A,i,-1/(P*S),o,w);P*=(D)K.n/A.n;q=A.k[c];}}}return o;}
struct Mode{string nm;int kind;D b;int S;bool frozen;D nudge;D dt;int seed=0;};
long W;void force(const Mode&m,long step,vector<V>&f){f.assign(N,V{0,0,0});if(m.kind==1){T.clear();D h=0;for(auto&p:X)for(D q:p)h=max(h,fabs(q));h*=1.0001;vector<int>id(N);iota(id.begin(),id.end(),0);build(id,{-h,-h,-h},2*h,0);}long w=0;
#pragma omp parallel for reduction(+:w) schedule(dynamic,32)
for(int i=0;i<N;i++){if(!m.kind){for(int j=0;j<N;j++)if(j!=i)pull(X[j],X[i],1,f[i]);w+=N-1;}else{mt19937_64 g((m.frozen?7:step*1000003ull+11)+i*7919ull+m.seed*998244353ull);if(m.kind==1)f[i]=tree(i,m.b,m.S,g,w);else{for(int k=0;k<m.S;k++){int j=g()%(N-1);if(j>=i)j++;pull(X[j],X[i],(N-1.)/m.S,f[i]);}w+=m.S;}}}W+=w;}
int main(int ac,char**av){if(ac>1)N=atoi(av[1]);D TE=ac>2?atof(av[2]):100;mt19937_64 g(4);uniform_real_distribution<D>U;normal_distribution<D>G;vector<V>x0,v0;
auto dir=[&](D r){V a{G(g),G(g),G(g)};D m=sqrt(a[0]*a[0]+a[1]*a[1]+a[2]*a[2]);for(D&q:a)q*=r/m;return a;};
while((int)x0.size()<N){D r=1/sqrt(pow(U(g),-2./3)-1);if(r>10)continue;D q,y;do{q=U(g);y=.1*U(g);}while(y>q*q*pow(1-q*q,3.5));x0.push_back(dir(r));v0.push_back(dir(q*sqrt(2.)*pow(1+r*r,-.25)));}
for(auto*z:{&x0,&v0}){V c{0,0,0};for(auto&p:*z)for(int a=0;a<3;a++)c[a]+=p[a]/N;for(auto&p:*z)for(int a=0;a<3;a++)p[a]-=c[a];}
auto energy=[&](const vector<V>&v,D&Q){D K=0,P=0;for(auto&p:v)K+=.5*(p[0]*p[0]+p[1]*p[1]+p[2]*p[2])/N;
#pragma omp parallel for reduction(+:P)
for(int i=0;i<N;i++)for(int j=0;j<i;j++){D r=EPS*EPS;for(int a=0;a<3;a++)r+=pow(X[i][a]-X[j][a],2);P-=1/sqrt(r)/N/N;}Q=K/fabs(P);return K+P;};
vector<vector<V>>ref;vector<V>f;D dt0=.02;int every=50;
vector<Mode>M={{"exact",0,0,0,0,0,dt0},{"exact nudged 1e-10",0,0,0,0,1e-10,dt0}};
for(int q=0;q<4;q++)M.push_back({"exact nudged 1e-6",0,0,0,0,1e-6,dt0,q});for(D b:{.5,.7,1.,1.5})M.push_back({"BH",1,b,0,0,0,dt0});
for(D b:{.5,.7})for(int q=0;q<4;q++)M.push_back({"dice",1,b,1,0,0,dt0,q});for(int q=0;q<2;q++)M.push_back({"dice frozen",1,.5,1,1,0,dt0,q});
for(D d:{.02,.01,.005})for(int q=0;q<2;q++)M.push_back({"sample",2,0,300,0,0,d,q});for(int q=0;q<2;q++)M.push_back({"sample frozen",2,0,300,1,0,dt0,q});for(int q=0;q<2;q++)M.push_back({"sample30",2,0,30,0,0,dt0,q});
string only=ac>3?av[3]:"";if(only.size())M.erase(remove_if(M.begin()+1,M.end(),[&](const Mode&m){return m.nm!=only;}),M.end());if(only=="gradient")M.clear();
vector<V>ex;X=x0;force(M[0],0,ex);
for(auto&m:M){X=x0;auto v=v0;W=0;
 if(m.nudge){X=x0;mt19937_64 h(9+m.seed);for(auto&p:X)for(D&q:p)q+=m.nudge*G(h);}
 {vector<V>z;auto keep=X;X=x0;force(m,0,z);D a=0,b=0;for(int i=0;i<N;i++)for(int c=0;c<3;c++){a+=pow(z[i][c]-ex[i][c],2);b+=pow(ex[i][c],2);}printf("== %s beta %.1f dt %.3f  work/force %.0f  force error %.1e\n",m.nm.c_str(),m.b,m.dt,(D)W/N,sqrt(a/b));X=keep;W=0;}
 D Q,E0=energy(v,Q);int ns=lround(TE/m.dt),ev=lround(1./m.dt);force(m,0,f);for(int s=0;s<=ns;s++){if(s%ev==0){int u=s/ev;if(&m==&M[0])ref.push_back(X);vector<D>d,r;V c{0,0,0};for(auto&p:X)for(int a=0;a<3;a++)c[a]+=p[a]/N;V md=c;for(int a=0;a<3;a++){vector<D>t;for(auto&p:X)t.push_back(p[a]);nth_element(t.begin(),t.begin()+N/2,t.end());md[a]=t[N/2];}
 for(int i=0;i<N;i++){D q=0,w=0;for(int a=0;a<3;a++){q+=pow(X[i][a]-ref[u][i][a],2);w+=pow(X[i][a]-md[a],2);}d.push_back(sqrt(q));r.push_back(sqrt(w));}sort(d.begin(),d.end());sort(r.begin(),r.end());
 if(u<=10?u%2==0:u%10==0)printf("t %3d dist %.1e  dE/E %+.2e  K/|W| %.3f r10 %.3f r50 %.3f r90 %.3f com %.1e\n",u,d[N/2],(energy(v,Q)-E0)/fabs(E0),Q,r[N/10],r[N/2],r[N*9/10],sqrt(c[0]*c[0]+c[1]*c[1]+c[2]*c[2]));}
 if(s==ns)break;for(int i=0;i<N;i++)for(int a=0;a<3;a++){v[i][a]+=.5*m.dt*f[i][a];X[i][a]+=m.dt*v[i][a];}force(m,s+1,f);for(int i=0;i<N;i++)for(int a=0;a<3;a++)v[i][a]+=.5*m.dt*f[i][a];}fflush(stdout);}
// How much does a nudge of the start change the halo as a whole? S = mean of exp(-r^2/2), a smooth measure of the mass inside about one scale radius.
if(only.size()&&only!="gradient")return 0;Mode E0m{"exact",0,0,0,0,0,dt0};vector<vector<V>>R;puts("== gradient: rms over 6 random nudges of 1e-10. star: median |dx|/nudge of one star; halo: |dS|/nudge; S itself");
vector<vector<D>>SS;for(int q=-1;q<6;q++){X=x0;auto v=v0;mt19937_64 h(100+q);if(q>=0)for(auto&p:X)for(D&z:p)z+=1e-10*G(h);force(E0m,0,f);SS.push_back({});vector<vector<V>>Y;for(int s=0;s<=3500;s++){if(s%250==0){D S=0;for(auto&p:X)S+=exp(-.5*(p[0]*p[0]+p[1]*p[1]+p[2]*p[2]))/N;SS.back().push_back(S);if(q<1)Y.push_back(X);}for(int i=0;i<N;i++)for(int a=0;a<3;a++){v[i][a]+=.5*dt0*f[i][a];X[i][a]+=dt0*v[i][a];}force(E0m,s,f);for(int i=0;i<N;i++)for(int a=0;a<3;a++)v[i][a]+=.5*dt0*f[i][a];}if(q<0)R=Y;if(q==0)for(size_t u=0;u<Y.size();u++){vector<D>d;for(int i=0;i<N;i++){D r=0;for(int a=0;a<3;a++)r+=pow(Y[u][i][a]-R[u][i][a],2);d.push_back(sqrt(r));}nth_element(d.begin(),d.begin()+N/2,d.end());printf("t %2zu star %.2e\n",5*u,d[N/2]/1e-10);}}
for(size_t u=0;u<SS[0].size();u++){D e=0;for(int q=1;q<7;q++)e+=pow((SS[q][u]-SS[0][u])/1e-10,2)/6;printf("t %2zu halo %.2e  S %.4f\n",5*u,sqrt(e),SS[0][u]);}}
