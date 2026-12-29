/* Koi pond hero — sunlit garden pond.
   #pond-water: WebGL clear water over a pebble floor, caustics, glints, ripples.
   #pond-life : 2D koi, lotus leaves + blooms, petals, stone rim, greenery, willow. */
(function(){
  var section=document.getElementById("pond");
  if(!section) return;
  var glc=document.getElementById("pond-water");
  var cv=document.getElementById("pond-life");
  var ctx=cv.getContext("2d");
  var reduce=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;

  var TAU=Math.PI*2,W=0,H=0,DPR=1,GDPR=1,U=1,small=false;
  var now=0,lastTs=0,running=false,paused=reduce,inView=true,tabOn=true;
  var koi=[],leaves=[],blooms=[],petals=[],foods=[],ripples=[],flora=null,willow=null;
  var bg=false,calm=0,calmKoi=[],lanes=null,PAIR=null,PC={x:0,y:0,a:1,b:1},MAXR=10,Z={x0:0,y0:0,x1:0,y1:0},intro=null;

  function rand(a,b){return a+Math.random()*(b-a)}
  function seeded(s){return function(){s|=0;s=s+0x6D2B79F5|0;var t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
  function angDiff(a,b){var d=a-b;while(d>Math.PI)d-=TAU;while(d<-Math.PI)d+=TAU;return d}
  function clamp(v,a,b){return v<a?a:v>b?b:v}

  /* ---------- pond shape (rounded, slightly wobbly) ---------- */
  function edgeR(t){
    var c=Math.abs(Math.cos(t))/PC.a,s=Math.abs(Math.sin(t))/PC.b,N=small||H<=500?8:4.6;
    return Math.pow(Math.pow(c,N)+Math.pow(s,N),-1/N)*(1+.03*Math.sin(3*t+1.3)+.022*Math.sin(5*t+.4)+.012*Math.sin(11*t+2));
  }
  function edgeGap(x,y){var dx=x-PC.x,dy=y-PC.y;return edgeR(Math.atan2(dy,dx))-Math.hypot(dx,dy)} // >0 inside
  function setGeom(){
    var low=H<=500,mx=small?4:low?14:clamp(W*.04,36,70),top=small?60:low?58:66,bot=small?14:low?8:46;   // phones: rim close to the screen edge, so the text stays on the water
    var ext=bg?Math.max(500,H*.6):0;PC.x=W/2;PC.y=(top+H-bot+ext)/2;PC.a=W/2-mx;PC.b=(H-bot+ext-top)/2;
  }
  function isCase(){var pg=document.body.getAttribute("data-page");return pg==="geospatial"||pg==="neuroimaging"||pg==="pgplanning"}   // case studies: calm water, no koi
  function calmLevel(){var pg=document.body.getAttribute("data-page");return pg==="work"||isCase()?1:pg==="about"?2:0}
  function isBg(){var pg=document.body.getAttribute("data-page");return pg==="work"||pg==="about"||isCase()}
  function setZone(){
    if(bg){var sr=section.getBoundingClientRect(),x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;   // deep water follows the text as you scroll
      document.querySelectorAll(".view.on [data-deep]").forEach(function(el){var r=el.getBoundingClientRect();if(r.bottom<-80||r.top>sr.height+80||!r.width)return;
        x0=Math.min(x0,r.left);y0=Math.min(y0,r.top);x1=Math.max(x1,r.right);y1=Math.max(y1,r.bottom)});
      Z=x1>x0?{x0:x0-sr.left-40,y0:y0-sr.top-40,x1:x1-sr.left+40,y1:y1-sr.top+40}:{x0:0,y0:0,x1:0,y1:0};return}
intro=section.querySelector(".pond-intro:not([hidden])");if(!intro){Z={x0:0,y0:0,x1:0,y1:0};return}var s=section.getBoundingClientRect(),r=intro.getBoundingClientRect(),p=40;
    Z={x0:r.left-s.left-p,y0:r.top-s.top-p,x1:r.right-s.left+p,y1:r.bottom-s.top+p}}
  function zoneGap(x,y){var nx=clamp(x,Z.x0,Z.x1),ny=clamp(y,Z.y0,Z.y1);if(nx===x&&ny===y)return-Math.min(x-Z.x0,Z.x1-x,y-Z.y0,Z.y1-y);return Math.hypot(x-nx,y-ny)}
  function zoneAway(x,y){var nx=clamp(x,Z.x0,Z.x1),ny=clamp(y,Z.y0,Z.y1);if(nx===x&&ny===y)return Math.atan2(y-(Z.y0+Z.y1)/2,x-(Z.x0+Z.x1)/2);return Math.atan2(y-ny,x-nx)}
  // direction from a point to the middle of the open water beside the text (above it on phones, to its right on desktop);
  // used to steer koi away from the text without sending them into the rim
  function openWater(x,y){var tx=small?PC.x:(Z.x1+PC.x+PC.a)/2,ty=small?(PC.y-PC.b+Z.y0)/2:PC.y;return Math.atan2(ty-y,tx-x)}
  function pondPath(c,grow){c.beginPath();for(var i=0;i<=200;i++){var t=i/200*TAU,r=edgeR(t)+grow;c.lineTo(PC.x+Math.cos(t)*r,PC.y+Math.sin(t)*r)}c.closePath()}

  /* ---------- water (WebGL) ---------- */
  var gl=null,uR,uT,uP,uD,uG,uZ,uF,uC,rbuf=new Float32Array(MAXR*4);
  var FS=[
    "precision highp float;",
    "uniform vec2 R;uniform float T;uniform float D;uniform vec4 P[10];uniform vec4 G;uniform vec4 Z;uniform vec2 F;uniform float C;",
    "#define TAU 6.28318530718",
    "float caus(vec2 p,float t){p=mod(p*TAU,TAU)-250.;vec2 i=p;float c=1.,k=.005;",
    " for(int n=0;n<5;n++){float tt=t*(1.-(3.5/float(n+1)));i=p+vec2(cos(tt-i.x)+sin(tt+i.y),sin(tt-i.y)+cos(tt+i.x));",
    "  c+=1./length(vec2(p.x/(sin(i.x+tt)/k),p.y/(cos(i.y+tt)/k)));}",
    " c/=5.;c=1.17-pow(c,1.4);return pow(abs(c),8.);}",
    "float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}",
    "vec2 h2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}",
    "float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}",
    "vec3 voro(vec2 p){vec2 i=floor(p),f=fract(p);float d1=8.,d2=8.;vec2 id=i;",
    " for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y));vec2 r=g+.15+.7*h2(i+g)-f;float d=dot(r,r);",
    "  if(d<d1){d2=d1;d1=d;id=i+g;}else if(d<d2){d2=d;}}",
    " return vec3(sqrt(d1),sqrt(d2)-sqrt(d1),h(id));}",
    "void main(){",
    " vec2 fc=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y);vec2 px=fc/D;vec2 uv=fc/R;",
    " vec2 disp=vec2(0.);float ring=0.;",
    " for(int k=0;k<10;k++){vec4 r=P[k];if(r.w<=0.)continue;float age=T-r.z;if(age<0.||age>4.)continue;",
    "  vec2 d=px-r.xy;float dist=length(d)+.001;float x=(dist-age*150.)/(14.+age*12.);",
    "  float w=sin(x*3.1416)*exp(-x*x)*exp(-age*1.15)*r.w;disp+=d/dist*w*7.;ring+=w;}",
    " vec2 wob=vec2(sin(px.y*.045+T*1.3)+sin(px.x*.031-T*.9),cos(px.x*.04+T*1.1)+sin(px.y*.027+T*.7))*1.5;",
    " vec2 fp=px+disp*1.5+wob;",
    " vec3 v=voro(fp/42.);vec3 v2=voro(fp/14.+7.);",
    " float gap=smoothstep(.0,.22,v.y);float dome=1.-v.x*.35;",
    " vec3 sc=mix(vec3(.86,.80,.66),vec3(.62,.66,.58),v.z);sc=mix(sc,vec3(.74,.62,.52),step(.82,fract(v.z*7.))*.6);",
    " vec3 fl=sc*dome*mix(.78,1.,gap);fl*=mix(.88,1.04,v2.z)*mix(.93,1.,smoothstep(0.,.12,v2.y));float pat=nz(fp/170.)*.6+nz(fp/60.)*.4;fl*=mix(.62,1.08,smoothstep(.25,.75,pat));",
    " vec2 q=(px-G.xy)/G.zw;float depth=smoothstep(.15,1.,length(q*vec2(1.,.92)));",
    " vec3 shallow=vec3(.36,.80,.74),deep=vec3(.04,.30,.34);",
    " vec3 water=mix(shallow,deep,depth*.9);",
    " vec3 col=mix(water,fl*water*1.9,mix(.5,.16,depth));",
    " vec2 cq=fp/280.;float cs=caus(cq,T*.28)*.6+caus(cq*1.6+vec2(3.1,1.7),T*.31)*.4;",
    " col+=vec3(1.,.96,.80)*cs*(.62-depth*.4);",
    " vec2 su=uv-vec2(.82,.05);su.x*=R.x/R.y;col+=vec3(1.,.9,.62)*exp(-dot(su,su)*2.2)*.16;",
    " float gl1=caus(px/120.+vec2(T*.015,0.),T*.55);col+=vec3(1.)*smoothstep(.5,.95,gl1)*.34*(1.-depth*.6);",
    " col+=vec3(.9,1.,1.)*ring*.12;",
    " float zm=0.;if(Z.z>Z.x){float t;",
    "  if(F.y>1.5){vec2 zc=(Z.xy+Z.zw)*.5,zh=(Z.zw-Z.xy)*.5;vec2 dq=abs(px-zc)-zh+80.;float sd=length(max(dq,0.))+min(max(dq.x,dq.y),0.)-80.;t=(sd+20.+(nz(px/130.+vec2(T*.04,0.))-.5)*36.)/F.x;}",
    "  else if(F.y<.5){float x0=Z.z-20.,x1=Z.z+F.x;t=(px.x+(nz(vec2(px.y/160.,T*.05))-.5)*40.-x0)/(x1-x0);}",
    "  else{float y0=Z.y+20.,y1=Z.y-F.x;t=(y0-px.y+(nz(vec2(px.x/160.,T*.05))-.5)*30.)/(y0-y1);}",
    "  t=clamp(t,0.,1.);zm=1.-t*t*t*(t*(t*6.-15.)+10.);}",
    " vec3 dc=mix(vec3(.03,.19,.20),vec3(.05,.25,.25),uv.y)*mix(.85,1.15,fl.r)+vec3(.5,.85,.8)*cs*.13+vec3(.7,1.,1.)*ring*.05;",
    " col=mix(col,dc,zm*.93);",
    " if(C>.5){float k=0.;vec3 a=mix(vec3(.05,.24,.25),vec3(.035,.18,.19),k),b=mix(vec3(.03,.17,.18),vec3(.02,.12,.13),k);",
    "  vec3 cw=mix(a,b,uv.y);vec2 sl=uv-vec2(.85,-.05);sl.x*=R.x/R.y;cw+=vec3(.25,.45,.42)*exp(-dot(sl,sl)*3.)*mix(.10,.05,k);",
    "  cw+=vec3(.75,.95,.9)*cs*mix(.075,.045,k)+vec3(.8,1.,1.)*ring*.05;col=cw;}",
    " gl_FragColor=vec4(clamp(col,0.,1.),1.);}"
  ].join("\n");

  function initGL(){
    try{gl=glc.getContext("webgl",{antialias:false,alpha:false})}catch(e){gl=null}
    if(!gl){section.classList.add("no-gl");return}
    function sh(type,src){var s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){console.warn(gl.getShaderInfoLog(s));return null}return s}
    var vs=sh(gl.VERTEX_SHADER,"attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}"),fs=sh(gl.FRAGMENT_SHADER,FS);
    if(!vs||!fs){gl=null;section.classList.add("no-gl");return}
    var pr=gl.createProgram();gl.attachShader(pr,vs);gl.attachShader(pr,fs);gl.linkProgram(pr);gl.useProgram(pr);
    var b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    var loc=gl.getAttribLocation(pr,"p");gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    uR=gl.getUniformLocation(pr,"R");uT=gl.getUniformLocation(pr,"T");uP=gl.getUniformLocation(pr,"P");uD=gl.getUniformLocation(pr,"D");uG=gl.getUniformLocation(pr,"G");uZ=gl.getUniformLocation(pr,"Z");uF=gl.getUniformLocation(pr,"F");uC=gl.getUniformLocation(pr,"C");
  }
  function drawWater(){
    if(!gl)return;rbuf.fill(0);
    for(var i=0;i<ripples.length;i++){var r=ripples[i];rbuf[i*4]=r.x;rbuf[i*4+1]=r.y;rbuf[i*4+2]=r.t;rbuf[i*4+3]=r.s}
    gl.viewport(0,0,glc.width,glc.height);
    gl.uniform2f(uR,glc.width,glc.height);gl.uniform1f(uT,now);gl.uniform1f(uD,GDPR);gl.uniform4fv(uP,rbuf);gl.uniform4f(uG,PC.x,PC.y,PC.a,PC.b);gl.uniform4f(uZ,Z.x0,Z.y0,Z.x1,Z.y1);gl.uniform2f(uF,bg?230.:fadeLen(),bg?2:(small?1:0));gl.uniform1f(uC,calm);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }
  function ripple(x,y,s){ripples.push({x:x,y:y,t:now,s:s});
    if(ripples.length>MAXR){var w=0,m=1e9;for(var i=0;i<ripples.length-1;i++){var q=ripples[i],v=q.s*Math.exp((q.t-now)*1.15);if(v<m){m=v;w=i}}ripples.splice(w,1)}}   // drop the faintest, so a big splash isn't wiped by small ones

  /* ---------- koi ---------- */
  var FIN_W="rgba(255,250,244,.5)",FIN_O="rgba(255,196,150,.5)";
  var SKINS=[
    {base:"#fffaf3",fin:FIN_W,spots:["#ec5a28"],n:[2,4]},                // kohaku
    {base:"#f37a2e",fin:FIN_O,spots:["#fff4e6"],n:[1,2],long:true},     // orange butterfly
    {base:"#fffaf3",fin:FIN_W,spots:["#ec5a28","#e8452a"],n:[3,5]},          // red & white (no black patch)
    {base:"#f5f0e6",fin:FIN_W,spots:[],n:[0,0],long:true},              // platinum
    {base:"#fffaf3",fin:FIN_W,spots:["#ec5a28"],n:[2,3]},                // kohaku
    {base:"#f4a531",fin:"rgba(255,220,150,.5)",spots:[],n:[0,0]},       // yamabuki
    {base:"#fffaf3",fin:FIN_W,spots:[],n:[0,0],tancho:true},             // tancho
    {base:"#ef6a2a",fin:FIN_O,spots:["#fff4e6"],n:[0,2]}                 // orange
  ];
  var GOLD=[                                                            // golden ogon koi, used on the About page
    {base:"#f2b63e",fin:"rgba(255,226,150,.55)",spots:[],n:[0,0],long:true},
    {base:"#e8a52e",fin:"rgba(255,220,140,.5)",spots:["#ffe2a0"],n:[1,2]}
  ];
  function prof(t){return t<.2?.62+.38*Math.sin(t/.2*Math.PI/2):.06+.94*Math.pow(1-(t-.2)/.8,1.25)}

  function Koi(x,y,len,skin){
    this.len=len;this.n=16;this.seg=len/(this.n-1);this.w=len*.135;
    this.x=x;this.y=y;this.a=rand(0,TAU);this.base=rand(24,40)*(len/110);this.spd=this.base;
    this.turn=0;this.turnT=0;this.phase=rand(0,TAU);this.skin=skin;this.p=[];
    for(var i=0;i<this.n;i++)this.p.push({x:x-Math.cos(this.a)*i*this.seg,y:y-Math.sin(this.a)*i*this.seg});
    this.blobs=[];
    if(skin.tancho)this.blobs.push({i:1,o:0,r:.72,c:"#e8452a"});
    var k=Math.round(rand(skin.n[0],skin.n[1]+.49));
    for(var j=0;j<k;j++)this.blobs.push({i:Math.floor(rand(1,this.n*.62)),o:rand(-.5,.5),r:rand(.65,1.2),c:skin.spots[j%skin.spots.length]});
  }
  Koi.prototype.update=function(dt){
    var steer=0,urg=0,boost=1,best=null,bd=1e9;
    for(var i=0;i<foods.length;i++){var f=foods[i];if(f.who.indexOf(this)<0)continue;var d=Math.hypot(f.x-this.x,f.y-this.y);if(d<bd){bd=d;best=f}}
    if(best&&bd<Math.max(W,H)*.75){   // food anywhere in the pond (even by the text) draws them over
      steer=angDiff(Math.atan2(best.y-this.y,best.x-this.x),this.a);urg=1;if(bd<this.len*.13)eat(best)}
    else if(this.pair){ // the Pisces pair glide around their circle (no chasing a point, which made them double back)
      var P=this.pair,ex=this.x-P.cx,ey=(this.y-P.cy)/.86,phi=Math.atan2(ey,ex),d=Math.hypot(ex,ey);
      var want=phi+Math.PI/2+clamp((d-P.r)/P.r*1.6,-1.45,1.45);steer=angDiff(want,this.a)*1.6;
      var lag=angDiff(now*P.w+P.ph,phi);boost=clamp(1+lag*.5,.6,1.5)}
    else{if(Math.random()<dt*.25)this.turnT=rand(-.45,.45);this.turn+=(this.turnT-this.turn)*Math.min(1,dt*.8);steer=this.turn*.45}
    if(!this.pair&&PAIR){var pdx=this.x-PAIR.cx,pdy=this.y-PAIR.cy,pd=Math.hypot(pdx,pdy),pr=PAIR.r*3.2;if(pd<pr&&!urg)steer+=angDiff(Math.atan2(pdy,pdx),this.a)*(1-pd/pr)*2}
    var zg=bg?1e9:zoneGap(this.x,this.y);if(!urg&&zg<this.len*1.6)steer+=   // otherwise they keep to the open water
      angDiff(openWater(this.x,this.y),this.a)*clamp(1-zg/(this.len*1.6),0,1.5)*3;
    var m=this.len*1.8,g=edgeGap(this.x,this.y),e=clamp(1-g/m,0,1.6);
    if(e>0)steer+=angDiff(Math.atan2(PC.y-this.y,PC.x-this.x),this.a)*e*2.2;
    for(var j=0;j<koi.length;j++){var o=koi[j];if(o===this)continue;var dx=this.x-o.x,dy=this.y-o.y,dd=Math.hypot(dx,dy);
      if(dd<this.len*.45&&dd>0)steer+=angDiff(Math.atan2(dy,dx),this.a)*.35*(1-dd/(this.len*.45))*(urg?.3:1)}
    var near=Math.max(e,bg?0:clamp(1-zg/(this.len*1.6),0,1)),
      mt=(g<this.len*.15?2.5:clamp((urg?2.4:1.4)*this.spd/this.len,.25,urg?1.6:.9)+near*1.4)*dt;   // gentle turns (a long fish never folds up), firmer near the rim or the text, and straight back in if it ever slips out
    this.a+=clamp(steer,-mt,mt);
    this.spd+=((urg?2.3:boost)*this.base-this.spd)*Math.min(1,dt*1.6);
    this.phase+=dt*(this.spd/this.len)*8;
    this.x+=Math.cos(this.a)*this.spd*dt;this.y+=Math.sin(this.a)*this.spd*dt;
    follow(this);
  };
  // The body trails the head along a smooth path (this.c); only the tail half then flexes a little
  // to either side, the way a koi swims, instead of the whole body slithering.
  function follow(q){
    if(!q.c)q.c=q.p.map(function(o){return{x:o.x,y:o.y}});
    var c=q.c,n=q.n;c[0].x=q.x;c[0].y=q.y;
    for(var s=1;s<n;s++){var ax=c[s].x-c[s-1].x,ay=c[s].y-c[s-1].y,l=Math.hypot(ax,ay)||1;c[s].x=c[s-1].x+ax/l*q.seg;c[s].y=c[s-1].y+ay/l*q.seg}
    for(var i=0;i<n;i++){var t=i/(n-1),a0=c[Math.max(0,i-1)],b0=c[Math.max(1,i)],ang=Math.atan2(a0.y-b0.y,a0.x-b0.x),
      off=q.w*.42*t*t*Math.sin(q.phase-t*2.2);
      q.p[i].x=c[i].x-Math.sin(ang)*off;q.p[i].y=c[i].y+Math.cos(ang)*off}
  }
  Koi.prototype.dir=function(i){var p=this.p,a=i===0?p[0]:p[i-1],b=i===0?p[1]:p[i];return Math.atan2(a.y-b.y,a.x-b.x)};
  Koi.prototype.body=function(c,ox,oy){
    var pts=[],L=[],R=[],n=this.n;
    for(var i=0;i<n;i++){var a=this.dir(i),w=this.w*prof(i/(n-1)),nx=-Math.sin(a),ny=Math.cos(a),q=this.p[i];
      L.push([q.x+nx*w+ox,q.y+ny*w+oy]);R.push([q.x-nx*w+ox,q.y-ny*w+oy])}
    var a0=this.dir(0);pts.push([this.p[0].x+Math.cos(a0)*this.w*.95+ox,this.p[0].y+Math.sin(a0)*this.w*.95+oy]);
    pts=pts.concat(L,R.reverse());
    c.beginPath();var last=pts[pts.length-1];c.moveTo((last[0]+pts[0][0])/2,(last[1]+pts[0][1])/2);
    for(var k=0;k<pts.length;k++){var a1=pts[k],b1=pts[(k+1)%pts.length];c.quadraticCurveTo(a1[0],a1[1],(a1[0]+b1[0])/2,(a1[1]+b1[1])/2)}
    c.closePath();
  };
  Koi.prototype.tail=function(c,ox,oy){
    var e=this.p[this.n-1],a=this.dir(this.n-1)+Math.PI,L=this.len*(this.skin.long?1.35:1),sw=Math.sin(this.phase+1.8)*.3;
    c.save();c.translate(e.x+ox,e.y+oy);c.rotate(a+sw*.6);c.beginPath();c.moveTo(0,0);
    c.bezierCurveTo(L*.1,-L*.04,L*.16+sw*L*.03,-L*.12,L*.24,-L*.13);
    c.quadraticCurveTo(L*.17,0,L*.24,L*.13);
    c.bezierCurveTo(L*.16-sw*L*.03,L*.12,L*.1,L*.04,0,0);
    c.fill();c.restore();
  };
  Koi.prototype.shadow=function(c){var ox=this.len*.08,oy=this.len*.13;c.fillStyle="rgba(10,40,36,.24)";this.body(c,ox,oy);c.fill();this.tail(c,ox,oy)};
  Koi.prototype.draw=function(c){
    var s=this.skin,p=this.p,n=this.n,lf=s.long?1.6:1;
    c.fillStyle=s.fin;this.tail(c,0,0);
    var a3=this.dir(3);
    for(var side=-1;side<=1;side+=2){
      var fa=a3+side*(Math.PI*.66+Math.sin(this.phase*.8+side)*.22);
      c.save();c.translate(p[3].x-Math.sin(a3)*side*this.w*.7,p[3].y+Math.cos(a3)*side*this.w*.7);c.rotate(fa);
      c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(this.len*.06*lf,-this.len*.06*lf,this.len*.13*lf,-this.len*.01);c.quadraticCurveTo(this.len*.07*lf,this.len*.03,0,0);c.fill();c.restore();
    }
    var a9=this.dir(9);c.save();c.translate(p[9].x,p[9].y);c.rotate(a9);c.beginPath();c.ellipse(-this.len*.02,0,this.len*.06*lf,this.w*.28,0,0,TAU);c.fill();c.restore();
    this.body(c,0,0);c.save();c.clip();c.fillStyle=s.base;c.fill();
    for(var i=0;i<this.blobs.length;i++){var b=this.blobs[i],q=p[b.i],a=this.dir(b.i),w=this.w*prof(b.i/(n-1));
      c.fillStyle=b.c;c.beginPath();c.ellipse(q.x-Math.sin(a)*b.o*w,q.y+Math.cos(a)*b.o*w,b.r*w*1.4,b.r*w,a,0,TAU);c.fill()}
    c.lineWidth=this.w*.55;c.strokeStyle="rgba(110,50,20,.16)";c.stroke();
    c.globalAlpha=.3;c.strokeStyle="#fff";c.lineWidth=this.w*.4;c.lineCap="round";c.beginPath();c.moveTo(p[1].x,p[1].y);
    for(var j=2;j<n*.68;j++)c.lineTo(p[j].x,p[j].y);c.stroke();
    c.restore();
    var a0=this.dir(0);c.fillStyle="rgba(30,25,25,.85)";
    for(var e=-1;e<=1;e+=2){c.beginPath();c.arc(p[0].x+Math.cos(a0)*this.w*.4-Math.sin(a0)*e*this.w*.55,p[0].y+Math.sin(a0)*this.w*.4+Math.cos(a0)*e*this.w*.55,Math.max(1,this.w*.09),0,TAU);c.fill()}
  };

  /* ---------- food ---------- */
  // only the two nearest koi go for a handful of food; the rest carry on swimming. With lots of clicks, at most HUNGRY koi are ever feeding.
  var HUNGRY=3;
  function diners(x,y){
    function far(k){return Math.hypot(k.x-x,k.y-y)+(k.pair?160:0)}   // the circling Pisces pair are a little less tempted
    var busy=koi.filter(function(k){return foods.some(function(f){return f.who.indexOf(k)>-1})}),all=koi.slice().sort(function(a,b){return far(a)-far(b)}),out=[];
    all.forEach(function(k){if(out.length>1)return;var b=busy.indexOf(k)>-1;if(b||busy.length<HUNGRY){out.push(k);if(!b)busy.push(k)}});
    return out}
  function drop(x,y){ripple(x,y,1);var who=diners(x,y);for(var i=0;i<3;i++)foods.push({x:x+rand(-14,14),y:y+rand(-14,14),born:now,r:rand(2.4,3.3),who:who});if(foods.length>30)foods.splice(0,foods.length-30)}
  function eat(f){var i=foods.indexOf(f);if(i>-1){foods.splice(i,1);if(isHome())splash(f.x,f.y,.16);else ripple(f.x,f.y,.35)}}
  function drawFood(c){
    for(var i=0;i<foods.length;i++){var f=foods[i];c.globalAlpha=clamp((18-(now-f.born))/2,0,1);
      c.fillStyle="rgba(10,40,36,.3)";c.beginPath();c.arc(f.x+3,f.y+4,f.r,0,TAU);c.fill();
      c.fillStyle="#b9824c";c.beginPath();c.arc(f.x,f.y,f.r,0,TAU);c.fill();
      c.fillStyle="rgba(255,236,200,.85)";c.beginPath();c.arc(f.x-f.r*.35,f.y-f.r*.35,f.r*.35,0,TAU);c.fill()}
    c.globalAlpha=1;
  }

  /* ---------- splashes (Home only) ----------
     splash(x,y,s): s = size, about .2 (a nibble) to .6 (a tap). Droplets fly up, fall back and leave tiny rings. */
  var spray=[],rings=[],later=[],press=null,nextFlick=6;
  function isHome(){return !reduce&&document.body.getAttribute("data-page")==="home"}
  function splash(x,y,s,dir){
    if(!isHome())return;
    var n=Math.round(6+20*s);
    for(var i=0;i<n;i++){var a=dir==null?i/n*TAU+rand(-.25,.25):dir+rand(-.8,.8),v=rand(26,120)*(.45+s*.6),k=rand(.75,1);
      spray.push({x:x+Math.cos(a)*6*s,y:y+Math.sin(a)*5*s,z:0,vx:Math.cos(a)*v,vy:Math.sin(a)*v*.8,vz:rand(120,300)*(.5+s*.5),r:rand(1.1,3.4)*(.65+s*.4)*k*Math.max(.8,U)})}
    if(spray.length>240)spray.splice(0,spray.length-240);
    ring(x,y,34+58*s,.9+.4*s,2.2);later.push({t:now+.14,f:function(){ring(x,y,22+42*s,.9+.4*s,1.6)}});
    ripple(x,y,.5+s*.9);if(s>.6)later.push({t:now+.32,f:function(){ripple(x,y,s*.7)}});
  }
  // drag through open water: a smooth V-shaped wake opens behind the pointer, with fine droplets off both sides when it moves fast
  var wake=[],WAKE=1.5;
  function updateWake(dt){
    wake=wake.filter(function(q){return now-q.b<WAKE});
    if(!press)return;var P=press,k=1-Math.exp(-dt*15),ox=P.x,oy=P.y;
    P.x+=(P.tx-P.x)*k;P.y+=(P.ty-P.y)*k;   // the wake eases after the pointer, which rounds off shaky hands
    var dx=P.x-ox,dy=P.y-oy,d=Math.hypot(dx,dy);P.v+=(clamp(d/Math.max(dt,.001)/900,0,1)-P.v)*Math.min(1,dt*9);
    if(d<.05)return;var ux=dx/d,uy=dy/d;
    for(P.left-=d;P.left<=0;P.left+=6){var f=clamp(1+P.left/d,0,1),x=ox+dx*f,y=oy+dy*f;
      if(edgeGap(x,y)<4){P.cut=true;continue}
      wake.push({x:x,y:y,nx:-uy,ny:ux,v:.35+P.v*.65,b:now-dt*(1-f),cut:P.cut});P.cut=false;
      if(++P.n%9===0)ripple(x,y,.12+P.v*.3);
      if(Math.random()<P.v*1.1-.12){var e=Math.random()<.5?-1:1,o=rand(35,115)*(.5+P.v),fw=rand(20,90)*P.v;
        spray.push({x:x-uy*e*5,y:y+ux*e*5,z:0,vx:-uy*e*o+ux*fw,vy:ux*e*o+uy*fw,vz:rand(80,210)*(.55+P.v*.6),r:rand(.8,2.5)*Math.max(.8,U)})}}
    if(wake.length>420)wake.splice(0,wake.length-420);if(spray.length>240)spray.splice(0,spray.length-240);
  }
  function drawWake(c){if(wake.length<3)return;var runs=[],cur=null;c.save();
    wake.forEach(function(q){if(q.cut||!cur)runs.push(cur=[]);cur.push(q)});
    function band(run,near,wide,style){   // one filled shape tapering at both ends, so there are no joins or beads along it
      c.fillStyle=style;for(var e=-1;e<=1;e+=2){var A=[],B=[];
        run.forEach(function(q){var t=clamp((now-q.b)/WAKE,0,1),o=(2+(1-Math.pow(1-t,1.8))*46*q.v)*near*e,w=wide*q.v*Math.min(1,t*9)*Math.pow(1-t,1.3)*e;
          A.push([q.x+q.nx*(o+w),q.y+q.ny*(o+w)]);B.push([q.x+q.nx*(o-w),q.y+q.ny*(o-w)])});
        B.reverse();c.beginPath();A.concat(B).forEach(function(z,i){i?c.lineTo(z[0],z[1]):c.moveTo(z[0],z[1])});c.closePath();c.fill()}}
    runs.forEach(function(run){if(run.length<3)return;
      band(run,.8,8,"rgba(6,58,58,.09)");        // soft trough
      [11,8,5.5,3.5].forEach(function(w){band(run,1,w,"rgba(215,252,245,.045)")})});   // crest: stacked soft layers, no hard line
    c.restore()}
  function ring(x,y,max,life,w){rings.push({x:x,y:y,b:now,max:max,life:life,w:w});if(rings.length>70)rings.shift()}
  function updateSplash(dt){
    if(!isHome()){spray=[];rings=[];later=[];wake=[];press=null;return}
    updateWake(dt);
    for(var q=later.length-1;q>=0;q--)if(later[q].t<=now)later.splice(q,1)[0].f();
    for(var i=spray.length-1;i>=0;i--){var d=spray[i];d.vz-=640*dt;d.z+=d.vz*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;
      if(d.z<=0){spray.splice(i,1);if(d.r>1.5&&Math.random()<.6&&edgeGap(d.x,d.y)>4)ring(d.x,d.y,5+d.r*3.4,.6,1.1)}}
    rings=rings.filter(function(o){return now-o.b<o.life});
    nextFlick-=dt;if(nextFlick<=0){nextFlick=rand(7,13);   // now and then one flicks its tail at the surface
      var free=koi.filter(function(k){var t=k.p[k.n-2];return zoneGap(t.x,t.y)>90&&edgeGap(t.x,t.y)>50});if(free.length){var f=free[Math.floor(Math.random()*free.length)],e=f.p[f.n-2];splash(e.x,e.y,.3)}}
  }
  function drawRings(c){if(!rings.length)return;c.save();
    rings.forEach(function(o){var t=clamp((now-o.b)/o.life,0,1),e=1-Math.pow(1-t,2.2),a=Math.pow(1-t,1.4);c.lineWidth=o.w*(1-t*.5);c.strokeStyle="rgba(240,255,250,"+(a*.62).toFixed(3)+")";c.beginPath();c.ellipse(o.x,o.y,Math.max(.5,o.max*e),Math.max(.5,o.max*e*.9),0,0,TAU);c.stroke()});c.restore()}
  function drawSpray(c){if(!spray.length)return;c.save();
    c.fillStyle="rgba(8,50,48,.2)";spray.forEach(function(d){c.beginPath();c.arc(d.x+d.z*.12,d.y+d.z*.1,d.r*.8,0,TAU);c.fill()});
    spray.forEach(function(d){var s=1+Math.min(d.z,90)/160,r=d.r*s,y=d.y-d.z*.62;c.fillStyle="rgba(222,250,245,.88)";c.beginPath();c.arc(d.x,y,r,0,TAU);c.fill();c.fillStyle="#fff";c.beginPath();c.arc(d.x-r*.3,y-r*.3,r*.42,0,TAU);c.fill()});c.restore()}

  /* ---------- lotus leaves ---------- */
  function Leaf(x,y,r){ // the original bright pads
    this.x=x;this.y=y;this.r=r;this.rot=rand(0,TAU);this.vr=rand(-.03,.03);this.bx=rand(-1.5,1.5);this.by=rand(-1,1);this.vx=this.bx;this.vy=this.by;
    this.edge=[];for(var i=0;i<28;i++)this.edge.push(1+rand(-.035,.035));
    this.drops=[];var nd=Math.floor(rand(1,4));for(var k=0;k<nd;k++){var a=rand(0,TAU),d=rand(.2,.7)*r;this.drops.push({x:Math.cos(a)*d,y:Math.sin(a)*d,r:rand(1.8,4.2)*U})}
    this.hue=rand(88,104);
  }
  Leaf.prototype.update=function(dt){
    if(this.held)return;
    var k=Math.min(1,dt*.9);this.vx+=(this.bx-this.vx)*k;this.vy+=(this.by-this.vy)*k; // a flung leaf slows back to a gentle drift
    this.rot+=(this.vr+this.vx*.002)*dt;this.x+=this.vx*dt;this.y+=this.vy*dt;
    var sp=Math.hypot(this.vx,this.vy);if(sp>25&&Math.random()<dt*5)ripple(this.x,this.y,.14);
    var zg=bg?1e9:zoneGap(this.x,this.y);if(zg<this.r*1.2){var za=zoneAway(this.x,this.y);this.vx+=Math.cos(za)*dt*6;this.vy+=Math.sin(za)*dt*6}
    var g=edgeGap(this.x,this.y);if(g<this.r*.4){var a=Math.atan2(PC.y-this.y,PC.x-this.x);this.vx+=Math.cos(a)*dt*3;this.vy+=Math.sin(a)*dt*3}
    if(g<this.r*.35){var na=Math.atan2(PC.y-this.y,PC.x-this.x),vn=this.vx*Math.cos(na)+this.vy*Math.sin(na);if(vn<0){this.vx-=1.6*vn*Math.cos(na);this.vy-=1.6*vn*Math.sin(na)}}
    this.vx=clamp(this.vx,-260,260);this.vy=clamp(this.vy,-260,260);
  };
  function separateLeaves(dt){ // leaves nudge each other aside instead of overlapping
    for(var i=0;i<leaves.length;i++)for(var j=i+1;j<leaves.length;j++){var a=leaves[i],b=leaves[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1,m=(a.r+b.r)*.86;
      if(d<m){var push=(m-d)*Math.min(1,dt*6),ux=dx/d,uy=dy/d;
        if(a.held){b.x+=ux*push;b.y+=uy*push}else if(b.held){a.x-=ux*push;a.y-=uy*push}else{a.x-=ux*push/2;a.y-=uy*push/2;b.x+=ux*push/2;b.y+=uy*push/2}}}
  }
  Leaf.prototype.path=function(c,ox,oy){c.beginPath();var n=this.edge.length;
    for(var i=0;i<=n;i++){var t=i/n*TAU,r=this.r*this.edge[i%n];c.lineTo(ox+Math.cos(t)*r,oy+Math.sin(t)*r)}c.closePath()};
  Leaf.prototype.shadow=function(c){c.fillStyle="rgba(8,40,34,.28)";this.path(c,this.x+this.r*.14,this.y+this.r*.2);c.fill()};
  Leaf.prototype.draw=function(c){
    var r=this.r;c.save();c.translate(this.x,this.y);c.rotate(this.rot);
    var g=c.createRadialGradient(-r*.15,-r*.2,r*.05,0,0,r);
    g.addColorStop(0,"hsl("+this.hue+",55%,66%)");g.addColorStop(.65,"hsl("+this.hue+",48%,48%)");g.addColorStop(1,"hsl("+(this.hue+8)+",50%,36%)");
    c.fillStyle=g;this.path(c,0,0);c.fill();
    c.strokeStyle="rgba(235,255,210,.45)";c.lineWidth=1.6;c.stroke();
    c.strokeStyle="rgba(240,255,220,.28)";c.lineWidth=1;
    c.beginPath();for(var i=0;i<14;i++){var a=i/14*TAU+.1;c.moveTo(0,0);c.quadraticCurveTo(Math.cos(a+.08)*r*.5,Math.sin(a+.08)*r*.5,Math.cos(a)*r*.94,Math.sin(a)*r*.94)}c.stroke();
    c.fillStyle="hsl("+this.hue+",45%,72%)";c.beginPath();c.arc(0,0,r*.06,0,TAU);c.fill();
    for(var k=0;k<this.drops.length;k++){var d=this.drops[k];
      c.fillStyle="rgba(20,70,30,.25)";c.beginPath();c.arc(d.x+d.r*.3,d.y+d.r*.35,d.r,0,TAU);c.fill();
      c.fillStyle="rgba(235,255,230,.45)";c.beginPath();c.arc(d.x,d.y,d.r,0,TAU);c.fill();
      c.fillStyle="#fff";c.beginPath();c.arc(d.x-d.r*.35,d.y-d.r*.35,d.r*.32,0,TAU);c.fill()}
    c.restore();
  };

  function blurredSilhouette(S,k,blur,alpha,draw){ // soft shadow texture: the shape drawn off-canvas, only its blurred shadow lands inside
    var cv=document.createElement("canvas");cv.width=cv.height=Math.ceil(S*k);var c=cv.getContext("2d"),off=S*3;
    c.shadowColor="rgba(4,30,26,"+alpha+")";c.shadowBlur=blur*k;c.shadowOffsetX=off*k;
    c.scale(k,k);c.translate(S/2-off,S/2);c.fillStyle="#000";draw(c);c.fill();return cv}
  /* ---------- water lilies (open flowers and closed buds), seen from above ---------- */
  var LILY_TONES=[
    {base:"#fff8f5",mid:"#f9d2df",tip:"#ee9dbd"},   // pink
    {base:"#fffdf9",mid:"#fbe8ee",tip:"#f3bccf"},   // blush white
    {base:"#fff4f2",mid:"#f6c4d6",tip:"#e584ab"}    // deeper pink
  ];
  function Bloom(leaf,ox,oy,s,opt){opt=opt||{};this.leaf=leaf;this.ox=ox;this.oy=oy;this.s=s;this.ph=rand(0,TAU);this.x=0;this.y=0;
    this.bud=!!opt.bud;this.rot=rand(0,TAU);this.tone=LILY_TONES[opt.tone!=null?opt.tone:Math.floor(rand(0,LILY_TONES.length))];this.tex=null}
  Bloom.prototype.update=function(){var L=this.leaf;if(L){this.x=L.x+this.ox;this.y=L.y+this.oy}};
  function petal(c,L,w,tone,dark){ // one smooth almond-shaped petal along +x
    c.beginPath();c.moveTo(0,0);c.bezierCurveTo(L*.25,-w,L*.75,-w*.95,L,0);c.bezierCurveTo(L*.75,w*.95,L*.25,w,0,0);c.closePath();
    var g=c.createLinearGradient(0,0,L,0);g.addColorStop(0,tone.base);g.addColorStop(.45,tone.mid);g.addColorStop(1,tone.tip);c.fillStyle=g;c.fill();
    if(dark){c.fillStyle="rgba(150,50,90,"+dark+")";c.fill()}
    c.fillStyle="rgba(255,255,255,.22)";c.beginPath();c.ellipse(L*.5,-w*.25,L*.28,w*.22,0,0,TAU);c.fill()}   // soft highlight, like the koi
  Bloom.prototype.build=function(){
    var s=this.s,S=Math.ceil(s*2.8),k=DPR,cv=document.createElement("canvas"),t=this.tone;cv.width=cv.height=Math.ceil(S*k);
    var c=cv.getContext("2d");c.scale(k,k);c.translate(S/2,S/2);
    if(this.bud){
      for(var e=0;e<3;e++){c.save();c.rotate(e/3*TAU+.5);c.fillStyle="hsl(92,30%,36%)";c.beginPath();c.ellipse(s*.26,0,s*.26,s*.14,0,0,TAU);c.fill();c.restore()}  // sepals
      for(var b=0;b<4;b++){c.save();c.rotate(b/4*TAU+.2);petal(c,s*.4,s*.26,t,0);c.restore()}
    }else{
      var rings=[{n:8,l:1,w:.34,dk:.1},{n:8,l:.8,w:.33,dk:.04},{n:6,l:.56,w:.32,dk:0}],o=rand(0,TAU);
      rings.forEach(function(rg,ri){for(var q=0;q<rg.n;q++){c.save();c.rotate(o+(q+ri*.5)/rg.n*TAU+rand(-.05,.05));petal(c,rg.l*s*rand(.96,1.04),rg.w*s,t,rg.dk);c.restore()}});
      var dg=c.createRadialGradient(-s*.05,-s*.05,0,0,0,s*.2);dg.addColorStop(0,"#f7dc6a");dg.addColorStop(1,"#d9a933");   // golden centre
      c.fillStyle=dg;c.beginPath();c.arc(0,0,s*.2,0,TAU);c.fill();
      c.fillStyle="rgba(255,244,190,.85)";for(var m=0;m<12;m++){var a=m/12*TAU;c.beginPath();c.arc(Math.cos(a)*s*.135,Math.sin(a)*s*.135,s*.026,0,TAU);c.fill()}
      c.fillStyle="#cfc35a";c.beginPath();c.arc(0,0,s*.075,0,TAU);c.fill();
    }
    this.tex=cv;this.S=S;this.k=k;
    var rad=this.bud?s*.45:s*.85;this.sh=blurredSilhouette(S,k,s*.14,.38,function(cc){cc.beginPath();cc.arc(0,0,rad,0,TAU)});
  };
  Bloom.prototype.draw=function(c){
    if(!this.tex||this.k!==DPR)this.build();var S=this.S,a=this.rot+Math.sin(now*.6+this.ph)*.03;
    c.save();c.translate(this.x+this.s*.18,this.y+this.s*.26);c.drawImage(this.sh,-S/2,-S/2,S,S);c.restore();
    c.save();c.translate(this.x,this.y);c.rotate(a);c.drawImage(this.tex,-S/2,-S/2,S,S);c.restore();
  };

  /* ---------- floating petals ---------- */
  function Petal(){this.reset(true)}
  Petal.prototype.reset=function(any){var q=randIn(10);this.x=q.x;this.y=q.y;
    this.rot=rand(0,TAU);this.vr=rand(-.25,.25);this.vx=rand(-5,5);this.vy=rand(-3,3);this.s=rand(7,12)*U;this.tone=rand(0,1)};
  Petal.prototype.update=function(dt){this.x+=this.vx*dt;this.y+=this.vy*dt;this.rot+=this.vr*dt;if(edgeGap(this.x,this.y)<6||(!bg&&zoneGap(this.x,this.y)<10)){this.vx*=-1;this.vy*=-1;this.x+=this.vx*dt*2;this.y+=this.vy*dt*2}};
  Petal.prototype.draw=function(c){var s=this.s;c.save();c.translate(this.x,this.y);c.rotate(this.rot);
    c.fillStyle="rgba(8,40,34,.22)";c.beginPath();c.ellipse(s*.3+3,4,s*.55,s*.3,0,0,TAU);c.fill();
    var g=c.createLinearGradient(0,0,s,0);g.addColorStop(0,"#fff6f4");g.addColorStop(1,this.tone>.5?"#f08bb2":"#f6b3cb");
    c.fillStyle=g;c.beginPath();c.moveTo(0,0);c.bezierCurveTo(s*.3,-s*.38,s*.8,-s*.32,s,0);c.bezierCurveTo(s*.8,s*.32,s*.3,s*.38,0,0);c.fill();c.restore()};

  /* ---------- willow (animated, top right) ---------- */
  function buildWillow(){
    var rnd=seeded(5),st=[],n=small?18:42,x0=W+30*U,x1=W*(small?.5:.6),Lmax=H*(small?.32:.5);
    for(var i=0;i<n;i++){var t=rnd(),ax=x0+(x1-x0)*t,ay=-20*U+Math.sin(t*Math.PI)*30*U+rnd()*10*U;
      var L=Lmax*(.35+rnd()*.65)*(1-t*.35),lv=[],step=5*U;
      for(var s=step;s<L;s+=step)lv.push({s:s/L,side:lv.length%2?1:-1,c:Math.floor(rnd()*3),len:(10+rnd()*5)*U*(1-s/L*.3)});
      st.push({ax:ax,ay:ay,L:L,ph:rnd()*TAU,amp:.6+rnd()*.8,curl:(rnd()-.4)*24*U,lv:lv})}
    willow={st:st,x0:x0,x1:x1};
  }
  var WCOL=["#a3cc5e","#7aad43","#c2df84"];
  function drawWillow(c){
    if(!willow)return;var st=willow.st,i,j,k;
    function px(S,s){var sw=Math.sin(now*.6+S.ph+s*1.4)*S.amp;return S.ax+sw*s*s*S.L*.08+S.curl*s*s}
    c.lineCap="round";c.strokeStyle="rgba(8,45,36,.13)";c.lineWidth=11*U;c.beginPath();
    for(i=0;i<st.length;i++){var S=st[i];c.moveTo(S.ax+40*U,S.ay+70*U);for(j=1;j<=8;j++){var s=j/8;c.lineTo(px(S,s)+40*U+s*30*U,S.ay+s*S.L+70*U)}}c.stroke();
    c.strokeStyle="rgba(90,110,50,.55)";c.lineWidth=1;c.beginPath();
    for(i=0;i<st.length;i++){S=st[i];c.moveTo(S.ax,S.ay);for(j=1;j<=10;j++){s=j/10;c.lineTo(px(S,s),S.ay+s*S.L)}}c.stroke();
    for(k=0;k<3;k++){c.fillStyle=WCOL[k];c.beginPath();
      for(i=0;i<st.length;i++){S=st[i];for(j=0;j<S.lv.length;j++){var l=S.lv[j];if(l.c!==k)continue;
        var x=px(S,l.s),y=S.ay+l.s*S.L,a=Math.PI/2-l.side*.55,ex=Math.cos(a)*l.len*.5,ey=Math.sin(a)*l.len*.5;
        c.moveTo(x+ex*2,y+ey*2);c.ellipse(x+ex,y+ey,l.len*.55,l.len*.2,a,0,TAU)}}
      c.fill()}
    c.strokeStyle="#4a3a2c";c.lineWidth=18*U;c.beginPath();c.moveTo(willow.x0+30*U,-10*U);c.quadraticCurveTo((willow.x0+willow.x1)/2,26*U,willow.x1-30*U,-24*U);c.stroke();
    c.strokeStyle="rgba(150,120,90,.5)";c.lineWidth=4*U;c.stroke();
  }

  /* ---------- stone rim + garden (drawn once per resize) ---------- */
  var STONES=[[38,14,68],[32,10,60],[26,9,53],[42,18,72],[195,5,58],[30,12,48]];
  function stone(f,x,y,s,rnd){
    var col=STONES[Math.floor(rnd()*STONES.length)],rot=rnd()*TAU,pts=[];
    for(var i=0;i<11;i++){var a=i/11*TAU,r=s*(.82+rnd()*.28);pts.push([Math.cos(a)*r,Math.sin(a)*r*.8])}
    function path(ox,oy){f.beginPath();for(var i=0;i<=pts.length;i++){var A=pts[i%pts.length],B=pts[(i+1)%pts.length],mx=(A[0]+B[0])/2,my=(A[1]+B[1])/2;
      var cs=Math.cos(rot),sn=Math.sin(rot),ax=x+ox+A[0]*cs-A[1]*sn,ay=y+oy+A[0]*sn+A[1]*cs,bx=x+ox+mx*cs-my*sn,by=y+oy+mx*sn+my*cs;
      i?f.quadraticCurveTo(ax,ay,bx,by):f.moveTo(bx,by)}f.closePath()}
    f.fillStyle="rgba(10,35,25,.38)";path(s*.14,s*.22);f.fill();
    var g=f.createRadialGradient(x-s*.35,y-s*.4,s*.05,x,y,s*1.1);
    g.addColorStop(0,"hsl("+col[0]+","+col[1]+"%,"+(col[2]+8)+"%)");g.addColorStop(.6,"hsl("+col[0]+","+col[1]+"%,"+col[2]+"%)");g.addColorStop(1,"hsl("+col[0]+","+col[1]+"%,"+(col[2]-30)+"%)");
    f.fillStyle=g;path(0,0);f.fill();f.save();f.clip();
    for(var k=0;k<8;k++){f.fillStyle=rnd()<.5?"rgba(60,50,40,.12)":"rgba(255,255,250,.14)";f.beginPath();f.arc(x+(rnd()-.5)*s*1.4,y+(rnd()-.5)*s,s*(.04+rnd()*.08),0,TAU);f.fill()}
    if(rnd()<.35)for(var m=0;m<6;m++){f.fillStyle="hsla("+(85+rnd()*25)+",45%,"+(35+rnd()*15)+"%,.6)";f.beginPath();f.arc(x-s*.3+(rnd()-.5)*s*.8,y-s*.4+rnd()*s*.3,s*(.06+rnd()*.1),0,TAU);f.fill()}
    f.restore();
  }
  function frond(f,x,y,len,ang,bend,rnd,light){
    var n=14;f.save();f.translate(x,y);f.rotate(ang);
    var pts=[];for(var i=0;i<=n;i++){var t=i/n;pts.push([t*len,Math.sin(t*Math.PI*.9)*bend*len*t])}
    f.strokeStyle="hsl(95,40%,"+(light?34:28)+"%)";f.lineWidth=1.4;f.beginPath();pts.forEach(function(p,i){i?f.lineTo(p[0],p[1]):f.moveTo(p[0],p[1])});f.stroke();
    for(var j=1;j<n;j++){var t2=j/n,p=pts[j],q=pts[j+1],a=Math.atan2(q[1]-p[1],q[0]-p[0]),ll=len*.2*Math.pow(1-t2,.6)+len*.03;
      for(var s=-1;s<=1;s+=2){f.save();f.translate(p[0],p[1]);f.rotate(a+s*1.05);
        f.fillStyle="hsl("+(92+rnd()*16)+","+(45+rnd()*12)+"%,"+((light?40:32)+rnd()*14)+"%)";
        f.beginPath();f.ellipse(ll*.5,0,ll*.5,ll*.16,0,0,TAU);f.fill();f.restore()}}
    f.restore();
  }
  function flowers(f,cx,cy,R,cols,rnd,free){
    if(!free&&zoneGap(cx,cy)<R+60*U)return;
    var n=Math.floor(R*R/30);for(var i=0;i<n;i++){var a=rnd()*TAU,d=R*Math.sqrt(rnd()),x=cx+Math.cos(a)*d,y=cy+Math.sin(a)*d*.8,s=(2.2+rnd()*2)*U;
      f.fillStyle=cols[Math.floor(rnd()*cols.length)];for(var k=0;k<5;k++){var b=k/5*TAU;f.beginPath();f.arc(x+Math.cos(b)*s*.7,y+Math.sin(b)*s*.7,s*.55,0,TAU);f.fill()}
      f.fillStyle="#fff3b0";f.beginPath();f.arc(x,y,s*.3,0,TAU);f.fill()}
  }
  function buildGarden(){
    flora=document.createElement("canvas");flora.width=W*DPR;flora.height=H*DPR;
    var f=flora.getContext("2d");f.scale(DPR,DPR);var rnd=seeded(21),i;
    var bg=f.createLinearGradient(0,0,0,H);bg.addColorStop(0,"#2f5a2e");bg.addColorStop(1,"#3c6a34");f.fillStyle=bg;f.fillRect(0,0,W,H);
    var cnt=Math.min(9000,Math.floor(W*H/120));
    for(i=0;i<cnt;i++){var x=rnd()*W,y=rnd()*H;if(edgeGap(x,y)>18)continue;var l=(7+rnd()*12)*U;
      f.save();f.translate(x,y);f.rotate(rnd()*TAU);f.fillStyle="hsl("+(88+rnd()*40)+","+(32+rnd()*25)+"%,"+(20+rnd()*28)+"%)";
      f.beginPath();f.ellipse(0,0,l,l*.38,0,0,TAU);f.fill();f.restore()}
    f.globalCompositeOperation="destination-out";pondPath(f,-1);f.fill();f.globalCompositeOperation="source-over";
    f.save();pondPath(f,0);f.clip();
    [[70,.07],[42,.08],[20,.1]].forEach(function(o){f.strokeStyle="rgba(4,40,36,"+o[1]+")";f.lineWidth=o[0]*U;pondPath(f,0);f.stroke()});
    f.restore();
    var per=0,steps=400,pts=[];for(i=0;i<steps;i++){var t=i/steps*TAU;pts.push([t,edgeR(t)])}
    var stones=[],t=0;
    while(t<TAU){var s=(small?13+rnd()*6:22+rnd()*14)*U,r=edgeR(t);
      stones.push({x:PC.x+Math.cos(t)*(r+s*.35),y:PC.y+Math.sin(t)*(r+s*.35),s:s});
      if(rnd()<.4){var s2=s*(.75+rnd()*.4);stones.push({x:PC.x+Math.cos(t)*(r+s*1.5+s2*.4),y:PC.y+Math.sin(t)*(r+s*1.5+s2*.4),s:s2})}
      t+=(s*1.3)/r}
    stones.sort(function(a,b){return a.y-b.y}).forEach(function(o){stone(f,o.x,o.y,o.s,rnd)});
    // ferns and flowers spilling over the rim
    var spots=[[.55,1],[.9,0],[1.25,1],[1.9,0],[2.4,1],[2.75,0],[3.3,1],[3.85,0],[4.4,1],[5.0,0],[5.5,1],[6.05,0]];
    spots.forEach(function(sp){var t=sp[0]+rnd()*.15,r=edgeR(t)+26*U,x=PC.x+Math.cos(t)*r,y=PC.y+Math.sin(t)*r,toC=Math.atan2(PC.y-y,PC.x-x);if(zoneGap(x,y)<110*U)return;
      if(sp[1]){for(var k=0;k<4;k++)frond(f,x,y,(small?50:70+rnd()*40)*U,toC+(k-1.5)*.45,(rnd()-.5)*.25,rnd,k%2)}
      else{for(var g2=0;g2<16;g2++){var a=toC+(rnd()-.5)*1.8,L=(26+rnd()*30)*U;f.strokeStyle="hsl("+(80+rnd()*30)+",45%,"+(30+rnd()*20)+"%)";f.lineWidth=1.6;
        f.beginPath();f.moveTo(x,y);f.quadraticCurveTo(x+Math.cos(a)*L*.6,y+Math.sin(a)*L*.6-8*U,x+Math.cos(a+.2)*L,y+Math.sin(a+.2)*L);f.stroke()}}});
    flowers(f,W*.06,H*.88,70*U,["#e14b3b","#f06a4f","#d63a36"],rnd);
    flowers(f,W*.95,H*.9,80*U,["#a77fd6","#c79be8","#e29ac9","#8d6ccc"],rnd);
    flowers(f,W*.97,H*.6,46*U,["#a77fd6","#e29ac9"],rnd);
    flowers(f,W*.3,H+6*U,60*U,["#e29ac9","#c79be8"],rnd);
    flowers(f,W*.12,10*U,50*U,["#f3f0ff","#e8e0ff"],rnd);
  }

  /* ---------- calm water (Work / About): a few slow koi in the outer margins only ---------- */
  function setLanes(){
    var w=document.querySelector(".view.on .wrap");lanes=null;if(!w)return;var r=w.getBoundingClientRect(),cs=getComputedStyle(w);
    var x0=r.left+parseFloat(cs.paddingLeft)-24,x1=r.right-parseFloat(cs.paddingRight)+24; // the text column, plus breathing room
    lanes={x0:x0,x1:x1,lw:x0,rw:W-x1};
  }
  function buildCalmKoi(){
    calmKoi=[];setLanes();if(isCase())return;   // case study: water only, no koi beside the reading
    if(!lanes||Math.min(lanes.lw,lanes.rw)<110)return;   // no room in the margins: no koi
    var per=1,skins=calm===2?GOLD:[SKINS[0],SKINS[3],SKINS[1],SKINS[5]],i=0;   // About gets golden koi
    [[0,lanes.lw],[lanes.x1,W]].forEach(function(L,side){for(var k=0;k<per;k++){
      var len=Math.min(62,(L[1]-L[0])*.48);
      // one koi per side: the left starts low swimming up, the right starts high swimming down
      var dir=side===0?-1:1,y=dir<0?rand(H*.6,H*.8):rand(H*.2,H*.4);
      var q=new Koi((L[0]+L[1])/2,y,len,skins[i++%skins.length]);
      q.base=rand(15,19);q.spd=q.base;q.way=dir;q.a=dir*Math.PI/2;q.mph=rand(0,TAU);q.lane=L;
      for(var j=0;j<q.n;j++){q.p[j].x=q.x;q.p[j].y=q.y-Math.sin(q.a)*j*q.seg}calmKoi.push(q)}});
  }
  function updateCalmKoi(dt){ // each koi glides up or down its margin, meandering gently, and U-turns at the ends
    var top=110,bot=H-60;
    calmKoi.forEach(function(q){var L=q.lane,mid=(L[0]+L[1])/2,off=(q.x-mid)/Math.max(20,(L[1]-L[0])/2);
      if(q.way<0&&q.y<top)q.way=1;else if(q.way>0&&q.y>bot)q.way=-1;
      q.mph+=dt*.35;
      var want=q.way*Math.PI/2+q.way*clamp(off,-1,1)*.55+Math.sin(q.mph)*.12;   // head along the margin, drift back to its middle
      q.a+=clamp(angDiff(want,q.a)*1.4,-.9,.9)*dt;
      q.phase+=dt*(q.spd/q.len)*8;
      q.x+=Math.cos(q.a)*q.spd*dt;q.y+=Math.sin(q.a)*q.spd*dt;
      q.x=clamp(q.x,L[0]+q.w,L[1]-q.w);
      follow(q)});
  }
  function drawCorners(c){ // About: soft lotus accents tucked into the outer corners
    if(calm!==2||!lanes||Math.min(lanes.lw,lanes.rw)<140)return;
    if(!drawCorners.set){var A=new Leaf(0,0,62),B=new Leaf(0,0,40),C2=new Leaf(0,0,52);A.drops.length=1;B.drops.length=0;C2.drops.length=1;drawCorners.set=[A,B,C2,new Bloom(A,30,-22,26)]}
    var S=drawCorners.set;S[0].x=W-20;S[0].y=96;S[1].x=W-92;S[1].y=40;S[2].x=26;S[2].y=H-30;
    c.save();c.globalAlpha=.72;[S[1],S[0],S[2]].forEach(function(L){L.shadow(c);L.draw(c)});S[3].update();S[3].draw(c);c.restore();
  }
  function renderCalm(c){
    calmKoi.forEach(function(k){k.shadow(c)});calmKoi.forEach(function(k){k.draw(c)});drawCorners(c);
    if(lanes){var g=c.createLinearGradient(lanes.x0-40,0,lanes.x1+40,0),f=40/(lanes.x1-lanes.x0+80); // nothing ever shows behind the text column
      g.addColorStop(0,"rgba(0,0,0,0)");g.addColorStop(f,"#000");g.addColorStop(1-f,"#000");g.addColorStop(1,"rgba(0,0,0,0)");
      c.save();c.globalCompositeOperation="destination-out";c.fillStyle=g;c.fillRect(lanes.x0-40,0,lanes.x1-lanes.x0+80,H);c.restore()}
  }
  window.addEventListener("resize",function(){if(calm){setTimeout(function(){setLanes();buildCalmKoi();if(!running)render()},120)}});

  /* ---------- scene setup ---------- */
  function randIn(pad){for(var k=0;k<300;k++){var x=rand(0,W),y=rand(0,H);if(edgeGap(x,y)>pad&&zoneGap(x,y)>pad)return{x:x,y:y}}return{x:Z.x1+60,y:PC.y}}
  function pisces(){var r=small?66:118*U;if(bg)return{cx:small?W*.5:W*.8,cy:small?H*.3:H*.55,r:r,len:small?70:112*U,w:(small?24:34)/r};var cx=small?PC.x:Math.max(Z.x1+r*2.2,PC.x+PC.a*.3),cy=small?Math.min(PC.y-PC.b*.3,Z.y0-r*1.8):PC.y+PC.b*.05;
    return{cx:cx,cy:cy,r:r,len:small?70:112*U,w:(small?24:34)/r}}
  function populate(){
    koi=[];leaves=[];blooms=[];petals=[];foods=[];
    var few=small||H<=500,nK=few?4:6;for(var i=0;i<nK;i++){var p=randIn(80);koi.push(new Koi(p.x,p.y,rand(few?54:72,few?(small?92:76):130),SKINS[i%SKINS.length]))}
    var pc=pisces(),A=new Koi(pc.cx+pc.r,pc.cy,pc.len,{base:"#f37a2e",fin:FIN_O,spots:["#fff4e6"],n:[1,1],long:true}),B=new Koi(pc.cx-pc.r,pc.cy,pc.len,{base:"#fffaf3",fin:FIN_W,spots:["#ec5a28"],n:[2,2],long:true});
    A.pair=B.pair=null;PAIR={cx:pc.cx,cy:pc.cy,r:pc.r,w:pc.w};A.pair={cx:pc.cx,cy:pc.cy,r:pc.r,w:pc.w,ph:0};B.pair={cx:pc.cx,cy:pc.cy,r:pc.r,w:pc.w,ph:Math.PI};koi.push(A,B);A.base=B.base=A.spd=B.spd=pc.r*pc.w;A.a=Math.PI/2;B.a=-Math.PI/2;   // swim at the circle's own speed, already facing along it
    [A,B].forEach(function(k){for(var q=0;q<k.n;q++){k.p[q].x=k.x-Math.cos(k.a)*q*k.seg;k.p[q].y=k.y-Math.sin(k.a)*q*k.seg}});
    // Lotus clusters: pads grow in loose groups tucked against the stone rim, in the sunlit water,
    // clear of the text, the Pisces pair, the willow and the top bar.
    var R=small?Math.max(28,40*U):58*U;
    function shadeAt(x,y){if(Z.x1<=Z.x0)return 0;var L=fadeLen(),solid=small?H-(Z.y0+20):Z.x1-20,pos=small?H-y:x;
      if(pos<solid)return .8;var t=Math.min(1,(pos-solid)/L);return(1-t*t*t*(t*(t*6-15)+10))*.8}
    function underWillow(x,y){return small?(x>W*.5&&y<H*.26):(x>W*.6&&y<H*.42)}
    function okSpot(x,y,r,rimMin){var g=edgeGap(x,y);
      return g>r*rimMin&&shadeAt(x,y)<.14&&zoneGap(x,y)>r*1.2&&y>(small?118:128)+r*.3&&
        !(PAIR&&Math.hypot(x-PAIR.cx,y-PAIR.cy)<PAIR.r+(small?80:120)*U+r)&&!underWillow(x,y-r*.6)}
    var cands=[];for(var c0=0;c0<1500;c0++){var x=rand(0,W),y=rand(0,H),g=edgeGap(x,y);
      if(g<R*.7||g>R*2.1||!okSpot(x,y,R,.6))continue;cands.push({x:x,y:y})}
    var spots=[];var nC=2;
    if(cands.length){var lowest=cands.reduce(function(a,b){return b.y>a.y?b:a});spots.push(lowest);  // start low in the pond, then spread out
      while(spots.length<nC){var best=null,bd=-1;cands.forEach(function(p){var d=Math.min.apply(null,spots.map(function(q){return Math.hypot(p.x-q.x,p.y-q.y)}))*rand(.85,1);if(d>bd){bd=d;best=p}});
        if(!best||bd<R*(small?3:4.2))break;spots.push(best)}}
    var plans=small?[{pads:[.95,.5],flowers:1,buds:1},{pads:[.8],flowers:1,buds:0}]
                   :[{pads:[1.05,.75,.45],flowers:2,buds:1},{pads:[.85,.5],flowers:1,buds:1}];
    var tone=Math.floor(rand(0,3));
    spots.forEach(function(sp,ci){var plan=plans[ci],inward=Math.atan2(PC.y-sp.y,PC.x-sp.x),side=Math.random()<.5?1:-1,made=[];
      plan.pads.forEach(function(f,pi){if(pi>0&&!made.length)return;   // first pad found no room: skip the rest of this group
        var r=R*f*rand(.92,1.08),x,y;
        for(var tries=0;tries<30;tries++){
          if(pi===0){x=sp.x;y=sp.y}
          else{var prev=made[made.length-1]||made[0],a=inward+side*(Math.PI/2)*rand(.6,1.1)+(pi>1?rand(-.9,.4)*side:0),d=(prev.r+r)*rand(.72,.88);  // along the rim, a little inward
            x=prev.x+Math.cos(a)*d;y=prev.y+Math.sin(a)*d;if(tries>12){side=-side}}
          if(okSpot(x,y,r,.45))break;x=null}
        if(x==null)return;var L=new Leaf(x,y,r,{young:f<.6});leaves.push(L);made.push(L)});
      var big=made.slice().sort(function(a,b){return b.r-a.r});
      for(var b=0;b<plan.flowers&&b<big.length;b++){var L=big[b],a=inward+rand(-1,1),d=L.r*rand(.42,.62);       // flowers lean out towards open water
        blooms.push(new Bloom(L,Math.cos(a)*d,Math.sin(a)*d,(small?Math.max(15,21*U):30*U)*rand(.9,1.08),{tone:(tone+ci+b)%3}))}
      for(var u=0;u<plan.buds&&made.length;u++){var Lb=made[Math.min(made.length-1,plan.flowers+u)]||made[0],ab=inward+rand(-1.3,1.3),db=Lb.r*rand(.75,.95);
        blooms.push(new Bloom(Lb,Math.cos(ab)*db,Math.sin(ab)*db,(small?Math.max(11,15*U):21*U),{bud:true,tone:(tone+ci)%3}))}
    });
    for(var j=0;j<(small?10:18);j++)petals.push(new Petal());
  }
  function resize(){
    var r=section.getBoundingClientRect(),nw=Math.round(r.width),nh=Math.round(r.height);
    if(!nw||!nh)return;var first=!W,sx=W?nw/W:1,sy=H?nh/H:1;W=nw;H=nh;var was=small;small=W<861&&!(W>H&&H<=500);if(!first&&was!==small&&!bg){first=true;foods=[];spray=[];rings=[];wake=[]}   // a phone turned sideways uses the wide layout
    U=clamp(Math.min(W/1300,H/800),.6,1.15);
    DPR=Math.min(window.devicePixelRatio||1,2);GDPR=Math.min(window.devicePixelRatio||1,1.25);
    cv.width=W*DPR;cv.height=H*DPR;glc.width=Math.round(W*GDPR);glc.height=Math.round(H*GDPR);
    calm=calmLevel();bg=isBg();setGeom();setZone();if(calm){Z={x0:0,y0:0,x1:0,y1:0};}
    if(!first){var pc=pisces();koi.forEach(function(k){if(k.pair){k.pair.cx=pc.cx;k.pair.cy=pc.cy;k.pair.r=pc.r;k.pair.w=pc.w}});PAIR=pc}
    if(first)populate();else[koi,leaves,petals].forEach(function(list){list.forEach(function(o){o.x*=sx;o.y*=sy;if(o.p)o.p.forEach(function(q){q.x*=sx;q.y*=sy});if(o.c)o.c.forEach(function(q){q.x*=sx;q.y*=sy})})});
    buildGarden();buildWillow();blooms.forEach(function(b){b.update()});if(calm)buildCalmKoi();render();setRun();
  }

  /* ---------- loop ---------- */
  function update(dt){
    if(calm){updateCalmKoi(dt);return}
    koi.forEach(function(k){k.update(dt)});leaves.forEach(function(l){l.update(dt)});separateLeaves(dt);blooms.forEach(function(b){b.update()});petals.forEach(function(p){p.update(dt)});
    foods=foods.filter(function(f){return now-f.born<18});
    updateSplash(dt);
  }
  function render(){
    if(bg&&!calm)setZone();
    drawWater();
    var c=ctx;c.setTransform(DPR,0,0,DPR,0,0);c.clearRect(0,0,W,H);
    if(calm){renderCalm(c);return}
    drawSwirl(c);koi.forEach(function(k){k.shadow(c)});koi.forEach(function(k){k.draw(c)});
    drawWake(c);drawRings(c);drawFood(c);
    leaves.forEach(function(l){l.shadow(c)});petals.forEach(function(p){p.draw(c)});
    leaves.forEach(function(l){l.draw(c)});blooms.forEach(function(b){b.draw(c)});
    drawSpray(c);
    if(flora)c.drawImage(flora,0,0,W,H);
    drawWillow(c);
    deepShade(c); // last, so anything under the text (koi, leaves, stones, willow) is dimmed and the text keeps its contrast
  }
  function rr(c,x0,y0,x1,y1,r){c.beginPath();c.moveTo(x0+r,y0);c.arcTo(x1,y0,x1,y1,r);c.arcTo(x1,y1,x0,y1,r);c.arcTo(x0,y1,x0,y0,r);c.arcTo(x0,y0,x1,y0,r);c.closePath()}
  function fadeLen(){return small?(document.body.getAttribute("data-page")==="home"&&W<=480?Math.max(96,H*.14):Math.max(200,H*.26)):H<=500?170:Math.max(280,W*.3)}
  function deepShadeBg(c){ // full dimming over the text area, easing out over 230px around it
    var L=230,n=26,a=1-Math.pow(.15,1/n);c.save();c.fillStyle="rgba(6,42,42,"+a.toFixed(4)+")";
    for(var k=0;k<n;k++){var d=k*(L/n);rr(c,Z.x0-d,Z.y0-d,Z.x1+d,Z.y1+d,40+d*.6);c.fill()}c.restore()}
  function deepShade(c){if(bg)return Z.x1>Z.x0&&deepShadeBg(c); // long eased fade: deep water behind the text easing into the bright pond (keeps text contrast if a koi drifts in)
    if(Z.x1<=Z.x0)return;var L=fadeLen(),g,solid,total;
    // one continuous gradient (solid under the text, easing out beyond it). Two rectangles side by side
    // left a faint hairline where they met, so this is drawn as a single shape.
    if(small){solid=H-(Z.y0+20);total=solid+L;g=c.createLinearGradient(0,H,0,H-total)}
    else{solid=Z.x1-20;total=solid+L;g=c.createLinearGradient(0,0,total,0)}
    var f0=Math.max(0,solid/total);g.addColorStop(0,"rgba(6,42,42,.8)");
    for(var k=0;k<=16;k++){var t=k/16,e=1-t*t*t*(t*(t*6-15)+10);g.addColorStop(f0+(1-f0)*t,"rgba(6,42,42,"+(e*.8).toFixed(3)+")")}
    c.save();c.fillStyle=g;if(small)c.fillRect(0,H-total,W,total);else c.fillRect(0,0,total,H);c.restore()}
  function drawSwirl(c){if(!PAIR)return;var r=PAIR.r;c.save();c.translate(PAIR.cx,PAIR.cy);c.scale(1,.86);
    var g=c.createRadialGradient(0,0,r*.4,0,0,r*1.7);g.addColorStop(0,"rgba(255,244,220,0)");g.addColorStop(.55,"rgba(255,244,220,.16)");g.addColorStop(1,"rgba(255,244,220,0)");
    c.fillStyle=g;c.beginPath();c.arc(0,0,r*1.7,0,TAU);c.fill();c.restore()}
  function frame(ts){if(!running)return;var dt=Math.min(.05,(ts-lastTs)/1000||0);lastTs=ts;now+=dt;update(dt);render();requestAnimationFrame(frame)}
  function setRun(){var go=!paused&&inView&&tabOn&&W>0;if(go&&!running){running=true;lastTs=performance.now();requestAnimationFrame(frame)}else if(!go)running=false}

  /* ---------- interaction ---------- */
  function local(e){var r=section.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}
  // tap the water to feed the koi; grab a lotus leaf to drag or fling it
  var held=null;
  function leafAt(x,y){for(var i=leaves.length-1;i>=0;i--){var L=leaves[i];if(Math.hypot(x-L.x,y-L.y)<L.r)return L}return null}
  section.addEventListener("pointerdown",function(e){
    if(calm||e.target.closest("button,a,.pond-intro"))return;var p=local(e);if(edgeGap(p.x,p.y)<4)return;
    if(paused){paused=false;setRun()}
    var L=leafAt(p.x,p.y);
    if(L){held={L:L,ox:L.x-p.x,oy:L.y-p.y,hist:[[p.x,p.y,performance.now()]]};L.held=true;
      leaves.splice(leaves.indexOf(L),1);leaves.push(L); // lift it on top
      try{section.setPointerCapture(e.pointerId)}catch(_){}section.classList.add("grabbing");ripple(L.x,L.y,.3);return}
    if(isHome()){press={x:p.x,y:p.y,tx:p.x,ty:p.y,v:0,left:6,n:0,cut:true};try{section.setPointerCapture(e.pointerId)}catch(_){}
      splash(p.x,p.y,.62)}
    drop(p.x,p.y);section.classList.add("fed");if(!running)render();   // "fed" hides the "feed the koi" note
  });
  var lastMove=0;
  section.addEventListener("pointermove",function(e){
    if(calm)return;var p=local(e);
    if(held){var L=held.L;L.x=p.x+held.ox;L.y=p.y+held.oy;
      if(edgeGap(L.x,L.y)<L.r*.3){var a=Math.atan2(L.y-PC.y,L.x-PC.x),r=Math.min(edgeR(a)-L.r*.3,Math.hypot(L.x-PC.x,L.y-PC.y));L.x=PC.x+Math.cos(a)*r;L.y=PC.y+Math.sin(a)*r}
      held.hist.push([p.x,p.y,performance.now()]);if(held.hist.length>6)held.hist.shift();
      if(now-lastMove>.09){lastMove=now;ripple(L.x,L.y,.18)}if(!running)render();return}
    if(press&&isHome()){press.tx=p.x;press.ty=p.y;return}
    if(e.target.closest("button,a,.pond-intro")){section.classList.remove("can-grab");return}
    section.classList.toggle("can-grab",!!leafAt(p.x,p.y));
    if(!running||now-lastMove<.14||edgeGap(p.x,p.y)<4)return;lastMove=now;ripple(p.x,p.y,.2);
  });
  function release(){if(press&&press.n>4)ripple(press.x,press.y,.3);press=null;if(!held)return;var L=held.L,h=held.hist,a=h[0],b=h[h.length-1],dt=Math.max(16,b[2]-a[2])/1000;
    L.vx=clamp((b[0]-a[0])/dt*.6,-260,260);L.vy=clamp((b[1]-a[1])/dt*.6,-260,260);L.held=false;held=null;section.classList.remove("grabbing");
    var sp=Math.hypot(L.vx,L.vy);if(sp>90)splash(L.x+L.vx/sp*L.r*.9,L.y+L.vy/sp*L.r*.9,clamp(sp/420,.25,.6),Math.atan2(L.vy,L.vx))}   // a flung leaf throws up a bow wave
  section.addEventListener("pointerup",release);section.addEventListener("pointercancel",release);
  // the pond changes size and text between pages (full screen <-> banner)
  document.addEventListener("pond:page",function(){requestAnimationFrame(function(){calm=calmLevel();if(!W)return resize();bg=isBg();if(calm){Z={x0:0,y0:0,x1:0,y1:0};buildCalmKoi();render();return}setGeom();setZone();if(PAIR){var pc=pisces();koi.forEach(function(k){if(k.pair){k.pair.cx=pc.cx;k.pair.cy=pc.cy;k.pair.r=pc.r;k.pair.w=pc.w}});PAIR=pc}
    if(!bg)leaves.forEach(function(L){if(zoneGap(L.x,L.y)<L.r){var q=randIn(L.r+10);L.x=q.x;L.y=q.y}});buildGarden();buildWillow();render()})});
  document.addEventListener("visibilitychange",function(){tabOn=!document.hidden;setRun()});
  if("IntersectionObserver" in window){
    new IntersectionObserver(function(es){inView=es[0].isIntersecting;setRun()}).observe(section);
    new IntersectionObserver(function(es){document.body.classList.toggle("over-pond",es[0].isIntersecting)},{rootMargin:"-64px 0px 0px 0px"}).observe(section);
  }
  window.addEventListener("scroll",function(){if(bg&&!running&&W)render()},{passive:true});
  initGL();
  if("ResizeObserver" in window)new ResizeObserver(resize).observe(section);else window.addEventListener("resize",resize);
  resize();
})();
