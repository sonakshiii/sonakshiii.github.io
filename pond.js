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
  var PAIR=null,PC={x:0,y:0,a:1,b:1},MAXR=10,Z={x0:0,y0:0,x1:0,y1:0},intro=section.querySelector(".pond-intro");

  function rand(a,b){return a+Math.random()*(b-a)}
  function seeded(s){return function(){s|=0;s=s+0x6D2B79F5|0;var t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
  function angDiff(a,b){var d=a-b;while(d>Math.PI)d-=TAU;while(d<-Math.PI)d+=TAU;return d}
  function clamp(v,a,b){return v<a?a:v>b?b:v}

  /* ---------- pond shape (rounded, slightly wobbly) ---------- */
  function edgeR(t){
    var c=Math.abs(Math.cos(t))/PC.a,s=Math.abs(Math.sin(t))/PC.b,N=small?5.5:3.6;
    return Math.pow(Math.pow(c,N)+Math.pow(s,N),-1/N)*(1+.03*Math.sin(3*t+1.3)+.022*Math.sin(5*t+.4)+.012*Math.sin(11*t+2));
  }
  function edgeGap(x,y){var dx=x-PC.x,dy=y-PC.y;return edgeR(Math.atan2(dy,dx))-Math.hypot(dx,dy)} // >0 inside
  function setGeom(){
    var mx=small?14:clamp(W*.04,36,70),top=small?60:66,bot=small?40:46;
    PC.x=W/2;PC.y=(top+H-bot)/2;PC.a=W/2-mx;PC.b=(H-bot-top)/2;
  }
  function setZone(){if(!intro)return;var s=section.getBoundingClientRect(),r=intro.getBoundingClientRect(),p=40;
    Z={x0:r.left-s.left-p,y0:r.top-s.top-p,x1:r.right-s.left+p,y1:r.bottom-s.top+p}}
  function zoneGap(x,y){var nx=clamp(x,Z.x0,Z.x1),ny=clamp(y,Z.y0,Z.y1);if(nx===x&&ny===y)return-Math.min(x-Z.x0,Z.x1-x,y-Z.y0,Z.y1-y);return Math.hypot(x-nx,y-ny)}
  function zoneAway(x,y){var nx=clamp(x,Z.x0,Z.x1),ny=clamp(y,Z.y0,Z.y1);if(nx===x&&ny===y)return Math.atan2(y-(Z.y0+Z.y1)/2,x-(Z.x0+Z.x1)/2);return Math.atan2(y-ny,x-nx)}
  function pondPath(c,grow){c.beginPath();for(var i=0;i<=200;i++){var t=i/200*TAU,r=edgeR(t)+grow;c.lineTo(PC.x+Math.cos(t)*r,PC.y+Math.sin(t)*r)}c.closePath()}

  /* ---------- water (WebGL) ---------- */
  var gl=null,uR,uT,uP,uD,uG,uZ,rbuf=new Float32Array(MAXR*4);
  var FS=[
    "precision highp float;",
    "uniform vec2 R;uniform float T;uniform float D;uniform vec4 P[10];uniform vec4 G;uniform vec4 Z;",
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
    " vec2 zc=(Z.xy+Z.zw)*.5,zh=(Z.zw-Z.xy)*.5;vec2 dq=abs(px-zc)-zh+70.;float sd=length(max(dq,0.))+min(max(dq.x,dq.y),0.)-70.;",
    " sd+=(nz(px/95.+vec2(T*.04,0.))-.5)*50.;float zm=(1.-smoothstep(-30.,190.,sd))*step(1.,Z.z-Z.x);zm=zm*zm*(3.-2.*zm);",
    " vec3 dc=mix(vec3(.03,.19,.20),vec3(.05,.25,.25),uv.y)*mix(.85,1.15,fl.r)+vec3(.5,.85,.8)*cs*.13+vec3(.7,1.,1.)*ring*.05;",
    " col=mix(col,dc,zm*.93);",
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
    uR=gl.getUniformLocation(pr,"R");uT=gl.getUniformLocation(pr,"T");uP=gl.getUniformLocation(pr,"P");uD=gl.getUniformLocation(pr,"D");uG=gl.getUniformLocation(pr,"G");uZ=gl.getUniformLocation(pr,"Z");
  }
  function drawWater(){
    if(!gl)return;rbuf.fill(0);
    for(var i=0;i<ripples.length;i++){var r=ripples[i];rbuf[i*4]=r.x;rbuf[i*4+1]=r.y;rbuf[i*4+2]=r.t;rbuf[i*4+3]=r.s}
    gl.viewport(0,0,glc.width,glc.height);
    gl.uniform2f(uR,glc.width,glc.height);gl.uniform1f(uT,now);gl.uniform1f(uD,GDPR);gl.uniform4fv(uP,rbuf);gl.uniform4f(uG,PC.x,PC.y,PC.a,PC.b);gl.uniform4f(uZ,Z.x0,Z.y0,Z.x1,Z.y1);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }
  function ripple(x,y,s){ripples.push({x:x,y:y,t:now,s:s});if(ripples.length>MAXR)ripples.shift()}

  /* ---------- koi ---------- */
  var FIN_W="rgba(255,250,244,.5)",FIN_O="rgba(255,196,150,.5)";
  var SKINS=[
    {base:"#fffaf3",fin:FIN_W,spots:["#ec5a28"],n:[2,4]},                // kohaku
    {base:"#f37a2e",fin:FIN_O,spots:["#fff4e6"],n:[1,2],long:true},     // orange butterfly
    {base:"#fffaf3",fin:FIN_W,spots:["#ec5a28","#ec5a28","#24262b"],n:[3,5]}, // sanke
    {base:"#f5f0e6",fin:FIN_W,spots:[],n:[0,0],long:true},              // platinum
    {base:"#fffaf3",fin:FIN_W,spots:["#ec5a28"],n:[2,3]},                // kohaku
    {base:"#f4a531",fin:"rgba(255,220,150,.5)",spots:[],n:[0,0]},       // yamabuki
    {base:"#fffaf3",fin:FIN_W,spots:[],n:[0,0],tancho:true},             // tancho
    {base:"#ef6a2a",fin:FIN_O,spots:["#fff4e6"],n:[0,2]}                 // orange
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
    var steer=0,urg=0,best=null,bd=1e9;
    for(var i=0;i<foods.length;i++){var f=foods[i],d=Math.hypot(f.x-this.x,f.y-this.y);if(d<bd){bd=d;best=f}}
    if(best&&bd<Math.max(W,H)*.55&&zoneGap(best.x,best.y)>0){steer=angDiff(Math.atan2(best.y-this.y,best.x-this.x),this.a);urg=1;if(bd<this.len*.13)eat(best)}
    else if(this.pair){var P=this.pair,th=now*P.w+P.ph,tx=P.cx+Math.cos(th)*P.r,ty=P.cy+Math.sin(th)*P.r*.86;
      steer=angDiff(Math.atan2(ty-this.y,tx-this.x),this.a)*2;urg=Math.hypot(tx-this.x,ty-this.y)>P.r*.9?.6:0}
    else{if(Math.random()<dt*.45)this.turnT=rand(-.75,.75);this.turn+=(this.turnT-this.turn)*Math.min(1,dt*1.5);steer=this.turn*.6}
    if(!this.pair&&PAIR){var pdx=this.x-PAIR.cx,pdy=this.y-PAIR.cy,pd=Math.hypot(pdx,pdy),pr=PAIR.r*3.2;if(pd<pr&&!urg)steer+=angDiff(Math.atan2(pdy,pdx),this.a)*(1-pd/pr)*2}
    var zg=zoneGap(this.x,this.y);if(zg<this.len*1.1)steer+=angDiff(zoneAway(this.x,this.y),this.a)*clamp(1-zg/(this.len*1.1),0,1.5)*3;
    var m=this.len*1.1,g=edgeGap(this.x,this.y),e=clamp(1-g/m,0,1.6);
    if(e>0)steer+=angDiff(Math.atan2(PC.y-this.y,PC.x-this.x),this.a)*e*2.2;
    for(var j=0;j<koi.length;j++){var o=koi[j];if(o===this)continue;var dx=this.x-o.x,dy=this.y-o.y,dd=Math.hypot(dx,dy);
      if(dd<this.len*.45&&dd>0)steer+=angDiff(Math.atan2(dy,dx),this.a)*.35*(1-dd/(this.len*.45))*(urg?.3:1)}
    var mt=(urg||this.pair?2.8:1.3)*dt;this.a+=clamp(steer,-mt,mt);
    this.spd+=((urg?2.3:1)*this.base-this.spd)*Math.min(1,dt*1.6);
    this.phase+=dt*(this.spd/this.len)*10;
    var sa=this.a+Math.sin(this.phase)*.16;
    this.x+=Math.cos(sa)*this.spd*dt;this.y+=Math.sin(sa)*this.spd*dt;
    var p=this.p;p[0].x=this.x;p[0].y=this.y;
    for(var s=1;s<this.n;s++){var ax=p[s].x-p[s-1].x,ay=p[s].y-p[s-1].y,l=Math.hypot(ax,ay)||1;p[s].x=p[s-1].x+ax/l*this.seg;p[s].y=p[s-1].y+ay/l*this.seg}
  };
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
    var e=this.p[this.n-1],a=this.dir(this.n-1)+Math.PI,L=this.len*(this.skin.long?1.35:1),sw=Math.sin(this.phase+1.8)*.45;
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
  function drop(x,y){ripple(x,y,1);for(var i=0;i<3;i++)foods.push({x:x+rand(-14,14),y:y+rand(-14,14),born:now,r:rand(2.4,3.3)});if(foods.length>30)foods.splice(0,foods.length-30)}
  function eat(f){var i=foods.indexOf(f);if(i>-1){foods.splice(i,1);ripple(f.x,f.y,.35)}}
  function drawFood(c){
    for(var i=0;i<foods.length;i++){var f=foods[i];c.globalAlpha=clamp((18-(now-f.born))/2,0,1);
      c.fillStyle="rgba(10,40,36,.3)";c.beginPath();c.arc(f.x+3,f.y+4,f.r,0,TAU);c.fill();
      c.fillStyle="#b9824c";c.beginPath();c.arc(f.x,f.y,f.r,0,TAU);c.fill();
      c.fillStyle="rgba(255,236,200,.85)";c.beginPath();c.arc(f.x-f.r*.35,f.y-f.r*.35,f.r*.35,0,TAU);c.fill()}
    c.globalAlpha=1;
  }

  /* ---------- lotus leaves ---------- */
  function Leaf(x,y,r){
    this.x=x;this.y=y;this.r=r;this.rot=rand(0,TAU);this.vr=rand(-.03,.03);this.vx=rand(-1.5,1.5);this.vy=rand(-1,1);
    this.edge=[];for(var i=0;i<28;i++)this.edge.push(1+rand(-.035,.035));
    this.drops=[];var nd=Math.floor(rand(1,4));for(var k=0;k<nd;k++){var a=rand(0,TAU),d=rand(.2,.7)*r;this.drops.push({x:Math.cos(a)*d,y:Math.sin(a)*d,r:rand(1.8,4.2)*U})}
    this.hue=rand(88,104);
  }
  Leaf.prototype.update=function(dt){
    this.rot+=this.vr*dt;this.x+=this.vx*dt;this.y+=this.vy*dt;
    var zg=zoneGap(this.x,this.y);if(zg<this.r*1.2){var za=zoneAway(this.x,this.y);this.vx+=Math.cos(za)*dt*6;this.vy+=Math.sin(za)*dt*6}
    var g=edgeGap(this.x,this.y);if(g<this.r*.4){var a=Math.atan2(PC.y-this.y,PC.x-this.x);this.vx+=Math.cos(a)*dt*3;this.vy+=Math.sin(a)*dt*3}
    this.vx=clamp(this.vx,-3,3);this.vy=clamp(this.vy,-3,3);
  };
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

  /* ---------- lotus blooms ---------- */
  function Bloom(leaf,ox,oy,s){this.leaf=leaf;this.ox=ox;this.oy=oy;this.s=s;this.ph=rand(0,TAU);this.x=0;this.y=0;
    var ps=[],rings=[{n:8,l:1,w:.36,o:0},{n:7,l:.82,w:.34,o:.4},{n:6,l:.6,w:.32,o:.15}];
    rings.forEach(function(rg,ri){for(var k=0;k<rg.n;k++){var a=k/rg.n*TAU+rg.o+rand(-.08,.08);ps.push({a:a,l:rg.l*rand(.92,1.06),w:rg.w,ri:ri,key:Math.sin(a)*(1.2-ri*.3)})}});
    ps.push({center:true,key:0});ps.sort(function(a,b){return a.key-b.key});this.ps=ps}
  Bloom.prototype.update=function(){var L=this.leaf;if(L){this.x=L.x+this.ox;this.y=L.y+this.oy}};
  Bloom.prototype.draw=function(c){
    var s=this.s,b=Math.sin(now*.9+this.ph)*.02;c.save();c.translate(this.x,this.y);
    c.fillStyle="rgba(8,40,34,.25)";c.beginPath();c.ellipse(s*.25,s*.35,s*.95,s*.6,0,0,TAU);c.fill();
    for(var i=0;i<this.ps.length;i++){var p=this.ps[i];
      if(p.center){c.save();c.scale(1,.72);c.fillStyle="#f5d24e";c.beginPath();c.arc(0,-s*.05,s*.2,0,TAU);c.fill();
        c.fillStyle="#cfdc72";c.beginPath();c.arc(0,-s*.07,s*.11,0,TAU);c.fill();
        c.fillStyle="#fbe68a";for(var k=0;k<12;k++){var a=k/12*TAU;c.beginPath();c.arc(Math.cos(a)*s*.16,-s*.05+Math.sin(a)*s*.16,s*.025,0,TAU);c.fill()}
        c.restore();continue}
      var L=p.l*s,w=p.w*s;c.save();c.translate(0,-p.ri*s*.1);c.scale(1,.72);c.rotate(p.a+b);
      var g=c.createLinearGradient(0,0,L,0);g.addColorStop(0,"#fff7f6");g.addColorStop(.55,"#f9c4d6");g.addColorStop(1,"#ef85ad");
      c.fillStyle=g;c.beginPath();c.moveTo(0,0);c.bezierCurveTo(L*.3,-w,L*.78,-w*.85,L,0);c.bezierCurveTo(L*.78,w*.85,L*.3,w,0,0);c.fill();
      c.strokeStyle="rgba(210,90,130,.22)";c.lineWidth=.8;c.stroke();
      c.beginPath();c.moveTo(L*.1,0);c.lineTo(L*.85,0);c.strokeStyle="rgba(230,120,160,.18)";c.stroke();
      c.restore()}
    c.restore();
  };

  /* ---------- floating petals ---------- */
  function Petal(){this.reset(true)}
  Petal.prototype.reset=function(any){var q=randIn(10);this.x=q.x;this.y=q.y;
    this.rot=rand(0,TAU);this.vr=rand(-.25,.25);this.vx=rand(-5,5);this.vy=rand(-3,3);this.s=rand(7,12)*U;this.tone=rand(0,1)};
  Petal.prototype.update=function(dt){this.x+=this.vx*dt;this.y+=this.vy*dt;this.rot+=this.vr*dt;if(edgeGap(this.x,this.y)<6||zoneGap(this.x,this.y)<10){this.vx*=-1;this.vy*=-1;this.x+=this.vx*dt*2;this.y+=this.vy*dt*2}};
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
  function flowers(f,cx,cy,R,cols,rnd){
    if(zoneGap(cx,cy)<R+60*U)return;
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

  /* ---------- scene setup ---------- */
  function randIn(pad){for(var k=0;k<300;k++){var x=rand(0,W),y=rand(0,H);if(edgeGap(x,y)>pad&&zoneGap(x,y)>pad)return{x:x,y:y}}return{x:Z.x1+60,y:PC.y}}
  function pisces(){var r=small?52:78*U;var cx=small?PC.x:Math.max(Z.x1+r*2.2,PC.x+PC.a*.3),cy=small?Math.min(PC.y-PC.b*.3,Z.y0-r*1.8):PC.y+PC.b*.05;
    return{cx:cx,cy:cy,r:r,len:small?90:140*U,w:(small?30:38)/r}}
  function populate(){
    koi=[];leaves=[];blooms=[];petals=[];foods=[];
    var nK=small?6:10;for(var i=0;i<nK;i++){var p=randIn(80);koi.push(new Koi(p.x,p.y,rand(small?54:72,small?92:130),SKINS[i%SKINS.length]))}
    var pc=pisces(),A=new Koi(pc.cx+pc.r,pc.cy,pc.len,{base:"#f37a2e",fin:FIN_O,spots:["#fff4e6"],n:[1,1],long:true}),B=new Koi(pc.cx-pc.r,pc.cy,pc.len,{base:"#fffaf3",fin:FIN_W,spots:["#ec5a28"],n:[2,2],long:true});
    A.pair=B.pair=null;PAIR={cx:pc.cx,cy:pc.cy,r:pc.r,w:pc.w};A.pair={cx:pc.cx,cy:pc.cy,r:pc.r,w:pc.w,ph:0};B.pair={cx:pc.cx,cy:pc.cy,r:pc.r,w:pc.w,ph:Math.PI};koi.push(A,B);
    function clusterAt(cx,cy,count,rmin,rmax){var made=[];for(var k=0;k<count;k++){var a=rand(0,TAU),d=rand(0,rmax*1.6),x=cx+Math.cos(a)*d,y=cy+Math.sin(a)*d;
      if(edgeGap(x,y)<10||zoneGap(x,y)<rmax)continue;var L=new Leaf(x,y,rand(rmin,rmax));leaves.push(L);made.push(L)}return made}
    var s=small?.6:1,TL=clusterAt(small?PC.x-PC.a*.5:PC.x-PC.a*.05,PC.y-PC.b*.6,small?5:9,26*s,52*s),BR=clusterAt(PC.x+PC.a*.6,PC.y+PC.b*.5,small?4:7,24*s,48*s);
    var MR=clusterAt(PC.x+PC.a*.85,PC.y+PC.b*.05,small?2:3,22*s,40*s);
    [TL[0],TL[2],BR[1],MR[0]].forEach(function(L,i){if(!L)return;blooms.push(new Bloom(L,L.r*.55,-L.r*.3,(small?20:30)*U*(i%2?.85:1)))});
    for(var j=0;j<(small?10:18);j++)petals.push(new Petal());
  }
  function resize(){
    var r=section.getBoundingClientRect(),nw=Math.round(r.width),nh=Math.round(r.height);
    if(!nw||!nh)return;var first=!W,sx=W?nw/W:1,sy=H?nh/H:1;W=nw;H=nh;small=W<700;U=clamp(Math.min(W/1300,H/800),.6,1.15);
    DPR=Math.min(window.devicePixelRatio||1,2);GDPR=Math.min(window.devicePixelRatio||1,1.25);
    cv.width=W*DPR;cv.height=H*DPR;glc.width=Math.round(W*GDPR);glc.height=Math.round(H*GDPR);
    setGeom();setZone();
    if(!first){var pc=pisces();koi.forEach(function(k){if(k.pair){k.pair.cx=pc.cx;k.pair.cy=pc.cy;k.pair.r=pc.r;k.pair.w=pc.w}});PAIR=pc}
    if(first)populate();else[koi,leaves,petals].forEach(function(list){list.forEach(function(o){o.x*=sx;o.y*=sy;if(o.p)o.p.forEach(function(q){q.x*=sx;q.y*=sy})})});
    buildGarden();buildWillow();blooms.forEach(function(b){b.update()});render();setRun();
  }

  /* ---------- loop ---------- */
  function update(dt){
    koi.forEach(function(k){k.update(dt)});leaves.forEach(function(l){l.update(dt)});blooms.forEach(function(b){b.update()});petals.forEach(function(p){p.update(dt)});
    foods=foods.filter(function(f){return now-f.born<18});
  }
  function render(){
    drawWater();
    var c=ctx;c.setTransform(DPR,0,0,DPR,0,0);c.clearRect(0,0,W,H);
    drawSwirl(c);koi.forEach(function(k){k.shadow(c)});koi.forEach(function(k){k.draw(c)});
    drawFood(c);
    leaves.forEach(function(l){l.shadow(c)});petals.forEach(function(p){p.draw(c)});
    leaves.forEach(function(l){l.draw(c)});blooms.forEach(function(b){b.draw(c)});
    deepShade(c);
    if(flora)c.drawImage(flora,0,0,W,H);
    drawWillow(c);
  }
  function rr(c,x0,y0,x1,y1,r){c.beginPath();c.moveTo(x0+r,y0);c.arcTo(x1,y0,x1,y1,r);c.arcTo(x1,y1,x0,y1,r);c.arcTo(x0,y1,x0,y0,r);c.arcTo(x0,y0,x1,y0,r);c.closePath()}
  function deepShade(c){ // feathered "deep end": anything drifting under the text dims, so contrast always holds
    if(Z.x1<=Z.x0)return;c.save();c.fillStyle="rgba(6,42,42,.125)";
    for(var k=0;k<15;k++){var d=-80+k*8;rr(c,Z.x0+d+18,Z.y0+d+18,Z.x1-d-18,Z.y1-d-18,Math.max(30,110-k*5));c.fill()}
    c.restore()}
  function drawSwirl(c){if(!PAIR)return;var r=PAIR.r;c.save();c.translate(PAIR.cx,PAIR.cy);c.scale(1,.86);
    var g=c.createRadialGradient(0,0,r*.4,0,0,r*1.7);g.addColorStop(0,"rgba(255,244,220,0)");g.addColorStop(.55,"rgba(255,244,220,.16)");g.addColorStop(1,"rgba(255,244,220,0)");
    c.fillStyle=g;c.beginPath();c.arc(0,0,r*1.7,0,TAU);c.fill();
    c.rotate(now*PAIR.w*.5);c.strokeStyle="rgba(255,250,235,.22)";c.lineWidth=1.5;c.setLineDash([2,10]);c.beginPath();c.arc(0,0,r*1.25,0,TAU);c.stroke();c.restore()}
  function frame(ts){if(!running)return;var dt=Math.min(.05,(ts-lastTs)/1000||0);lastTs=ts;now+=dt;update(dt);render();requestAnimationFrame(frame)}
  function setRun(){var go=!paused&&inView&&tabOn&&W>0;if(go&&!running){running=true;lastTs=performance.now();requestAnimationFrame(frame)}else if(!go)running=false}

  /* ---------- interaction ---------- */
  function local(e){var r=section.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}
  section.addEventListener("pointerdown",function(e){
    if(e.target.closest("button,a,.pond-intro"))return;var p=local(e);if(edgeGap(p.x,p.y)<4||zoneGap(p.x,p.y)<0)return;
    if(paused){paused=false;setRun()}
    drop(p.x,p.y);if(!running)render();
  });
  var lastMove=0;
  section.addEventListener("pointermove",function(e){
    if(!running||now-lastMove<.14||e.target.closest("button,a,.pond-intro"))return;var p=local(e);if(edgeGap(p.x,p.y)<4)return;lastMove=now;ripple(p.x,p.y,.2);
  });
  document.addEventListener("visibilitychange",function(){tabOn=!document.hidden;setRun()});
  if("IntersectionObserver" in window){
    new IntersectionObserver(function(es){inView=es[0].isIntersecting;setRun()}).observe(section);
    new IntersectionObserver(function(es){document.body.classList.toggle("over-pond",es[0].isIntersecting)},{rootMargin:"-64px 0px 0px 0px"}).observe(section);
  }
  initGL();
  if("ResizeObserver" in window)new ResizeObserver(resize).observe(section);else window.addEventListener("resize",resize);
  resize();
})();
