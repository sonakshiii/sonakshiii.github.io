/* ANALYTICS — counts visits with GoatCounter (goatcounter.com): free, no cookies.

   Setup: put your GoatCounter code between the quotes below.
   If your dashboard is https://sona.goatcounter.com, the code is "sona".
   While it's empty, nothing is counted. */
var GOATCOUNTER_CODE = "sona11";

(function(){
  if(!GOATCOUNTER_CODE)return;

  // router.js announces every page with "pond:page", so we count those instead of the page load
  window.goatcounter={no_onload:true,no_events:true};
  var waiting=[];
  function count(what){
    if(window.goatcounter.count)window.goatcounter.count(what);
    else waiting.push(what);                        // GoatCounter is still loading
  }

  // pages: /home, /work, /about, /contact, /geospatial, /neuroimaging
  document.addEventListener("pond:page",function(e){
    count({path:"/"+e.detail,title:document.title});
  });

  // clicks on Resume, LinkedIn and email
  document.addEventListener("click",function(e){
    var a=e.target.closest("a[href]");if(!a)return;
    var to=a.getAttribute("href"),name=
      /\.pdf$/i.test(to)?"resume":
      /linkedin\.com/i.test(to)?"linkedin":
      /^mailto:/i.test(to)?"email":"";
    if(name)count({path:"click-"+name,title:"Clicked "+name,event:true});
  });

  var s=document.createElement("script");
  s.async=true;s.src="https://gc.zgo.at/count.js";
  s.dataset.goatcounter="https://"+GOATCOUNTER_CODE+".goatcounter.com/count";
  s.onload=function(){waiting.splice(0).forEach(count)};
  document.head.append(s);
})();
