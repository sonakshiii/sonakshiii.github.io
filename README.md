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
js/
  router.js                 shows one page at a time, loads each page's file
  pond.js                   the koi pond animation
assets/
  pond/                     pond texture
  geospatial/               images for the drone-mapping case study
  neuroimaging/             images for the brain-mapping case study
  portrait.jpg              About page photo
Sonakshi_Jamadhiar_Resume.pdf
```

## The rule that keeps things from breaking

Each page's CSS file only touches that page. Every rule in it starts with the page's id
(`#v-geospatial`, `#v-work`, …) or `[data-page="…"]`. Follow that and changing one page can't affect another.

`css/case-study.css` is the one shared file for case studies. Change it only if you want **every**
case study to change.

## Common jobs

**Edit a case study's text or images:** open `case-studies/<name>.html`. Put its images in `assets/<name>/`.

**Change a case study's colours:** open `css/case-studies/<name>.css` and change the variables at the top
(`--paper`, `--ink`, `--accent`, `--cs-head-bg`…). The full list, with what each one colours, is at the top of `css/case-study.css`.

**Add a new case study (for example "fintech"):**
1. Copy `case-studies/neuroimaging.html` to `case-studies/fintech.html` and write the new content.
2. Copy `css/case-studies/neuroimaging.css` to `css/case-studies/fintech.css`, then replace `neuroimaging` with `fintech` inside it.
3. In `index.html`, add the stylesheet next to the other case-study lines:
   `<link rel="stylesheet" href="css/case-studies/fintech.css?v=1">`
   and the page next to the other case-study `<main>` lines:
   `<main class="view case-study" id="v-fintech" data-section="work" data-src="case-studies/fintech.html" data-title="Fintech · Sonakshi Jamadhiar"></main>`
4. Add a card for it in `pages/work.html` (copy an `<article class="proj">` block) linking to `#fintech`.

**Add a project card to Work:** copy an `<article class="proj">` block in `pages/work.html`. Give every second card `class="proj flip"` so the image alternates sides.

## After changing CSS or JS

Browsers keep old copies. In `index.html`, bump the number on the line for the file you changed
(`css/nav.css?v=1` → `?v=2`) so everyone gets the new version. Page HTML files don't need this.
