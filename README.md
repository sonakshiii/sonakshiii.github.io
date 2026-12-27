# sona's website!!!
 
Live at [sonakshijamadhiar.com](https://sonakshijamadhiar.com) (GitHub Pages).
To preview locally, open the folder in VS Code and use **Live Server**. Double-clicking `index.html` won't work, because pages are loaded from their own files.
 
## Where things live
 
```
index.html                  the shell: top bar, koi pond, Home + Contact text, and one <main> per page
pages/
  work.html                 Work page (project cards)
  about.html                About page
case-studies/
  geospatial.html           drone-mapping UX research + UAT
  neuroimaging.html         clinical brain-mapping reports
  pgplanning.html           county planning website: card sort + new navigation
css/
  base.css                  colours, fonts, basics shared by every page
  nav.css                   top bar
  pond.css                  the pond + Home / Contact text
  editorial.css             shared look for Work + About
  pages/work.css            Work page only
  pages/about.css           About page only
  case-study.css            building blocks every case study uses (header, sections, figures, tables)
  case-studies/
    geospatial.css          earth theme for the drone-mapping case study only
    neuroimaging.css        theme for the brain-mapping case study only
    pgplanning.css          theme for the pgplanning case study only (same water, yellow accent)
js/
  router.js                 shows one page at a time, loads each page's file
  pond.js                   the koi pond animation
assets/
  pond/                     pond texture
  geospatial/               images for the drone-mapping case study
  neuroimaging/             images for the brain-mapping case study
  pgplanning/               images for the pgplanning case study
  portrait.jpg              About page photo
Sonakshi_Jamadhiar_Resume.pdf
```
 
