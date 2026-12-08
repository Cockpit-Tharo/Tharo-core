# Wedding OS — Creative Team Theme Plugin Starter Kit

Every Indian Wedding theme in **Tharo Wedding OS** implements a single typed contract (`WeddingThemePlugin` in [`contract.ts`](./contract.ts)) and loads via **dynamic `import()`** inside [`registry.ts`](./registry.ts). Guests only download the active wedding's theme bundle (0 KB unused theme bloat).

You **never** need to touch OTP authentication, RBAC guards, `IndexedDB` offline caching, WhatsApp webhooks, or Express routes when creating a new theme.

---

## Quick Start: Ship a New Theme in 3 Steps

### 1. Duplicate `_starter_template/`
Copy [`_starter_template/`](./_starter_template/) into `plugins/<your_theme_key>.tsx` (or a folder under `plugins/`) and customize:
- **`key`**, **`label`**, **`religionTag`**, **`defaultCrest`**
- **`tokens`** (and optional 7-phase `ceremonySkins`: `pre_wedding`, `haldi`, `mehendi`, `sangeet`, `pheras`, `reception`, `post_wedding`)
- **`ThemeFrame`**: Use `<TactilePaperFrame texture="cotton|silk|velvet" cornerVariant="..." />` or your own inline SVG border (`< 5 KB`).
- **`InviteCoverSkin`**: Keep the authentic Indian invitation flow:
  1. Bilingual Sacred Invocation Header (`cover.sacredCrest || resolvedBlessing`)
  2. Parents' / Family Blessing Greeting (`resolvedGreeting`)
  3. `<CoupleMonogramCrest />` (honors designer `customCrestUrl` override automatically) & Couple Names
  4. `<DesignerBannerMedia />` (honors designer `customCoverBannerUrl` override automatically)
  5. `<DestinationHorizonAccent />` venue line-art stamp (`palace_fort | beach_resort | hills_garden | temple_heritage | city_banquet`)
  6. `personalizedSlot` & `footerActionSlot` (Login / Enter Celebration card)
- **`CeremonyCardSkin`**: Customize ceremony timeline styling while keeping `<CeremonyAttireSwatches />` for dress-code color circles.

### 2. Register in `THEME_REGISTRY` (`registry.ts`)
Add one lazy dynamic import entry to `THEME_REGISTRY` in [`registry.ts`](./registry.ts):
```ts
my_custom_theme: () => import('./plugins/my_custom_theme').then((m) => m.default),
```

### 3. Upsert into MongoDB (`POST /api/wedding/admin/theme-presets`)
Register the theme's palette & metadata in `tharo_wedding_os` without any backend schema change:
```bash
curl -X POST https://weds.tharo.tech/api/wedding/admin/theme-presets \
  -H "Content-Type: application/json" \
  -H "x-wedding-admin-key: <YOUR_ADMIN_KEY>" \
  -d '{
    "presetKey": "my_custom_theme",
    "name": "My Custom Luxury Theme",
    "description": "Bespoke silk & antique gold theme",
    "religionTag": "Custom Luxury",
    "defaultCrest": "|| Shubh Vivah ||",
    "ceremonySkins": {
      "pre_wedding": {
        "background": "#FFFDF8",
        "surface": "#F8F1E5",
        "primary": "#8B1E2B",
        "accent": "#C68B2C",
        "ink": "#2A1215",
        "mutedInk": "#6B4E4F",
        "motifAsset": "custom_arch"
      }
    }
  }'
```

---

## Designer Override Layer (No Code Needed for Single Weddings!)
For bespoke client weddings that need a custom couple crest, watercolor palace banner, or palette tweak on top of any of the 9 built-in themes, Planners can configure:
- `customCrestUrl` (replaces auto-generated monogram crest with fallback)
- `customCoverBannerUrl` (renders framed banner on the invitation cover)
- `customPaletteOverrides` (`{ background, surface, primary, accent, ink, mutedInk }`)

---

## Performance & Craft Guardrails
- **Zero `fonts.googleapis.com` calls** — use self-hosted editorial/body font stacks (`weds-editorial-heading`, `weds-tabular`).
- **Inline SVGs `< 5 KB`** — keep paper grain & architectural arches crisp at 3x retina with zero heavy raster assets.
- **High-Contrast WCAG AA+** — verify readability across all ceremony phases (especially dark Sangeet/Reception skins).
