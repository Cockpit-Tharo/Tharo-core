const BASE = '/themes/royal-haveli';

/**
 * Exact measured pixel bounding box of the contiguous central transparent doorway
 * opening inside `maindoor-frame.webp` (1600x900).
 */
export const MAIN_DOORWAY_BOX = {
  leftPct: 29.13,
  topPct: 20.11,
  widthPct: 41.88,
  heightPct: 75.89,
} as const;

/**
 * Exact measured pixel bounding box of the contiguous transparent scalloped
 * opening inside `jarokha.webp` (933x1400). Center of the opening sits at
 * roughly (50%, 58%) so zooming with `transform-origin: 50% 58%` travels
 * straight through the doorway without clipping pillars or crown.
 */
export const JAROKHA_BOX_HEIGHT_DVH = 107.5;

export const JAROKHA_OPENING_BOX = {
  leftPct: 18.01,
  topPct: 22.64,
  widthPct: 63.88,
  heightPct: 70.64,
  originX: 50,
  originY: 58,
} as const;

/** Safe inner Stage A preview rectangle completely clear of scallops, pillars, HUD, and progress pill. */
export const JAROKHA_SAFE_RECT = {
  leftPct: 23.5,
  widthPct: 53,
  topDvh: 40,
  heightDvh: 48,
} as const;

export const ROYAL_HAVELI_ASSETS = {
  audio: {
    ambient: `${BASE}/audio/royal-haveli-ambient.mp3`,
  },
  videos: {
    aangan: `${BASE}/videos/loop-aangan.mp4`,
    haldi: `${BASE}/videos/loop-haldi.mp4`,
    sangeet: `${BASE}/videos/loop-sangeet.mp4`,
    mandap: `${BASE}/videos/loop-mandap.mp4`,
  },
  posters: {
    aanganMobile: `${BASE}/bg-aangan-mobile.webp`,
    aanganDesktop: `${BASE}/bg-aangan.webp`,
    haldiMobile: `${BASE}/bg-haldi-mobile.webp`,
    haldiDesktop: `${BASE}/bg-haldi.webp`,
    sangeetMobile: `${BASE}/bg-sangeet-mobile.webp`,
    sangeetDesktop: `${BASE}/bg-sangeet.webp`,
    mandapMobile: `${BASE}/bg-mandap-mobile.webp`,
    mandapDesktop: `${BASE}/bg-mandap.webp`,
  },
  backdrops: {
    baraat: `${BASE}/bg-baraat.webp`,
  },
  doors: {
    frame: `${BASE}/maindoor-frame.webp`,
    left: `${BASE}/left-door.webp`,
    right: `${BASE}/right-door.webp`,
    jarokha: `${BASE}/jarokha.webp`,
    jarokhaVoid: `${BASE}/jarokha-void.png`,
  },
  animated: {
    groomOnGhodi: `${BASE}/animated/char-groom-on-ghodi.webp`,
    brideDoli: `${BASE}/animated/char-bride-doli.webp`,
    dhol: `${BASE}/animated/char-dhol.webp`,
    shehnai: `${BASE}/animated/char-shehnai.webp`,
    varmala: `${BASE}/animated/char-varmala.webp`,
  },
  staticChars: {
    groomOnGhodi: `${BASE}/groom-on-ghodi.webp`,
    brideDoli: `${BASE}/bride-doli.webp`,
    dhol: `${BASE}/dhol.webp`,
    shehnai: `${BASE}/shehnai.webp`,
    varmala: `${BASE}/varmala.webp`,
  },
  props: {
    agni: `${BASE}/agni.webp`,
    bappa: `${BASE}/bappa.webp`,
    silkScroll: `${BASE}/silk-scroll.webp`,
    toran: `${BASE}/toran.webp`,
    peacockChandelier: `${BASE}/peacock-chandelier.webp`,
    handHold: `${BASE}/hand-hold.webp`,
    feet: `${BASE}/feet.webp`,
  },
  flora: {
    topLeft: `${BASE}/flora-top-left.webp`,
    bottomLeft: `${BASE}/flora-bottom-left.webp`,
    mograVine: `${BASE}/flora-mogra-vine.webp`,
  },
  particles: [
    `${BASE}/particles/marigold-orange.webp`,
    `${BASE}/particles/marigold-yellow.webp`,
    `${BASE}/particles/rose-petal.webp`,
    `${BASE}/particles/mogra-bud.webp`,
  ] as const,
} as const;

export const SAFE_HERITAGE_FALLBACKS = [
  `${BASE}/bg-aangan.webp`,
  `${BASE}/bg-haldi.webp`,
  `${BASE}/bg-sangeet.webp`,
  `${BASE}/bg-mandap.webp`,
] as const;
