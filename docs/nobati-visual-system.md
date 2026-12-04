# Nobati (`نوبتی`) Visual Design System

This document defines the unified Light and Dark visual system for Nobati across the Nuxt 4 + Nuxt UI + Tailwind CSS v4 frontend.

## 1. Brand & Color Architecture

The single source of truth for all colors, surfaces, borders, elevation, and motion lives in `frontend/app/assets/css/tokens.css`, mapped into Nuxt UI via `frontend/app/app.config.ts` (`primary: 'brand'`, `secondary: 'neutral'`, `neutral: 'neutral'`).

### Brand Primary
- **Primary Brand Accent**: `#00A6FF` (`--color-brand-500` / `--wq-primary`) — used across both Light and Dark themes for primary actions, active navigation indicators, focus rings, verification badges, and interactive highlights.
- **Accessible Link Text**: `--wq-primary-text` (`#0078BF` Light / `#38BDFF` Dark) for inline links and section header actions (`WqSectionHeader.vue`) to preserve strong contrast against light/dark surfaces.
- **Rating Star Accent**: `--wq-accent` (`#F59E0B`) dedicated to rating stars (`WqRating.vue`).

### Light Theme (`:root`)
- **Background**: `#F6F8FA` (`--wq-background`)
- **Primary Surface / Cards**: `#FFFFFF` (`--wq-surface`, `--wq-surface-raised`, `--wq-surface-overlay`)
- **Secondary / Muted Surface**: `#F0F3F6` (`--wq-surface-muted`)
- **Primary Text**: `#202832` (`--wq-foreground`), `#141A21` (`--wq-foreground-strong`)
- **Secondary / Muted Text**: `#5C6773` (`--wq-foreground-secondary`), `#778391` (`--wq-foreground-muted`)
- **Borders**: `#E5EAF0` (`--wq-line`), `#EDF1F5` (`--wq-line-subtle`), `#CFD7E0` (`--wq-line-strong`)
- **Semantic Status**: Success `#26966A`, Warning `#D99A36`, Danger `#DC5B5B`, Info `#00A6FF`

### Dark Theme (`.dark`) — Modern Dark Charcoal + Bright Blue
Neutral charcoal surfaces with zero navy/blue background dominance; `#00A6FF` is reserved for intentional accents:
- **Background**: `#101418` (`--wq-background`)
- **Primary Surface / Cards**: `#1A222A` (`--wq-surface`), `#202A34` (`--wq-surface-raised`), `#24303C` (`--wq-surface-overlay`)
- **Secondary / Muted Surface**: `#222D37` (`--wq-surface-muted`)
- **Primary Text**: `#F2F5F8` (`--wq-foreground`), `#FFFFFF` (`--wq-foreground-strong`)
- **Secondary / Muted Text**: `#A0ADBA` (`--wq-foreground-secondary`), `#8492A0` (`--wq-foreground-muted`)
- **Borders**: `#303C47` (`--wq-line`), `#25303A` (`--wq-line-subtle`), `#3E4C59` (`--wq-line-strong`)
- **Semantic Status**: Success `#4CB98A`, Warning `#E5B45E`, Danger `#ED7777`, Info `#32B8FF`

## 2. Theme Switching & Persistence

- Managed centrally by `frontend/app/composables/useThemePreference.ts` via `@nuxtjs/color-mode` (`storageKey: 'wq-color-mode'`, `preference: 'light'`, `fallback: 'light'`).
- Header quick-toggle (`AppThemeToggle.vue`) switches directly between `light` and `dark` (no `system` state) and keeps `<html>` classes, `color-scheme`, and `localStorage` synchronized immediately.
- `meta[name="theme-color"]` in `frontend/nuxt.config.ts` tracks `#f6f8fa` (Light) and `#101418` (Dark).

## 3. Typography & RTL Layout

- Self-hosted **Vazirmatn Variable** (`@fontsource-variable/vazirmatn`), `lang="fa"`, `dir="rtl"`.
- Semantic typography utilities in `frontend/app/assets/css/main.css`: `t-display`, `t-h1`, `t-h2`, `t-h3`, `t-section`, `t-body-lg`, `t-body`, `t-body-sm`, `t-label`, `t-caption`, and `t-num` (`tabular-nums`).

## 4. Custom 3D Transparent PNG Category Assets

All 10 service categories use locally hosted `512×512` 32-bit RGBA PNG renders with genuine alpha transparency under `frontend/public/images/categories/`:

| File | Category Slugs / IDs |
| --- | --- |
| `/images/categories/beauty.png` | `beauty`, `cat_beauty` |
| `/images/categories/barber.png` | `barber`, `cat_barber` |
| `/images/categories/medical.png` | `health`, `medical`, `cat_health` |
| `/images/categories/fitness.png` | `sport`, `fitness`, `cat_sport` |
| `/images/categories/automotive.png` | `auto`, `automotive`, `cat_auto` |
| `/images/categories/education.png` | `education`, `cat_education` |
| `/images/categories/consulting.png` | `consulting`, `consult`, `cat_consult` |
| `/images/categories/photography.png` | `photo`, `photography`, `cat_photo` |
| `/images/categories/home.png` | `home`, `cat_home` |
| `/images/categories/pets.png` | `pets`, `cat_pets` |

Central mapping lives in `frontend/app/utils/category-assets.ts` (`getCategoryImage(category)`), consumed by `CategoryGrid.vue` and `SearchInitialState.vue` with graceful fallback to Lucide icons (`cat.icon`) if an unmapped/failed image occurs.

## 5. Compact Horizontal Carousel Cards

`BusinessCardFeatured.vue` and `BusinessCardFeaturedSkeleton.vue` use compact mobile proportions (`w-[8.875rem] sm:w-44`, `rounded-2xl`, `aspect-[4/3]`) inside edge-to-edge scrolling rows (`-mx-4 px-4 gap-3`) so ~2.5–3 cards are visible simultaneously on a `390px` viewport while preserving all metadata:
- Cover image with top subtle scrim + category icon fallback
- Bookmark toggle (`BusinessSaveToggle` in `compact` mode: `32px` visual pill with `40px` touch hit area)
- Verified badge (`تأییدشده`)
- Business name, category label, single-star compact rating (`<WqRating compact />` → `★ ۴٫۸ (۳۴۲)`), and district/city location
