---
name: Muscu Log
description: The coach's program sheet, chalked on a slate. A French strength-training PWA used one-handed between sets.
colors:
  slate: "#252b2d"
  slate-deep: "#1d2224"
  slate-raised: "#2e3538"
  chalk: "#ecebe3"
  chalk-faded: "#a9aea9"
  chalk-struck: "#c9cdc8"
  rule: "rgba(236, 235, 227, 0.16)"
  rule-strong: "rgba(236, 235, 227, 0.62)"
  chalk-yellow: "#f1df5f"
  chalk-yellow-pressed: "#e3d04d"
  on-yellow: "#1d2224"
  chalk-yellow-soft: "rgba(241, 223, 95, 0.14)"
  chalk-green: "#a3d99c"
  chalk-green-soft: "rgba(163, 217, 156, 0.12)"
  chalk-pink: "#f2a291"
  chalk-pink-soft: "rgba(242, 162, 145, 0.12)"
  chalk-blue: "#a7c8ee"
  chalk-blue-soft: "rgba(167, 200, 238, 0.11)"
  scrim: "rgba(15, 18, 19, 0.72)"
typography:
  display:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "46px"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "34px"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.015em"
  section-head:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.01em"
  body:
    fontFamily: "Archivo, system-ui, -apple-system, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0.005em"
    fontFeature: "tnum"
  numeral-load:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
  numeral-entry:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "38px"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.03em"
    fontFeature: "tnum"
  label:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.2
  column-head:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.04em"
  hand:
    fontFamily: "Kalam, 'Segoe Print', cursive"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.2
rounded:
  hair: "2px"
  sm: "4px"
  md: "6px"
  lg: "8px"
  sheet: "12px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  gutter: "18px"
  section: "30px"
  nav-height: "64px"
components:
  button-primary:
    backgroundColor: "{colors.chalk-yellow}"
    textColor: "{colors.on-yellow}"
    rounded: "{rounded.md}"
    padding: "12px 18px"
    height: "48px"
  button-primary-active:
    backgroundColor: "{colors.chalk-yellow-pressed}"
    textColor: "{colors.on-yellow}"
  button-primary-big:
    backgroundColor: "{colors.chalk-yellow}"
    textColor: "{colors.on-yellow}"
    typography: "{typography.title}"
    rounded: "{rounded.md}"
    padding: "16px"
    height: "56px"
    width: "100%"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.chalk}"
    rounded: "{rounded.md}"
    padding: "12px 18px"
    height: "48px"
  button-danger:
    backgroundColor: "transparent"
    textColor: "{colors.chalk-pink}"
    rounded: "{rounded.md}"
    padding: "12px 18px"
  chip:
    backgroundColor: "transparent"
    textColor: "{colors.chalk}"
    rounded: "{rounded.md}"
    padding: "9px 13px"
    height: "44px"
  chip-selected:
    backgroundColor: "{colors.chalk}"
    textColor: "{colors.on-yellow}"
    rounded: "{rounded.md}"
  input:
    backgroundColor: "{colors.slate-deep}"
    textColor: "{colors.chalk}"
    rounded: "{rounded.md}"
    padding: "11px 12px"
  set-now:
    backgroundColor: "{colors.chalk-yellow}"
    textColor: "{colors.on-yellow}"
    rounded: "{rounded.sm}"
    padding: "6px 8px 6px 10px"
    height: "48px"
  rest-timer:
    backgroundColor: "transparent"
    textColor: "{colors.chalk}"
    rounded: "{rounded.lg}"
    padding: "10px 12px"
  rest-timer-over:
    backgroundColor: "{colors.chalk-yellow}"
    textColor: "{colors.on-yellow}"
  timer-pill:
    backgroundColor: "{colors.slate-deep}"
    textColor: "{colors.chalk}"
    rounded: "{rounded.lg}"
    padding: "0 8px 0 14px"
    height: "48px"
  bottom-sheet:
    backgroundColor: "{colors.slate-raised}"
    textColor: "{colors.chalk}"
    rounded: "{rounded.sheet}"
    padding: "22px 20px 20px"
  toast:
    backgroundColor: "{colors.chalk}"
    textColor: "{colors.on-yellow}"
    rounded: "{rounded.md}"
    padding: "11px 16px"
  nav:
    backgroundColor: "{colors.slate}"
    textColor: "{colors.chalk-faded}"
    height: "64px"
---

# Design System: Muscu Log

## Overview

**Creative North Star: "La feuille de programme"**

The app is the coach's program sheet chalked on a slate. Today's prescription is a ruled table, the line to do now is marked in yellow chalk, and the coach's decisions are written by hand beside each line. Structure comes from hairline rules and aligned columns, not from boxes: a section is a bold heading over a strong rule, a list is rows separated by faint rules, and the eye reads across columns (exercise, load, sets) the way it reads a printed sheet.

The surface is a dark blue-grey slate, never black, written on in chalk white. Numbers are the content, so they are set large, heavy and tabular in Archivo; labels stay small. Everything the coach decides (load goes up, hold, back off, a note) appears in Kalam handwriting in a chalk colour, and each chalk colour carries exactly one meaning. Density is that of a working document read at arm's length in a gym: 16px body, 44 to 56px tap targets, one-handed reach, the primary action pinned above the tab bar.

It refuses the dark-neon fitness dashboard: KPI tiles, sparklines, uniform rounded cards, one lime accent used for everything.

**Key Characteristics:**
- Slate ground, chalk ink, ruled hairlines in place of cards.
- Tabular Archivo numerals at display scale; small 12-14px labels.
- Kalam handwriting reserved for the coach's verdicts, ticks and notes.
- Five chalk colours, one meaning each; yellow marks only "now" and the one action.
- Outlined, transparent controls; filled chalk only for the selected or current thing.
- Flat: no shadows except on things that genuinely float.

## Colors

A slate and chalk palette: three slate depths, three chalk-white strengths, and four coloured chalks that each mean one thing.

### Primary
- **Yellow Chalk** (chalk-yellow): the line to do now and the single primary action. The current exercise row's inset rule and load, the current set row, the active nav marker, the active segmented tab underline, the current session-progress segment, today's cell in the heatmap, the current cycle week, the rest timer frame and fill, the focus ring, text caret and selection, and the session's new records on the summary. Pressed state darkens to chalk-yellow-pressed. Text on yellow is always on-yellow (slate-deep).

### Secondary
- **Green Chalk** (chalk-green): progression. The load or reps go up (verdict "↑ +2,5 kg", "+1 rep par série"), a positive strength trend in the context line, the handwritten tick on a done set, muscle volume in the target zone, force-phase weeks in the cycle strip. Its soft tint (chalk-green-soft) backs a progression hint.

### Tertiary
- **Pink Chalk** (chalk-pink): back off. Deload, load going down, "à revoir", destructive actions and warnings. `--warn` is an alias of `--down`: warning and back-off are the same chalk. Soft tint chalk-pink-soft backs a back-off hint.
- **Blue Chalk** (chalk-blue): a neutral coach note. "Nouvelle fourchette", "première fois", the RIR "cible" annotation, plate maths, the coach-message pencil icon, info buttons, superset links (chalk-blue-soft tint) and the secondary dashed chart line.

### Neutral
- **Slate** (slate): the page ground and the bottom nav.
- **Deep Slate** (slate-deep): hollows pressed into the slate: input fields, the floating timer pill, text on any filled chalk.
- **Raised Slate** (slate-raised): the one surface laid on the slate: bottom sheets and menus.
- **Chalk White** (chalk): all primary text and numerals; also the "hold" verdict ("même charge, on consolide"), done session segments, filled heatmap cells, the selected chip or RIR value.
- **Faded Chalk** (chalk-faded): secondary text, column heads, meta lines, inactive nav and tabs, units.
- **Struck Chalk** (chalk-struck): sets already done, shown struck through.
- **Rule** (rule): the faint hairline between rows. **Strong Rule** (rule-strong): the heading rule under a section head, table head or top line, and the stroke of outlined controls.
- **Scrim** (scrim): behind a bottom sheet.

### Named Rules
**The One Chalk, One Meaning Rule.** Yellow = now / primary action. Green = goes up. White = hold. Pink = back off, deload, warning. Blue = coach note. A chalk colour is never used decoratively or for a second meaning.

**The Yellow Is Rare Rule.** On any screen, yellow marks one current line and one action. If two things are yellow and neither is "now", one of them is wrong.

## Typography

**Display / Body Font:** Archivo (400, 600, 700, 800), fallback system-ui
**Hand Font:** Kalam 700, fallback 'Segoe Print', cursive

**Character:** A sturdy, slightly wide grotesk for the printed sheet and its numbers, against a quick marker hand for what the coach wrote on it. Tabular numerals are on globally (`font-variant-numeric: tabular-nums` on body) so columns of loads align.

### Hierarchy
- **Display** (800, 46px, 1.02, -0.03em): the day's session name on Today ("Haut A"), sentence case.
- **Headline** (800, 34px default h1; 32px for the exercise name in session focus; 30px for the session clock): screen titles and the exercise being lifted.
- **Title** (700, 22px, 1.15): h2, card titles, editable day names. The big primary button uses 800 18px.
- **Section head** (700, 14px, 1.2, +0.01em) over a 1.5px strong rule: every section heading, like the header of a printed table.
- **Numerals**: prescription load 800 22px; stepper entry and record "after" value 800 38px; rest countdown 800 34px; RIR choices 800 19px. Units drop to 14px 600 faded chalk beside the number.
- **Body** (400, 16px, 1.45): running text; context and meta lines at 15px.
- **Label** (600, 13px): meta lines, field labels, nav labels, in faded chalk, sentence case.
- **Column head** (600, 12px, +0.04em, uppercase): only the column heads of the prescription table ("Exercice / Charge / Séries").
- **Hand** (Kalam 700, 13-17px; 30px rotated -2deg for the end-of-session headline): verdicts, ticks, the "cible" mark, plate maths, tip tags, tour step counter.

### Named Rules
**The Scale Contrast Rule.** Hierarchy comes from size contrast, not colour: huge heavy numerals, small quiet labels. A number that matters is at least 22px 800.

**The Coach's Hand Rule.** Kalam is used only for what the coach says or marks (verdicts, ticks, notes, targets). Interface text, buttons and data are never handwritten.

## Layout

Single column, max-width 560px, centred, 18px side gutter (16px top plus safe-area inset). The page reserves bottom padding for the 64px tab nav plus 96px so the sticky action never covers content.

The prescription table is a three-column grid (`1fr auto 78px`, 10px gap) shared by the column head and every row, so name, load and sets align down the sheet. Rows have 12-13px vertical padding; list rows and menu rows are 48-56px tall. Section heads sit 30px below the previous block. Spacing steps observed: 4, 8, 10, 12, 14, 16, 18, 22, 30px.

Fixed layers, bottom up: the tab nav (64px + safe area); the start bar directly above it (yellow "Commencer la séance", gradient fade from slate); the timer pill floating 10px above the nav at the right; the in-session Validate button, sticky 10px above the nav. At 560px and wider, bottom sheets centre as dialogs instead of rising from the bottom edge.

**Computer (1024px and wider): the planning desk.** The phone is for training; the computer is for planning and reading progress, so it gets its own layout. The phone layout below 1024px does not change. The 4 tabs move into a 232px left rail (app name on top, rows of icon plus 15px label on hairline rules, the current page marked by the same 3px yellow chalk stroke as the current line of the sheet). Pages widen by job: Séance 1180px as the sheet plus a 340px "7 derniers jours" column (sessions done, sets per muscle), with "Commencer" placed under the table instead of fixed; Programme and Progrès 1280px; the generator and the program library 980px with text kept to 72ch; Profil and the session in progress stay 760px. Programme shows "Équilibre" and "Cycle" side by side, then one column per session (3 at most side by side) so the whole week is edited at once. Progrès > Bilan uses two columns (coach notes and milestones, then volume, attendance and tonnage); Séances and Exercices are a sticky list on the left (340px, selected row marked by a 3px chalk-white stroke and a faint tint) and the full detail on the right, the most recent selected by default. Charts drawn for this width use a wider viewBox so their labels keep the body size.

## Elevation & Depth

Flat. Depth is tonal: slate-deep is a hollow (fields), slate-raised is a sheet laid on top. Separation is by rules, not by lift.

### Shadow Vocabulary
- **Floating pill** (`box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35)`): the rest timer pill outside the session, which floats over content.
- **Toast** (`box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4)`): transient messages at the top.
- **Slate halo** (`box-shadow: 0 0 0 10px var(--bg)`): not a shadow but a mask: clears a slate margin around the sticky Validate button so content scrolls cleanly under it.
- **Now rule** (`box-shadow: inset 3px 0 0 var(--now)`): the yellow chalk stroke down the left edge of the current prescription row. A mark, not elevation.

### Named Rules
**The Only Floating Things Rule.** A drop shadow appears only on something that genuinely floats over content (timer pill, toast). Bottom sheets use the scrim and a strong top rule instead.

## Shapes

Square-ish. Controls (buttons, chips, inputs, icon buttons, RIR choices, steppers' inner buttons) are 6px. Outlined containers that hold a live state (rest timer, records, stepper frames, cycle week, swap panel, tour demo) and the timer pill are 8px. The current-set band and label badges are 4px; progress bars, heatmap cells and cycle segments 2px; bottom sheets 12px on the top corners only (all corners when centred). Nothing is fully round except the tour dots.

Strokes are 1.5px: the strong rule for headings and outlined controls, the faint rule for unselected chips and fields. Dashed 1.5px strokes mean "provisional or guide": warm-up block, swap panel, deload weeks, volume target zones.

## Components

### Buttons
Outlined chalk, filled only when primary.
- **Shape:** gently squared (6px), 1.5px strong-rule stroke, transparent fill, 700 weight, min 48px tall (44px small).
- **Primary:** filled yellow chalk with slate-deep text. The big variant is full width, 56px, 800 18px, and is the one action per screen ("Commencer la séance", "Valider la série 1", "Enregistrer la séance").
- **Pressed:** outline fills with 8% chalk; primary darkens to chalk-yellow-pressed. 0.15s background/border transition, removed under reduced motion.
- **Danger:** pink chalk text with a 50% pink stroke.
- **Link:** bold chalk text with a 1.5px underline at 45% chalk, 4px offset, with an enlarged invisible hit area.
- **Icon button:** 44px square, 6px, faint-rule stroke.

### Chips
- **Style:** 6px, faint-rule 1.5px stroke, transparent, 600 weight, 44px tall (40px small with extended hit area).
- **State:** selected fills solid chalk with slate-deep text. The RIR choice row uses the same grammar at 50px with 800 19px numerals, and a blue Kalam "cible" under the target value.

### Cards / Containers
- **Corner Style:** none. A "card" is a ruled block: 14px top, 16px bottom padding, 1px faint rule beneath.
- **Background:** slate, same as the page.
- **Shadow Strategy:** none (see Elevation).
- **Border:** bottom rule only. Outlined 8px frames are reserved for live-state blocks (rest timer, records).

### Inputs / Fields
- **Style:** deep-slate hollow, 1.5px faint-rule stroke, 6px, 500 16px, 11px 12px padding. Numeric fields centre their value.
- **Focus:** stroke turns yellow chalk; caret is yellow. Editable day names are borderless 800 22px with a yellow underline on focus.
- **Steppers:** 8px strong-rule frame holding two 44px −/+ buttons (9% chalk fill) around a 38px 800 value with its unit below.

### Navigation
- **Left rail (computer):** the same four destinations in a 232px column; see Layout.
- **Bottom tab bar:** four tabs (Séance, Programme, Progrès, Profil), slate ground with a 1.5px strong rule on top, 22px line icons over 600 13px labels in faded chalk. The active tab turns chalk white and gets a 3px yellow chalk marker on the top rule.
- **Segmented tabs:** underline tabs on a strong rule; 700 15px faded labels; active tab is chalk white with a 3px yellow underline. No pills, no filled segments.
- **Top line:** program name and date in 600 13px faded chalk over a strong rule, help button at right.

### Prescription Row (signature)
The ruled line of the sheet. Exercise name 600 16px with the coach's verdict handwritten directly under it in Kalam 700 16px, coloured by meaning (green up, white hold, pink back off, blue note). Load at right in 800 22px tabular numerals with a small faded unit; sets×reps and RIR stacked at the far right in 14px faded chalk with the sets in bold chalk. The current row gets a 3px yellow inset rule on the left and a yellow load. Superset members carry a 4px outlined label badge (B1, B2).

### Set Table (signature)
In session, sets read as a table under a strong rule. The current set is a solid yellow band (4px radius, 48px) with "Série 1 sur 3" in 800 and outlined −/+ série buttons in slate. Done sets are struck through with a 2px chalk line in struck chalk, with the RIR and a green handwritten tick at right. Pending sets are plain faded rows.

### Rest Timer (signature)
Rest is a state of the exercise card, not a banner: an 8px yellow-chalk frame inside the card, 800 34px countdown, outlined ±time buttons, and a 6px track whose yellow fill length is exactly proportional to time elapsed. When time is over the block fills yellow and its text turns slate. Outside the session it collapses to the floating timer pill (8px, deep slate, yellow stroke, 800 20px time) above the nav. The Validate button stays sticky and reachable while rest is running.

### Session Progress
A row of small 18×8px outlined segments, one per exercise: done segments fill chalk, the current one fills yellow. Length encodes count, not decoration.

## Do's and Don'ts

### Do:
- **Do** separate list content with hairline rules (1px rule between rows, 1.5px strong rule under heads), aligned to a shared column grid.
- **Do** set every load, rep count and timer in Archivo 800 with tabular numerals, with the unit small and faded beside it.
- **Do** write coach decisions in Kalam 700 in the chalk colour of their meaning, directly under the item they concern.
- **Do** reserve yellow chalk for the current line and the one primary action; text on yellow is slate-deep (#1d2224).
- **Do** keep the screen's primary action pinned above the tab bar (start bar on Today, sticky Validate in session).
- **Do** mark state by hand on the sheet: current highlighted in yellow, done struck through with a green tick.
- **Do** keep tap targets at 44px minimum (48-56px for in-session controls), with invisible hit-area extensions on small links and chips.
- **Do** keep the 2px yellow focus-visible ring, the `.sr-only` utility for screen-reader text, and the reduced-motion fallbacks (sheets fade instead of rising; chevron, dot, rest-fill and button transitions off).

### Don't:
- **Don't** wrap list content in filled, rounded card tiles; a block is a ruled region on the slate.
- **Don't** build KPI tiles or sparklines; trends go in one context line of text ("+13,9 % en 4 sem.").
- **Don't** use a chalk colour for a second meaning (green for "active" or a label, yellow for decoration).
- **Don't** put drop shadows on static surfaces; only the timer pill and toast float.
- **Don't** use pure black for the ground or raised surfaces; the slate is blue-grey (#252b2d).
- **Don't** set interface text, buttons or data in Kalam.
- **Don't** use emoji or glyph icons; icons are 2px-stroke inline SVG line icons (the handwritten ✓ and ↑/↓ inside Kalam verdicts are chalk marks, not icons).
