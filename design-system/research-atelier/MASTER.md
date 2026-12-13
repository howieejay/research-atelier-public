# Research Atelier Design System

## Source and Adaptation

Derived from the product requirement for an open-source, domain-agnostic research workspace, then checked against the `ui-ux-pro-max` minimal dashboard guidance.

## Direction

- Style: Lenso UI–inspired research workspace.
- Keywords: neutral, precise, calm, layered, information-dense, cross-disciplinary, local-first.
- Avoid: discipline-specific imagery, navy-only branding, dark enterprise-admin surfaces, heavy glassmorphism, saturated blocks, and gratuitous decoration.

## Color Tokens

Use the approved green-gray surfaces and muted green interaction states documented in the [UI Guide](../../UI_GUIDE.md#2-tokens). Light, Dark, and System share semantic roles defined in `src/styles.css`.

## Typography

- Display and UI sans: `Inter, "Microsoft YaHei", sans-serif`.
- Code: `"Cascadia Code", Consolas, monospace`.
- Base UI text is 13px; captions are 12px; long-form content increases to 14-15px when added.

## Layout and Spacing

- Sidebar 248px expanded and 68px collapsed on desktop, toolbar 60px, content padding 20-24px.
- Sidebar groups use 13px bold headings, subtle dividers, and a tinted current-page row with a side marker.
- Dashboard desktop content expands to a 1680px ceiling with 28-36px horizontal padding.
- Dashboard workspace uses a 12-column grid with a 288px assistant column at 1280 and 300px at 1536+.
- Grid gap 16px, card padding 18px.
- Radius: small control 6px, input/button 10px, menu 14px, card 16px, dialog 20px.
- Control heights: small 32px, default 36px, large 40px.

## Motion

- Fast feedback 120ms; standard transition 160ms; shared ease-out curve.
- Optional content reveal uses an 8-12px fade, never blocking visibility.
- `prefers-reduced-motion: reduce` removes non-essential motion.

## Interaction Contract

- Visible keyboard focus, semantic controls, labeled icon buttons.
- Select, Combobox, DatePicker, and Command Palette retain full keyboard operation.
- Visible native selects and browser date controls are not used as primary UI.
- Portaled overlays use collision handling and shared surface/shadow tokens.
- Form errors connect to controls through `aria-describedby` and `aria-invalid`.
- Control actions always produce API-backed feedback or an honest empty/planned state.
- Form submission shows loading and prevents duplicates.
- Destructive actions require confirmation and prefer archive.
- Charts without persisted activity render an empty state.

## Responsive Contract

Verify 1440, 1024, 768, and 390 widths. No horizontal page overflow; tables may scroll inside a labeled container. Secondary context panels stack below main content below 1280px. Desktop navigation can collapse to an icon rail. Below 1024px it opens as a drawer.

## Pre-delivery Checks

- No emoji icons; Lucide only.
- Focus ring is visible on all controls and modal actions.
- Text contrast is at least 4.5:1.
- Hover, pressed, disabled, loading, empty, error, and offline states exist.
- Reduced motion works.
- No hidden action depends only on hover or drag.
- Main flows work at all target widths.

