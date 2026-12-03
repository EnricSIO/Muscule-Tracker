# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The owner and a few close friends: people who lift weights, using the app at the gym, phone in hand, between two sets. They are not looking for a logbook to fill in; they want to be told what to lift and then train hard. Opening to the general public is not planned for now.

## Product Purpose

Muscu Log is a strength-training tracker that decides the training for the lifter. For every exercise of the next session it sets the load, the reps and the effort to aim for; during the session it adjusts the next sets in real time; across weeks it manages volume per muscle, deloads, plateaus, returns after a break and, optionally, training cycles. Success means the user only has to train hard and log what they did; they never need to look up conflicting advice online.

## Positioning

Every decision is computed from the user's own logs (estimated 1RM including reps in reserve, personal RIR calibration) and from published research, and each one is explained with its sources. A plain logbook records what happened; Muscu Log decides what happens next and says why.

## Operating Context

- Used mid-workout on a phone at the gym: one set at a time, a few taps per set (load, reps, reps in reserve), rest timer between sets, supersets.
- Planning happens outside the gym: editing or generating a program, choosing a cycle, reading progress.
- The gym network can be poor or absent.

## Capabilities and Constraints

- Science-based engine (default) and a classic double-progression mode.
- Programs: several saved programs, a program generator (goal, days, duration, level, equipment, volume, priority muscles), exercise swaps with alternatives.
- Sessions: focus mode, live load adjustment, last set to failure, RIR calibration, in-session exercise replacement (busy machine, pain), time-limited sessions.
- Automatic coach: plateaus, deload advice, return after a break; every change explained and undoable.
- Optional training cycles: none (default), block (volume → strength → peak → deload) or daily undulating.
- Progress: weekly report, records, strength goals with projected date, per-exercise history.
- Account and sync through Supabase (PostgreSQL), offline-first with a pending queue; JSON export/import.
- **Must keep working offline**: installable PWA, usable at the gym without network. This is a binding constraint for any design change.
- Stack: TypeScript, Vite, React 19, vite-plugin-pwa; deployed on GitHub Pages.
- Interface language today: French, informal "tu". Not stated as binding.

## Evidence on Hand

- Real training data: the owner's own logged sessions (stored in Supabase).
- In-app scientific references list (`src/engine/science.ts`, `REFS`).
- No testimonials, user counts, reviews or press. Do not fabricate any.

## Product Principles

1. The app decides; the user trains. Default to a computed answer, not a setting.
2. Every decision is explained, with its source, on demand rather than up front.
3. Fast at the gym: one set at a time, minimal taps, readable at arm's length.
4. Works without network, always.
5. Nothing is lost: history follows exercises across programs, and automatic changes can be undone.
