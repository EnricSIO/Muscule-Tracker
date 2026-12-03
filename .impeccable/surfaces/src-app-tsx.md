---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: []
---

# Surface: Muscu Log app (all screens)

Mode: Operate. Phone at the gym, between sets, one hand. Planning screens outside the gym.
Job: show what to lift and why, log a set in a few taps, rest, finish; plan program and read progress.
User picks: redesign of the visual world, "carnet de salle" ambiance, direction A "feuille de programme", dark slate ground (ardoise), all 31 critique findings in scope, nothing off-limits except features and offline.

## Direction contract

THESIS: The app is the coach's program sheet, chalked on a slate: a ruled table of today's prescription, the line to do now marked in yellow chalk, and the coach's decisions written by hand beside each line. It refuses the dark-neon fitness dashboard (KPI tiles, sparklines, uniform rounded cards, one lime accent for everything).

OWN-WORLD: Slate ground (dark blue-grey, not black), chalk-white ink, ruled hairlines instead of cards, tabular grotesk numerals (Archivo), coach annotations in a handwritten face (Kalam) in chalk colours that each mean one thing: yellow = now / primary action, green = load goes up, white = hold, pink = back off / deload, blue = neutral coach note. Square-ish 6px corners, no shadows except real overlays, no sparkle glyph, no icon tiles.

STORY: The lifter opens the app, reads the sheet: session name, each exercise with load, sets×reps, RIR, and the coach's handwritten verdict; taps Commencer (always visible); during the session logs the highlighted set, sees done sets struck through with a chalk tick, rests with the countdown inside the card while Valider stays reachable; ends on records and "ce que je change la prochaine fois".

FIRST VIEWPORT: Top rule with program name and date, session name large (sentence case), one line of context (streak, strength trend) instead of tiles, the prescription table with ruled rows, first line highlighted, handwritten deltas right under each exercise name; sticky ink-on-chalk "Commencer la séance" bar above the bottom tab nav.

FORM: Coach's photocopied program sheet translated to slate and chalk; my grounded list position 6 of 7 (assigned); seed:7c1b810ffc2982a1. Raises: from crouwel-grid-specimen, the ruled table grid is the real structure (columns aligned across rows); from pop-culture-shelf-doujin-event-catalog, state is marked by hand (done struck through, current highlighted, ticks in chalk); from digital-design-canon-metro-typographic-tiles, chrome deleted: no cards where a ruled list works; from labanotation, length encodes time exactly (rest bar and cycle weeks proportional); from variable-font-specimen, hierarchy by scale contrast (huge numerals, small labels); terminal-yellow-wayfinding (competitive, kept as alternate): one colour reserved for one job, yellow only marks "now".

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
