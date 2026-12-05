#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <fstream>
#include <limits>
#include <random>
#include <thread>
#include <vector>

constexpr int width = 324, height = 168, frames = 192;
constexpr double pi = 3.141592653589793, inf = std::numeric_limits<double>::infinity();

struct Vec {
    double x, y, z;
    Vec operator+(Vec b) const { return {x+b.x,y+b.y,z+b.z}; }
    Vec operator-(Vec b) const { return {x-b.x,y-b.y,z-b.z}; }
    Vec operator*(double s) const { return {x*s,y*s,z*s}; }
};
double dot(Vec a, Vec b) { return a.x*b.x+a.y*b.y+a.z*b.z; }
Vec cross(Vec a, Vec b) { return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x}; }
Vec unit(Vec a) { return a*(1/std::sqrt(dot(a,a))); }
double clamp(double v) { return std::clamp(v,0.,1.); }
double smooth(double v) { v=clamp(v); return v*v*(3-2*v); }
const Vec sun = unit({-.172,.117,1});

struct Ray { Vec o,d; };
struct Hit { double t=inf, tone=0; };
struct Leaf { Vec p, u, v, n; double a,b,shade; };
struct Crown { Vec p; double r; std::vector<Leaf> leaves; };
struct Limb { Vec a,b; double radius, tone; };
struct Triangle { Vec a,b,c; double tone; };
std::vector<Crown> crowns;
std::vector<Limb> limbs;
std::mt19937 rng(119765);
double rnd() { return std::generate_canonical<double,32>(rng); }

bool sphere(Ray ray, Vec p, double r) {
    Vec q=p-ray.o;
    double t=dot(q,ray.d);
    return (t>0 || dot(q,q)<r*r) && dot(q,q)-t*t<r*r;
}
// Lay out complementary crowns around the clearings, in a plane normal
// to the view. The crooked boundaries are shared by neighboring crowns.
constexpr std::array<Vec,15> crownCenters{{
    {-.31,.14,7.2},{.27,.145,8.4},{.025,-.325,6.8},
    {-.60,.47,7.7},{-.14,.52,8.7},{.50,.46,7.6},{.81,.20,8.3},
    {-.63,-.25,8.5},{-.47,-.61,7.4},{.50,-.40,8.1},
    {-.92,.11,9.1},{.97,-.37,9.3},{-.03,-.87,9.0},
    {.38,.82,9.1},{-.89,-.60,9.5}
}};

struct CrownGap { int owner; double distance; };
CrownGap crownGap(double x,double y) {
    double u=x+.036*std::sin(13*y+3*x)+.012*std::sin(49*y-22*x);
    double v=y+.029*std::sin(15*x-4*y)+.011*std::sin(39*x+28*y);
    double first=inf,second=inf;
    int owner=0, neighbor=0;
    for(int i=0;i<int(crownCenters.size());i++) {
        const auto& c=crownCenters[i];
        double d=(u-c.x)*(u-c.x)+(v-c.y)*(v-c.y)*.81;
        if(d<first) { second=first; neighbor=owner; first=d; owner=i; }
        else if(d<second) { second=d; neighbor=i; }
    }
    Vec gap=crownCenters[owner]-crownCenters[neighbor];
    return {owner,(second-first)/(2*std::hypot(gap.x,.81*gap.y))};
}
bool solarOpening(double x,double y) {
    double u=x-.028-.17*y;
    return u*u/(.070*.070)+y*y/(.104*.104)<1;
}
bool clearing(Vec p) {
    double x=p.x/p.z+.172,y=p.y/p.z-.117;
    return solarOpening(x,y) || crownGap(x,y).distance<.032;
}

void crownFoliage() {
    // Group leaves into irregular sprays within each region. Sprays near a
    // shared edge are clipped leaf by leaf, leaving readable sky channels.
    constexpr double pitch=.045;
    for(double y=-.94;y<.94;y+=pitch) for(double x=-1.23;x<1.23;x+=pitch) {
        double u=x+(rnd()-.5)*pitch*.95,v=y+(rnd()-.5)*pitch*.95;
        auto g=crownGap(u,v);
        if(g.distance<.002 || rnd()<.08) continue;
        auto c=crownCenters[g.owner];
        double depth=c.z+.32*std::sin(9*u+g.owner)+.21*std::cos(12*v)+rnd()*.41;
        Vec center{(u-.172)*depth,(v+.117)*depth,depth};
        Crown spray{center,.53,{}};
        const double value=.028+.014*(g.owner%4)+rnd()*.037;
        double size=.13+.10*rnd();
        for(int j=0;j<24;j++) {
            double a=rnd()*2*pi, r=std::sqrt(rnd())*.36;
            Vec p=center+Vec{std::cos(a)*r,std::sin(a)*r,(rnd()-.5)*.35};
            auto local=crownGap(p.x/p.z+.172,p.y/p.z-.117);
            if(local.owner!=g.owner || local.distance<.023+size*.30/depth ||
               solarOpening(p.x/p.z+.172,p.y/p.z-.117)) continue;
            Vec axis=unit({std::cos(a),std::sin(a),.30*(rnd()-.5)});
            Vec across=unit(cross(axis,{(rnd()-.5)*1.8,(rnd()-.5)*1.8,1}));
            spray.leaves.push_back({p,axis,across,cross(axis,across),
                size*(.60+rnd()*.62),size*(.27+rnd()*.20),value+rnd()*rnd()*.17});
        }
        if(!spray.leaves.empty()) crowns.push_back(std::move(spray));
    }
}

void branch(Vec a, Vec b, double radius, int depth, double shade) {
    limbs.push_back({a,b,radius,shade});
    Vec d=b-a;
    double heading=std::atan2(d.y,d.x);
    if(depth==0) return;
    double length=std::hypot(d.x,d.y);
    for(int i=0;i<3;i++) {
        double sign=i==0 ? 0 : i==1 ? -1 : 1;
        double angle=heading+sign*(.33+rnd()*.89)+(rnd()-.5)*.27;
        double l=length*(.46+rnd()*.37);
        Vec root=a+d*(i==0 ? 1 : .52+rnd()*.38);
        branch(root,root+Vec{l*std::cos(angle),l*std::sin(angle),.10+rnd()*.64},
            radius*(i==0 ? .57 : .36),depth-1,shade+.015);
    }
}
void forest() {
    // A small number of emergent trunks frame the roof from below.
    branch({-6.5,-3.7,3.5},{-3.78,-2.05,5.6},.41,2,.013);
    branch({-5.7,3.8,4.2},{-3.42,2.48,6.3},.38,2,.016);
    branch({6.7,3.8,3.6},{4.12,2.61,5.2},.51,2,.014);
    branch({6.8,-4.5,4.2},{3.84,-2.72,5.9},.46,2,.012);
    branch({-3.1,5.8,6.3},{-1.78,4.18,8.2},.29,2,.027);
    branch({7.9,1.2,7.4},{5.48,.44,9.1},.34,2,.044);
    branch({-8.3,.2,7.2},{-5.71,-.32,9.5},.32,2,.039);
    crownFoliage();
}

Hit traceForest(Ray ray, double wind) {
    Hit hit;
    for(const auto& limb:limbs) {
        Vec a=limb.a, b=limb.b;
        a.x+=wind*.013*a.z; b.x+=wind*.018*b.z;
        Vec ab=b-a, w=ray.o-a;
        double m=dot(ab,ab), v=dot(ray.d,ab), q=dot(ab,w), k=dot(ray.d,w);
        double s=clamp((q-v*k)/std::max(1e-8,m-v*v));
        Vec axis=a+ab*s, offset=axis-ray.o;
        double t=dot(offset,ray.d);
        if(t<=0 || t>hit.t+limb.radius) continue;
        Vec n=ray.o+ray.d*t-axis;
        double r=limb.radius*(1-.45*s), d2=dot(n,n);
        if(d2>=r*r) continue;
        double entry=std::sqrt(r*r-d2);
        if(t-entry>=hit.t || clearing(ray.o+ray.d*(t-entry))) continue;
        n=(n-ray.d*entry)*(1/r);
        double edge=std::pow(std::abs(dot(n,ray.d)),.35);
        double bark=.58+.42*std::sin(117*n.x+14*std::sin(s*8)+25*n.y);
        hit={t-entry,limb.tone+.11*std::max(0.,dot(n,unit({-.8,.45,-.08})))*bark+.075*(1-edge)};
    }
    for(const auto& crown:crowns) {
        Vec drift{wind*crown.p.z*.021,std::sin(wind+crown.p.x)*.044,0};
        if(!sphere(ray,crown.p+drift,crown.r)) continue;
        for(const auto& l:crown.leaves) {
            double denom=dot(ray.d,l.n);
            if(std::abs(denom)<.001) continue;
            Vec center=l.p+drift;
            double t=dot(center-ray.o,l.n)/denom;
            if(t<=0 || t>=hit.t) continue;
            Vec d=ray.o+ray.d*t-center;
            double x=dot(d,l.u)/l.a,y=dot(d,l.v)/l.b;
            double silhouette=x*x+std::abs(y)*(.80+.32*std::sin(18*x));
            if(silhouette>=1) continue;
            double vein=std::exp(-std::abs(y)*22);
            double rim=smooth((silhouette-.79)*6);
            hit={t,l.shade+.072*vein+.09*rim};
        }
    }
    return hit;
}

void triangle(Ray ray, const Triangle& f, Hit& hit) {
    Vec u=f.b-f.a,v=f.c-f.a,p=cross(ray.d,v),w=ray.o-f.a;
    double q=dot(u,p);
    if(std::abs(q)<1e-8) return;
    double a=dot(w,p)/q;
    if(a<0 || a>1) return;
    Vec n=cross(w,u);
    double b=dot(ray.d,n)/q;
    if(b<0 || a+b>1) return;
    double t=dot(v,n)/q;
    if(t>0 && t<hit.t) hit={t,f.tone};
}

struct Bird { Vec center; double radius; std::vector<Triangle> mesh; };
Bird pose(double phase) {
    Bird bird{{2.72-phase*7.6,1.23-phase*2.05,3.25+.63*std::pow(phase-.3,2)},1.30,{}};
    double time=phase*8, bank=.32*std::sin(phase*6+.9);
    double recovery=std::exp(-std::pow((phase-.65)/.09,2));
    double beat=.42*std::sin(time*6.2)*recovery;
    auto world=[&](Vec p) {
        p={p.x,p.y*std::cos(bank)-p.z*std::sin(bank),p.y*std::sin(bank)+p.z*std::cos(bank)};
        constexpr double heading=.215;
        return bird.center+Vec{-p.x*std::cos(heading)+p.y*std::sin(heading),
            -p.x*std::sin(heading)-p.y*std::cos(heading),p.z};
    };
    auto face=[&](Vec a,Vec b,Vec c,double tone) {
        bird.mesh.push_back({world(a),world(b),world(c),tone});
    };
    auto quad=[&](Vec a,Vec b,Vec c,Vec d,double tone) {
        face(a,b,c,tone); face(a,c,d,tone*.85);
    };
    auto body=[&](Vec p,double length,double span,double depth,double shade) {
        Vec nose=p+Vec{length,0,0}, tail=p-Vec{length,0,0};
        for(int i=0;i<10;i++) {
            double a=i*2*pi/10,b=(i+1)*2*pi/10;
            Vec u=p+Vec{0,span*std::cos(a),depth*std::sin(a)};
            Vec v=p+Vec{0,span*std::cos(b),depth*std::sin(b)};
            double color=shade+.08*std::pow(std::max(0.,std::cos((a+b)/2+.65)),3);
            face(nose,u,v,color); face(tail,v,u,color*.87);
        }
    };
    body({-.03,0,0},.33,.102,.084,.024);
    body({.245,0,.012},.105,.060,.059,.030);
    face({.32,-.027,0},{.405,0,.014},{.32,.027,.025},.066);
    quad({-.23,-.041,0},{-.53,-.126,.022},{-.45,0,.038},{-.53,.126,.019},.027);
    for(double side:{-1.,1.}) {
        auto wing=[&](double x,double y,double z=0.) {
            double flex=beat*y+.12*y*y+(y>.55 ? .12*(y-.55)*std::sin(time*8.1+.7) : 0.);
            return Vec{x,y*side,z+flex};
        };
        quad(wing(.11,.03),wing(.119,.36),wing(-.051,.67),wing(-.225,.43),.047);
        quad(wing(.11,.03),wing(-.225,.43),wing(-.27,.19),wing(-.22,.03),.036);
        for(int i=0;i<12;i++) {
            double f=i/11., y=.13+.60*f;
            double base=-.09+.02*std::sin(f*pi)-.07*f;
            double rootWidth=.06-.028*f;
            double span=.052+.33*std::pow(f,1.76);
            double tip=base-.17-.095*std::sin(f*pi);
            Vec a=wing(base,y-rootWidth,-.005),b=wing(base+.058,y+rootWidth,.012);
            Vec c=wing(tip,y+span,.016),d=wing(tip-.02,y+span-.03,.004);
            quad(a,b,c,d,.032+.025*(i%3)/2);
            quad(wing(base+.028,y+.023,-.017),wing(base+.003,y+.036,-.017),
                 wing(tip+.024,y+span-.016,.007),wing(tip+.039,y+span-.014,.005),.125);
        }
    }
    return bird;
}

Hit traceBird(Ray r,const Bird& bird) {
    Hit hit;
    if(sphere(r,bird.center,bird.radius)) for(const auto& f:bird.mesh) triangle(r,f,hit);
    return hit;
}

unsigned hash(unsigned n) {
    n=(n^(n>>16))*0x45d9f3bU; n=(n^(n>>16))*0x45d9f3bU;
    return n^(n>>16);
}
// Orthographic visibility seen from the sun. For this shot the scattering
// volume is below the crowns, so one map can serve every depth in the march.
constexpr int mapSize=176, windBands=13;
constexpr double mapExtent=2.45;
using ShadowMap=std::array<float,mapSize*mapSize>;
std::vector<ShadowMap> shadows(windBands);

double windValue(int band) { return -1.45+2.9*band/(windBands-1); }
void bakeShadow(int band) {
    for(int y=0;y<mapSize;y++) for(int x=0;x<mapSize;x++) {
        Vec origin{(2.*(x+.5)/mapSize-1)*mapExtent,(2.*(y+.5)/mapSize-1)*mapExtent,0};
        // Leaves pass a little light. Thick trunks and whole crowns block it.
        auto object=traceForest({origin,sun},windValue(band));
        shadows[band][y*mapSize+x]=!std::isfinite(object.t) ? 1.f
             : float(.007+.070*smooth((object.tone-.045)/.33));
    }
}
double shadowAt(Vec p, double wind) {
    double x=((p.x-p.z*sun.x/sun.z)/mapExtent+1)*.5*mapSize-.5;
    double y=((p.y-p.z*sun.y/sun.z)/mapExtent+1)*.5*mapSize-.5;
    if(x<0 || y<0 || x>=mapSize-1 || y>=mapSize-1) return .065;
    int ix=int(x),iy=int(y);
    double fx=x-ix,fy=y-iy;
    double u=clamp((wind+1.45)/2.9)*(windBands-1);
    int low=std::min(windBands-2,int(u));
    auto sample=[&](const ShadowMap& map) {
        int i=iy*mapSize+ix;
        return (1-fy)*((1-fx)*map[i]+fx*map[i+1])
             + fy*((1-fx)*map[i+mapSize]+fx*map[i+mapSize+1]);
    };
    return sample(shadows[low])*(1-(u-low))+sample(shadows[low+1])*(u-low);
}

void render(int frame, std::vector<unsigned char>& pixels) {
    double phase=double(frame)/frames, angle=phase*2*pi;
    Vec eye{.29*std::sin(angle-.7),.13*std::cos(angle-.7),.08*std::sin(angle)};
    Vec forward=unit({-.025+.052*std::sin(angle+.6),.026*std::cos(angle+.5),1});
    Vec right=unit(cross({0,1,0},forward)), up=cross(forward,right);
    const Bird bird=pose(phase);
    const double wind=std::sin(angle*3+.35)+.37*std::sin(angle*7+.8);
    double transmission=0;
    for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++) {
        Vec d=unit(sun+Vec{i*.0037,j*.0037,0});
        if(!std::isfinite(traceBird({eye,d},bird).t)) transmission+=.04*shadowAt(eye+d*1.55,wind);
    }

    std::vector<float> exposure(width*height);
    for(int y=0;y<height;y++) for(int x=0;x<width;x++) {
        double u=(x+.5-width*.5)*(.84/124), v=(.5-(y+.5)/height)*1.32;
        Ray r{eye,unit(forward+right*u+up*v)};
        Hit object=traceForest(r,wind), wing=traceBird(r,bird);
        bool onBird=wing.t<object.t;
        if(onBird) object=wing;
        double distance=std::sqrt(dot(r.d-sun,r.d-sun));
        double lobe=std::exp(-distance*distance*10);
        double rim=std::pow(clamp(1-.29*u*u-.46*v*v),1.65);
        double base=std::isfinite(object.t)
            ? (onBird ? object.tone*.89+.009+.020*lobe : object.tone*.92)
                +.021*lobe*smooth((object.t-4)/7)
            : .22+.23*lobe;
        if(!onBird && std::isfinite(object.t)) {
            Vec point=eye+r.d*std::max(0.,object.t-.24);
            base+=.16*shadowAt(point,wind)*lobe*(.18+object.tone);
        }
        double glow=0, atten=1;
        constexpr int steps=12;
        double interval=std::min(4.5,object.t)/steps;
        if(distance<.81) {
            for(int i=0;i<steps;i++) {
                double z=(i+.48)*interval;
                Vec p=eye+r.d*z;
                double mist=.078+.035*std::sin(1.8*p.x-1.2*p.y+.72*p.z+
                    .28*std::sin(angle+p.y*2));
                double blocked=1-std::exp(-mist*interval);
                double direct=shadowAt(p,wind);
                // Keep the shadow in place, with some fill from light scattered
                // into it from the surrounding sky and mist.
                if(direct>.01 && std::isfinite(traceBird({p,sun},bird).t)) direct*=.34;
                glow+=atten*blocked*(.027+direct*lobe*1.16);
                atten*=1-blocked;
            }
        }
        double disk=(!std::isfinite(object.t) && distance<.026)
            ? 1.23*smooth((.026-distance)/.009) : 0;
        double flare=transmission*(.24*std::exp(-distance*distance*62)
                                   +.64*std::exp(-distance*distance*625));
        double light=(base*atten+glow+disk+flare)*rim;
        // A gentle highlight shoulder retains structure alongside white sunlight.
        exposure[y*width+x]=float(clamp(1-std::exp(-2.05*std::max(0.,light-.019))));
    }

    for(int y=0;y<height;y++) for(int x=0;x<width;x++) {
        int i=y*width+x;
        double noise=(hash(unsigned(y*width+x))&65535)/65535.-.5;
        double light=clamp(exposure[i]+.030*noise);
        double dx=exposure[y*width+std::min(x+1,width-1)]-exposure[y*width+std::max(x-1,0)];
        double dy=exposure[std::min(y+1,height-1)*width+x]-exposure[std::max(y-1,0)*width+x];
        int contour=0;
        if(light>.10 && light<.73 && std::hypot(dx,dy)>.12) contour=dx*dy>0 ? 1 : 2;
        else if(light>.14 && light<.37 && noise>.10 && (x+2*y)%7==0) contour=1+(x+y)%2;
        pixels[size_t(frame)*width*height+i]=static_cast<unsigned char>(
            std::min(31,int(light*32)) | (contour<<5));
    }
}

int main(int argc,char** argv) {
    if(argc!=2) return 2;
    forest();
    std::vector<unsigned char> pixels(size_t(width)*height*frames);
    std::atomic<int> next{0};
    std::vector<std::thread> workers;
    const unsigned threads=std::clamp(std::thread::hardware_concurrency(),1u,8u);
    for(unsigned i=0;i<threads;i++) workers.emplace_back([&] {
        for(int b=next++;b<windBands;b=next++) bakeShadow(b);
    });
    for(auto& worker:workers) worker.join();
    workers.clear();
    next=0;
    for(unsigned i=0;i<threads;i++) workers.emplace_back([&] {
        for(int f=next++;f<frames;f=next++) render(f,pixels);
    });
    for(auto& worker:workers) worker.join();
    std::ofstream out(argv[1],std::ios::binary);
    out.write(reinterpret_cast<const char*>(pixels.data()),pixels.size());
    return !out;
}
