/* The seven steps on the geospatial case study.
   Change step by clicking a name, using the arrows on the picture, pressing the left and right keys, or swiping the picture.
   Going past the last step returns to the first. On phones, tapping the open step closes it.
   Listens on the whole document, because js/router.js loads the pages later.
   Looks: css/case-studies/geospatial.css, part 13. */
(function(){
  "use strict";
  var phone=matchMedia("(max-width:860px)"),startX,startY,swipe;

  /* open one step (or none). "stay" is what the person touched: it keeps its place on a phone screen */
  function open(box,li,before,stay){
    box.querySelectorAll("img").forEach(function(img){img.loading="eager"});   /* ready before it is needed */
    Array.prototype.forEach.call(box.children,function(item){
      item.classList.toggle("on",item===li);
      item.querySelector("h3 button").setAttribute("aria-expanded",String(item===li));
    });
    if(phone.matches&&stay)scrollBy({top:stay.getBoundingClientRect().top-before,behavior:"instant"});
  }
  function move(box,by,focus){
    var all=Array.prototype.slice.call(box.children),now=all.indexOf(box.querySelector("li.on"));
    if(now<0)return;
    var li=all[(now+by+all.length)%all.length],before=all[now].querySelector(".gs-pic").getBoundingClientRect().top;
    open(box,li,before,li.querySelector(".gs-pic"));
    if(focus)li.querySelector(focus).focus({preventScroll:true});
  }

  document.addEventListener("click",function(e){
    var btn=e.target.closest&&e.target.closest("[data-steps] button");
    if(!btn)return;
    var box=btn.closest("[data-steps]"),li=btn.closest("li");
    if(btn.classList.contains("gs-nxt"))move(box,1,".gs-nxt");
    else if(btn.classList.contains("gs-prev"))move(box,-1,".gs-prev");
    else if(li.classList.contains("on")){if(phone.matches)open(box,null)}
    else open(box,li,btn.getBoundingClientRect().top,btn);
  });

  document.addEventListener("keydown",function(e){
    var by=e.key==="ArrowRight"?1:e.key==="ArrowLeft"?-1:0,box=by&&e.target.closest&&e.target.closest("[data-steps]");
    if(!box||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
    e.preventDefault();
    move(box,by,e.target.closest("h3")?"h3 button":by>0?".gs-nxt":".gs-prev");
  });

  document.addEventListener("touchstart",function(e){
    swipe=e.touches.length===1&&e.target.closest&&e.target.closest("[data-steps] .gs-pic");
    startX=e.touches[0].clientX;startY=e.touches[0].clientY;
  },{passive:true});
  document.addEventListener("touchend",function(e){
    if(!swipe)return;
    var x=e.changedTouches[0].clientX-startX,y=e.changedTouches[0].clientY-startY,box=swipe.closest("[data-steps]");
    swipe=null;
    if(Math.abs(x)>45&&Math.abs(x)>Math.abs(y)*1.5)move(box,x<0?1:-1);
  },{passive:true});

  /* if every step was closed on a small screen, open the first one again when the screen gets wide */
  phone.addEventListener("change",function(){
    if(!phone.matches)document.querySelectorAll("[data-steps]").forEach(function(box){
      if(!box.querySelector("li.on"))open(box,box.children[0]);
    });
  });
})();
