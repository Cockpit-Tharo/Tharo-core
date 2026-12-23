export const SHEHNAI_PRELUDE = {
  tag: 'A MELODIOUS WELCOME',
  tagHi: 'मधुर स्वागत',
  body: (partner1: string, partner2: string) =>
    `As twilight gathers, the notes of the shehnai invite you into an evening of music, dance & celebration with ${partner1} & ${partner2}.`,
  bodyHi: (partner1: string, partner2: string) =>
    `साँझ ढलते ही शहनाई की मधुर तान ${partner1} एवं ${partner2} संग संगीत और उत्सव की संध्या में आपका स्वागत करती है।`,
} as const;

export const GALLERY_SLOT_PRESETS = {
  mehndi: {
    tag: 'PRE-WEDDING KEEPSAKES',
    tagHi: 'विवाह-पूर्व स्मृतियाँ',
    title: 'Pre-Wedding Portraits',
    titleHi: 'सुनहरे पल और पोर्ट्रेट्स',
    subtitle: 'Quiet laughter, golden light, and the chapters leading us here.',
    subtitleHi: 'हँसी, सुनहरी धूप और यहाँ तक के सफ़र की कुछ ख़ास झलकियाँ।',
  },
  myra: {
    tag: 'COUPLE ALBUM',
    tagHi: 'हमारी कहानी के पल',
    title: 'Our Story in Frames',
    titleHi: 'तस्वीरों में हमारी कहानी',
    subtitle: 'Cherished beginnings captured before the wedding festivities unfold.',
    subtitleHi: 'समारोह की रौनक से पहले सँजोए गए कुछ अनमोल पल।',
  },
  reception: {
    tag: 'FAMILY HERITAGE',
    tagHi: 'परिवार एवं आशीर्वाद',
    title: 'Moments with Family',
    titleHi: 'परिवार संग खुशियाँ',
    subtitle: 'With the warmth, love, and blessings of everyone who made this possible.',
    subtitleHi: 'अपनों के स्नेह, साथ और आशीर्वाद से सजी खूबसूरत यादें।',
  },
} as const;

export type GallerySlotKey = keyof typeof GALLERY_SLOT_PRESETS;

export interface CustomGallerySlotConfig {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  placement?: 'pre_haldi' | 'mid' | 'post_mandap';
  mediaOffset?: number;
}

/**
 * Optional developer-configured standalone pages/galleries beyond the core spine.
 * Leave empty by default or push any number of extra custom gallery cards here.
 */
export const EXTRA_CUSTOM_GALLERY_CHAPTERS: CustomGallerySlotConfig[] = [];
