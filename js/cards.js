/* "See all 30 cards" on the pgplanning case study.
   Opens and closes any block marked data-cards. Listens on the whole document, because js/router.js loads the pages later.
   Looks: css/case-studies/pgplanning.css (.gs-cards). */
(function(){
  "use strict";
  document.addEventListener("click",function(e){
    var btn=e.target.closest&&e.target.closest("[data-cards] button");
    if(!btn)return;
    var box=btn.closest("[data-cards]"),list=box.querySelector("ul");
    var calm=matchMedia("(prefers-reduced-motion: reduce)").matches;
    var open=!box.classList.contains("is-open");

    clearTimeout(box._timer);
    list.style.maxHeight=list.offsetHeight+"px";      // start from the height it has now
    box.classList.toggle("is-open",open);
    btn.setAttribute("aria-expanded",String(open));
    btn.querySelector("span").textContent=open?btn.dataset.less:btn.dataset.more;
    list.offsetHeight;                                // let the browser register that height first
    list.style.maxHeight=open?list.scrollHeight+"px":"";
    if(open)box._timer=setTimeout(function(){list.style.maxHeight="none"},calm?0:650);   // then follow the window size
    else if(box.getBoundingClientRect().top<0)window.scrollTo({top:box.getBoundingClientRect().top+window.scrollY-100,behavior:calm?"auto":"smooth"});   // don't leave the reader further down the page
  });
})();
