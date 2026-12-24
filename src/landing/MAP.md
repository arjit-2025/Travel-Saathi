# src/landing/ (builds site/index.html) map

Made by `tools/build.py` on every build; don't edit by hand. Pieces are glued in this order into the page.

## js

| file | lines | inside |
| --- | ---: | --- |
| js/opening.js | 10 | - |
| js/page.js | 60 | - |
| js/story.js | 98 | - |

## css

| file | lines | inside |
| --- | ---: | --- |
| css/000-tokens-base.css | 57 | weak on purpose (:where): the dark-mode list in 120-look must be able to give a light box that is a link its navy words |
| css/010-header.css | 15 | Header; where the bar is too narrow for all of it (large text, small phones), the name gives way: it falls onto a second line, out of sight |
| css/020-buttons.css | 18 | Buttons, chips and small labels |
| css/030-hero.css | 35 | Hero: the headline, a real search and the app on a phone; The cobalt panel (v37), as at the top of the app: outlined in navy with a hard shadow, white words; the select fills its whole field, so a tap anywhere on it opens the list; the small label and the icon lie on top; side by side there's no roo |
| css/040-phone.css | 69 | The app on a phone: an example drawn in HTML, so it stays sharp and matches the real app |
| css/050-trust.css | 22 | The basics, in one band under the hero |
| css/060-sections.css | 90 | Sections: headings, safety, routes, FAQ and contact, the closing band; Safety: the cobalt band, with each point on its own cream card (v37); Routes; FAQ and contact; The closing band |
| css/070-footer.css | 12 | Footer |
| css/100-story.css | 95 | the map; the phone's road beside the steps |
| css/110-reduced-motion.css | 3 | - |
| css/120-look.css | 62 | type; buttons and chips: outlined, with hard shadows that press in; on the cobalt hero: see-through chips with white words; boxes inside keep navy shadows, also in dark mode; a dashed route ring turning slowly behind the headline; the story map and its speech bubble; the marked words: an orange mark |
| css/125-touch.css | 11 | - |
