---
name: event-venue-app-design
description: Visual design system for the event venue app: magenta + purple palette, typography, components and screen layouts. Use with event-venue-app whenever building or styling its UI.
---

# Event Venue App: Design System

The look for the event venue app (see the `event-venue-app` skill for product rules, data model and API). Use this skill for any frontend work: new screens, components, restyling, or a design mockup.

Personality: confident and nocturnal. Deep plum headers, magenta for what matters *now* (live, selected, primary action), violet as the quieter second accent. Flat colour, no gradient washes, no emoji, no left-border cards.

## Colour tokens

| Token | Hex | Use |
|---|---|---|
| `plum-900` (header) | `#2A0B33` | App header, admin top bar, dark buttons, reminder toast |
| `ink` | `#2A0F2E` | Body text |
| `muted` | `#6E5A72` | Secondary text, inactive icons (passes 4.5:1 on white and ground) |
| `muted-2` | `#4B3A5E` | Secondary text on violet tint |
| `ground` | `#FDF6FA` | Page background |
| `surface` | `#FFFFFF` | Cards, sheets, nav |
| `line` | `#EEDDEA` | Card borders, dividers |
| `line-soft` | `#F3E6F0` | Row dividers inside cards |
| `plum-line` | `#5A2F63` | Borders on dark plum |
| `magenta` (primary) | `#C8137A` | Primary buttons, LIVE badge, selected day, active tab, live card border, favorite heart |
| `magenta-700` | `#9E0C5F` | Magenta text on tint (room codes, current step) |
| `magenta-tint` | `#FCE4F1` | Room chips, active nav pill, low-confidence rows (`#FDF0F7`) |
| `pink-on-dark` | `#FF8FCB` | Eyebrow text and chips on plum |
| `on-dark-muted` | `#E6D3EA` | Secondary text on plum |
| `violet` | `#6D28D9` | Floor selector, completed steps, secondary accents, avatar |
| `violet-700` | `#5B21B6` | Violet text on tint (tracks, "Next") |
| `violet-tint` | `#F1EAFD` | Track chips, calendar card, secondary buttons (border `#DCCBF7`) |

Rules:
- Magenta = now / selected / primary. Violet = next / secondary / done. Never use them as equals on one control.
- White text on magenta (5.5:1) and on violet is fine. Never magenta text on plum; use `pink-on-dark` there.
- States that must be told apart also differ in lightness (filled vs tint vs outline), not hue alone.

### Tailwind v4 theme

```css
@import "tailwindcss";

@theme {
  --font-display: "Bricolage Grotesque", Inter, sans-serif;
  --font-sans: Inter, system-ui, sans-serif;

  --color-plum-900: #2A0B33;
  --color-ink: #2A0F2E;
  --color-muted: #6E5A72;
  --color-muted-2: #4B3A5E;
  --color-ground: #FDF6FA;
  --color-line: #EEDDEA;
  --color-line-soft: #F3E6F0;
  --color-plum-line: #5A2F63;

  --color-magenta: #C8137A;
  --color-magenta-700: #9E0C5F;
  --color-magenta-tint: #FCE4F1;
  --color-pink-on-dark: #FF8FCB;
  --color-on-dark-muted: #E6D3EA;

  --color-violet: #6D28D9;
  --color-violet-700: #5B21B6;
  --color-violet-tint: #F1EAFD;
  --color-violet-line: #DCCBF7;

  --radius-chip: 8px;
  --radius-control: 12px;
  --radius-card: 18px;
  --radius-panel: 20px;
}
```

Fonts (in `index.html`): `https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,800&family=Inter:wght@400;500;600;700&display=swap`

## Typography

| Role | Font / size / weight |
|---|---|
| Screen title (phone) | Bricolage Grotesque 30–32px / 800, line-height 1.05 |
| Page title (desktop) | Bricolage Grotesque 34px / 800 |
| Section title | Bricolage Grotesque 20–22px / 800 |
| Eyebrow | Inter 12px / 600, uppercase, letter-spacing 0.08em (pink-on-dark on plum, magenta-700 on light) |
| Card title | Inter 15px / 600, line-height 1.3 |
| Body | Inter 13–14px / 400, line-height 1.45–1.5 |
| Meta / speakers | Inter 12.5px / 400, muted |
| Badge | Inter 10px / 700, uppercase, letter-spacing 0.08em |
| Room code in admin | monospace 12–14px / 600–700 |

## Spacing, shape, touch

- Phone frame 390 wide; side padding 20px; gaps 8 / 10 / 12 / 14px.
- Radii: chips 8, controls 10–14, cards 18, panels 20, bottom sheet top corners 26.
- Every tap target ≥ 44×44 (icon buttons are 44px circles or rounded squares).
- Borders 1px `line`; the live/selected card gets 1.5px magenta.
- Shadows only on floating things (reminder toast: `0 14px 34px rgba(42,11,51,.35)`).
- Icons: Feather/Lucide-style stroke icons, 2px stroke, `currentColor`, 18–22px.

## Components

**App header (participant).** Plum background, white text. Eyebrow (date · city, pink-on-dark), display title, one line of on-dark-muted meta that always states the time zone: "times shown in CET (event time)". Optional 44px outline icon button (share) at top-right.

**Bottom nav.** White, top border `line`. Tabs: Map · Schedule · Rooms · Favorites (Map omitted in no-floor-plan mode). Each tab: icon above 11px/600 label, min-height 54. Active: magenta text on `magenta-tint` rounded-14 pill, `aria-current="page"`, label 700.

**Day pills.** Equal-width buttons, min-height 52, radius 14: small uppercase weekday over bold date. Selected: magenta fill, white text. Unselected: white, `line` border. `role="tab"` + `aria-selected`.

**Filter chips.** Height 36, radius 18, white with `line` border and a chevron. "Happening now" chip: violet-tint with a magenta dot.

**Now marker.** Row with "NOW · HH:MM" (11px/700 magenta) and a 2px magenta rule, placed between the last started and the next session.

**Session card.** White, radius 18, padding 14. Left: 46px time column (start bold, end muted). Middle: optional LIVE NOW badge (magenta, white), title, speakers, chips row. Right: 44px heart button (`aria-pressed`, label "Add to/Remove from favorites"). Live card: 1.5px magenta border.

**Room chip.** `CODE · Name`, magenta-700 on magenta-tint, radius 8, links to the room page.

**Track chip.** violet-700 on violet-tint, radius 8.

**Heart / favorite.** Outline in muted when off; filled magenta when on. A room favorite button reads "Following this room · all sessions" when on.

**Map controls.** 2D/3D segmented control on plum (container `#3D1747`, selected segment white with plum text). Floor selector pills: selected violet fill, white text.

**Room panel (bottom sheet).** White, top radius 26, drag handle. Code chip, room name (display 22/800), location with pin icon, favorite-room button, a 2-column grid: NOW card (magenta-tint, magenta-700 label) and NEXT card (violet-tint, violet-700 label), then a full-width plum button "Full room schedule". Empty state: "Tap a room" with one line of help.

**Room page.** Plum header: back link, code chip (plum text on pink-on-dark), name, location · capacity, favorite-room toggle (magenta when on). Live card with progress bar (magenta on magenta-tint), "Add to calendar" (violet secondary) + heart. Vertical timeline: dot magenta = now, violet = next, outline = later, past rows at 60% opacity.

**Room card (Rooms tab / no-plan mode).** Code chip + optional LIVE badge, name 17/700, location with pin, heart on the right; divider; 1–2 slot rows "Now 10:15 Title" with label coloured by state (now magenta-700, next violet-700, else muted).

**Reminder toast.** Floating plum card at top: magenta 40px icon tile with bell, "STARTS IN 8 MIN · 10:50" eyebrow, title, room line, then two buttons: "Show on map" (white) and "Dismiss" (outline). `role="status"`.

**Calendar card.** violet-tint panel: title, one line explaining that the feed updates itself, magenta "Subscribe to my calendar feed" (webcal) button, "Remind me" `<select>` with a visible label (5/10/15/30 min), "Copy link" secondary button.

**Admin shell.** Plum top bar 64px: magenta logo tile, "Venue Manager", event switcher, Draft badge, violet initials avatar. Left sidebar 240–280px white with the 6-step stepper; content area padding 28/32, wraps under the sidebar on narrow screens.

**Stepper.** 48px rows. Done: violet circle with check. Current: magenta circle, row on magenta-tint, magenta-700 bold label, `aria-current="step"`. Upcoming: white circle with `#CDB8CF` border.

**Floor plan tagger.** White panel; toolbar (Select / Rectangle / Polygon, selected = plum fill), contextual hint, zoom controls. Plan image on `#FBF7FA`. Tagged rooms: dashed magenta outline, 8% magenta fill, code label on magenta-tint. Selected room: solid magenta outline, 22% fill, white square vertex handles. Side panel: room form (code required, monospace, magenta border; name; location text; capacity), tagged-rooms list, violet-tint "Ready to build" card with magenta "Build venue model" button.

**Schedule link review table.** Job status strip (violet check tile, task name, prompt version, warnings). Filter tabs All / Needs review / Unlinked (selected = plum). Table in a horizontally scrolling box: Session, Time (event tz), Room in PDF (italic, quoted), Linked room (chip, or a magenta-bordered `<select>` when confidence < 0.8 or unlinked), Confidence (80px bar: violet when OK, magenta when low, plus the number). Low rows tinted `#FDF0F7`. Footer: remaining-count text, "Save draft", magenta "Confirm links and continue".

## Screen inventory

Participant (phone first, fluid up to desktop):
1. Schedule: header, day pills, filters, Now marker, session cards, bottom nav.
2. Map: compact header with 2D/3D, floor pills, live legend, map, room panel sheet.
3. Room page: plum header, live card, today's timeline.
4. My favorites: reminder toast, calendar card, followed rooms, favorited sessions with per-session .ics button.
5. Rooms (also the no-floor-plan main view): search, room cards; nav without Map.

Manager (desktop, wraps on tablet/phone):
6. Tag rooms (wizard step 3).
7. Review schedule links (wizard step 5).
Other wizard steps reuse the admin shell, stepper, panels and buttons above.

## Design-time rules

- **Never draw a fake venue as if it were real.** The map screens show geometry only from an uploaded plan. In mockups, label any drawn plan as illustrative. If there is no ready plan, design the Rooms view, never an empty map with placeholder shapes.
- Always show which time zone times are in (the event's).
- 3D mode is a tilted view of the same rooms (extruded slabs). Use the room's real ceiling height when known, otherwise a constant visual height.
- Accessible as drawn: real `<button>`, `<a href>`, `<input>`/`<select>` with labels, `aria-label` on icon-only buttons, `aria-pressed` on toggles, `role="tab"`/`aria-selected` on pills, decorative SVG `aria-hidden`.
- Text contrast ≥ 4.5:1. Muted text uses `#6E5A72` or darker, never lighter greys.
- No fake phone status bars in mockups.
- Copy is short and plain: "Happening now", "Full room schedule", "Subscribe to my calendar feed", "Following this room · all sessions".
