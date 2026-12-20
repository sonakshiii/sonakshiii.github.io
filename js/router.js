/* ROUTER — shows one page at a time and loads each page's HTML from its own file.

   Addresses: #work, #about, #contact, #geospatial, #neuroimaging (Home has none).
   A page is either
     • text on the pond:   <div class="pond-intro" data-for="NAME"> in index.html (Home, Contact), or
     • its own file:       <main class="view" id="v-NAME" data-src="path/to/file.html"> in index.html.
   Nothing here needs editing to add a page; add the <main> line in index.html and the file.

   Note: pages load with fetch(), so open the site through Live Server (or the live site), not by
   double-clicking index.html. */
(function(){
  var first=true, token=0;

  function viewFor(name){return document.getElementById("v-"+name)}
  function introFor(name){return document.querySelector('.pond-intro[data-for="'+name+'"]')}
  function exists(name){return !!name && !!(viewFor(name)||introFor(name))}

  // Fetch a page's file once and put it inside its <main>.
  function load(view){
    if(!view||!view.dataset.src||view.dataset.loaded)return Promise.resolve();
    if(!view._loading){
      view._loading=fetch(view.dataset.src,{cache:"no-cache"})
        .then(function(r){if(!r.ok)throw new Error(r.status+" "+view.dataset.src);return r.text()})
        .then(function(html){view.innerHTML=html;view.dataset.loaded="1";enhance(view)})
        .catch(function(err){
          view._loading=null;
          console.error("Couldn't load",view.dataset.src,err);
          view.innerHTML='<div class="wrap load-error"><p>This page didn\u2019t load. Refresh to try again.'+
            (location.protocol==="file:"?" (Open the site with Live Server: pages can\u2019t load from a file on your computer.)":"")+'</p></div>';
        });
    }
    return view._loading;
  }

  // Extras applied to freshly loaded page content.
  function enhance(root){
    // wide diagrams that scroll sideways on small screens can be scrolled with the keyboard too
    root.querySelectorAll("figure .scroll").forEach(function(el){
      var cap=el.closest("figure").querySelector("figcaption");
      el.setAttribute("tabindex","0");el.setAttribute("role","region");
      el.setAttribute("aria-label",(cap?cap.textContent:"Diagram")+" (scrolls sideways)");
    });
  }

  function show(){
    var h=(location.hash||"").slice(1);
    var name=exists(h)?h:"home", view=viewFor(name), intro=introFor(name), mine=++token;

    load(view).then(function(){
      if(mine!==token)return;                       // another link was clicked while this one loaded
      document.body.setAttribute("data-page",name);
      document.documentElement.setAttribute("data-page",name);
      if(view&&view.classList.contains("case-study"))document.body.setAttribute("data-kind","case-study");
      else document.body.removeAttribute("data-kind");
      document.querySelectorAll(".view").forEach(function(el){el.classList.toggle("on",el===view)});
      document.querySelectorAll(".pond-intro").forEach(function(el){el.hidden=el!==intro});
      var section=(view&&view.dataset.section)||name;
      document.querySelectorAll("[data-nav]").forEach(function(a){
        if(a.getAttribute("data-nav")===section)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");
      });
      document.title=(view||intro).dataset.title||"Sonakshi Jamadhiar";
      window.scrollTo(0,0);
      document.dispatchEvent(new CustomEvent("pond:page",{detail:name}));
      // move keyboard / screen-reader focus to the new page's heading (not on first load)
      if(!first){
        var hd=(intro||view).querySelector("h1");
        if(hd){if(!hd.hasAttribute("tabindex"))hd.setAttribute("tabindex","-1");hd.focus({preventScroll:true})}
      }
      first=false;
    });
  }

  // clicking the link for the page you're already on takes you back to its top
  document.addEventListener("click",function(e){
    var a=e.target.closest('a[href^="#"]');if(!a)return;
    var want=a.getAttribute("href").slice(1)||"home",cur=(location.hash||"").slice(1)||"home";
    if(want===cur){e.preventDefault();window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})}
  });

  window.addEventListener("hashchange",show);
  show();

  // once the first page is up, quietly load the rest so later clicks are instant
  var idle=window.requestIdleCallback||function(f){setTimeout(f,800)};
  window.addEventListener("load",function(){idle(function(){document.querySelectorAll(".view[data-src]").forEach(load)})});
})();
