export interface CanvaStarterTemplate {
  id: string;
  title: string;
  styleTag: string;
  recommendedMode: 'video' | 'image_carousel';
  dimensions: string;
  url: string;
  accentHex: string;
}

export const CANVA_UPLOAD_MICRO_GUIDE = [
  '1. Open a starter in Canva (9:16 portrait)',
  '2. Download as PDF Standard or 720p MP4',
  '3. Drop the file here — slides & poster generate automatically',
] as const;

export const CANVA_STARTER_TEMPLATES: CanvaStarterTemplate[] = [
  {
    id: 'royal-heritage',
    title: 'Royal Heritage Crest',
    styleTag: 'Palace & Traditional',
    recommendedMode: 'image_carousel',
    dimensions: '1080 × 1920',
    url: 'https://www.canva.com/templates/?query=indian+wedding+invitation+royal+mobile',
    accentHex: '#92400e',
  },
  {
    id: 'minimal-floral',
    title: 'Minimal Ivory Floral',
    styleTag: 'Clean Editorial',
    recommendedMode: 'image_carousel',
    dimensions: '1080 × 1920',
    url: 'https://www.canva.com/templates/?query=minimal+ivory+floral+wedding+invitation+story',
    accentHex: '#475569',
  },
  {
    id: 'pastel-sangeet',
    title: 'Pastel Sangeet Suite',
    styleTag: 'Haldi, Mehendi & Sangeet',
    recommendedMode: 'image_carousel',
    dimensions: '1080 × 1920',
    url: 'https://www.canva.com/templates/?query=pastel+floral+indian+wedding+itinerary+mobile',
    accentHex: '#0f766e',
  },
  {
    id: 'modern-video',
    title: 'Modern Video Invite',
    styleTag: 'Save the Date Reel',
    recommendedMode: 'video',
    dimensions: '1080 × 1920 MP4',
    url: 'https://www.canva.com/templates/?query=indian+wedding+video+invitation+mobile',
    accentHex: '#1d4ed8',
  },
  {
    id: 'royal-video',
    title: 'Heritage Animated Invite',
    styleTag: 'Motion Arch & Music',
    recommendedMode: 'video',
    dimensions: '1080 × 1920 MP4',
    url: 'https://www.canva.com/templates/?query=royal+wedding+video+invitation+vertical',
    accentHex: '#7c2d12',
  },
];
