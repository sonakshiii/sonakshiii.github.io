(function(){
  // Pages live in the address bar as #work, #about, #contact, #geospatial, #neuroimaging (Home has none).
  // Home + Contact = full pond, Work + About = pond banner + a <main class="view">, case studies = their own <main>.
  var titles={home:"Sonakshi Jamadhiar",work:"Work · Sonakshi Jamadhiar",about:"About · Sonakshi Jamadhiar",contact:"Contact · Sonakshi Jamadhiar",
    geospatial:"Geospatial UX research · Sonakshi Jamadhiar",neuroimaging:"Clinical brain-mapping reports · Sonakshi Jamadhiar"};
  var section={geospatial:"work",neuroimaging:"work"}, first=true;
  function show(){
    var h=(location.hash||"").replace("#","");
    var v=titles[h]?h:"home";
    document.body.setAttribute("data-page",v);
    document.documentElement.setAttribute("data-page",v);
    document.querySelectorAll(".view").forEach(function(el){el.classList.toggle("on",el.id==="v-"+v)});
    document.querySelectorAll(".pond-intro").forEach(function(el){el.hidden=el.getAttribute("data-for")!==v});
    document.querySelectorAll("[data-nav]").forEach(function(a){
      if(a.getAttribute("data-nav")===(section[v]||v))a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");
    });
    document.title=titles[v];
    window.scrollTo(0,0);
    document.dispatchEvent(new CustomEvent("pond:page",{detail:v}));
    // move keyboard / screen-reader focus to the new page's heading (not on first load)
    if(!first){var hd=document.querySelector('.pond-intro[data-for="'+v+'"] h1')||document.querySelector("#v-"+v+" h1");
      if(hd){if(!hd.hasAttribute("tabindex"))hd.setAttribute("tabindex","-1");hd.focus({preventScroll:true})}}
    first=false;
  }
  // wide diagrams that scroll sideways on small screens can be scrolled with the keyboard too
  document.querySelectorAll("figure .scroll").forEach(function(el){
    var cap=el.closest("figure").querySelector("figcaption");
    el.setAttribute("tabindex","0");el.setAttribute("role","region");
    el.setAttribute("aria-label",(cap?cap.textContent:"Diagram")+" (scrolls sideways)");
  });
  // clicking the link for the page you're already on takes you back to its top
  document.addEventListener("click",function(e){
    var a=e.target.closest('a[href^="#"]');if(!a)return;
    var want=a.getAttribute("href").slice(1)||"home",cur=(location.hash||"").slice(1)||"home";
    if(want===cur){e.preventDefault();window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})}
  });
  window.addEventListener("hashchange",show); show();
})();
