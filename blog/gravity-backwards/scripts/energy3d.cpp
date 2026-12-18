// Total energy of N clustered particles in 3D: Barnes-Hut against stochastic Barnes-Hut (the estimator of web/blog/js/tree2d.js, octree).
// Numbers of the blog's "As an energy meter it wins". CPU only:  g++ -O3 -fopenmp -o energy3d energy3d.cpp && ./energy3d > out/energy3d.log
// Work: kernel evaluations per particle. SBH errors: rms over 12 draws. Four random scenes per size.
#include <bits/stdc++.h>
#include <omp.h>
using namespace std; typedef double D; const D E2=1e-3*1e-3; D RS; int KER;
inline D kern(D x,D y,D z){D r=sqrt(x*x+y*y+z*z+E2);return KER?erfc(r/(2*RS))/r:1/r;}
struct Nd{D c[3],x0[3],s;int n,nk,k[8];vector<int>idx;bool leaf;};vector<Nd>T;vector<array<D,3>>X;
int build(vector<int>id,array<D,3>o,D s,int d){int me=T.size();T.push_back({});Nd nd;for(int a=0;a<3;a++){nd.c[a]=0;nd.x0[a]=o[a];for(int i:id)nd.c[a]+=X[i][a];nd.c[a]/=id.size();}nd.s=s;nd.n=id.size();nd.nk=0;nd.leaf=id.size()<=1||d>=20;if(nd.leaf)nd.idx=id;else{vector<int>b[8];for(int i:id){int c=0;for(int a=0;a<3;a++)if(X[i][a]>=o[a]+s/2)c|=1<<a;b[c].push_back(i);}for(int c=0;c<8;c++)if(b[c].size()){array<D,3>p=o;for(int a=0;a<3;a++)if(c>>a&1)p[a]+=s/2;nd.k[nd.nk++]=build(b[c],p,s/2,d+1);}}T[me]=nd;return me;}
D rat(const Nd&a,const array<D,3>&t){D r=0;for(int i=0;i<3;i++)r+=(a.c[i]-t[i])*(a.c[i]-t[i]);return sqrt(r)/(a.s*sqrt(3.));}
bool ins(const Nd&a,const array<D,3>&t){for(int i=0;i<3;i++)if(t[i]<a.x0[i]||t[i]>=a.x0[i]+a.s)return 0;return 1;}
D F(const Nd&a,int i,long&w){auto&t=X[i];if(a.leaf){D o=0;for(int j:a.idx)if(j!=i)o+=kern(X[j][0]-t[0],X[j][1]-t[1],X[j][2]-t[2]);w+=a.idx.size();return o;}w++;return a.n*kern(a.c[0]-t[0],a.c[1]-t[1],a.c[2]-t[2]);}
D eval(int i,D b,int S,mt19937_64&g,long&w){uniform_real_distribution<D>U;auto&t=X[i];D o=0;vector<int>st{0};while(st.size()){int k=st.back();st.pop_back();Nd&a=T[k];if(!(a.leaf||(!ins(a,t)&&rat(a,t)>=b))){for(int c=0;c<a.nk;c++)st.push_back(a.k[c]);continue;}o+=F(a,i,w);if(!a.leaf)for(int s=0;s<S;s++){int q=k;D P=1;while(!T[q].leaf){Nd&A=T[q];int p=U(g)*A.n,c=0,ac=0;for(;c<A.nk-1;c++){ac+=T[A.k[c]].n;if(p<ac)break;}Nd&K=T[A.k[c]];D pr=min(1.,max(1.,rat(A,t))/max(1e-9,rat(K,t)))*.999;if(U(g)>pr)break;P*=pr;D d=0;for(int e=0;e<A.nk;e++)d+=F(T[A.k[e]],i,w);d-=F(A,i,w);o+=d/(P*S);P*=(D)K.n/A.n;q=A.k[c];}}}return o;}
int main(){for(int sc:{5,6,7,8})for(int N:{2000,16000}){mt19937_64 g(sc);normal_distribution<D>G;uniform_real_distribution<D>U;X.clear();T.clear();vector<array<D,4>>h;for(int i=0;i<14;i++)h.push_back({.15+.7*U(g),.15+.7*U(g),.15+.7*U(g),.01+.03*U(g)});while((int)X.size()<N){array<D,3>p;if(U(g)<.35)p={U(g),U(g),U(g)};else{auto&q=h[g()%14];D r=q[3]*pow(U(g),1.)*2;D a=G(g),b=G(g),c=G(g),m=sqrt(a*a+b*b+c*c);p={q[0]+r*a/m,q[1]+r*b/m,q[2]+r*c/m};}if(*min_element(p.begin(),p.end())>=0&&*max_element(p.begin(),p.end())<1)X.push_back(p);}
vector<int>id(N);iota(id.begin(),id.end(),0);build(id,{0,0,0},1,0);
for(KER=0;KER<2;KER++){RS=.04;vector<D>ex(N);
#pragma omp parallel for
for(int i=0;i<N;i++){D o=0;for(int j=0;j<N;j++)if(j!=i)o+=kern(X[j][0]-X[i][0],X[j][1]-X[i][1],X[j][2]-X[i][2]);ex[i]=o;}D tot=0,nr=0;for(D e:ex){tot+=e;nr+=e*e;}
printf("== scene %d N %d kernel %s\n",sc,N,KER?"erfc(r/2rs)/r":"1/r");vector<pair<D,D>>bh;
auto run=[&](D b,int S,int R){D es=0,ep=0,W=0;for(int r=0;r<R;r++){D s=0,e=0;long w=0;
#pragma omp parallel for reduction(+:s,e,w) schedule(dynamic,64)
for(int i=0;i<N;i++){mt19937_64 q(1000003ull*r+i);long ww=0;D o=eval(i,b,S,q,ww);s+=o;e+=(o-ex[i])*(o-ex[i]);w+=ww;}es+=pow(s/tot-1,2);ep+=e/nr;W+=w;}printf("%s b%.1f work %7.0f  total err %.1e  per-particle err %.1e",S?"SBH":"BH ",b,W/R/N,sqrt(es/R),sqrt(ep/R));return make_pair(W/R/N,sqrt(es/R));};
for(D b:{.5,.6,.7,.85,1.,1.2,1.4,1.7,2.,2.4,2.8,3.4,4.,4.8,5.6}){bh.push_back(run(b,0,1));puts("");}
for(D b:{.5,.7,1.,1.4,2.}){auto q=run(b,1,12);D m=1e9;for(auto&z:bh)if(z.second<=q.second)m=min(m,z.first);printf("  | BH needs %.0f, ratio %.2f\n",m<1e9?m:-1,m<1e9?q.first/m:-1);}}}}
