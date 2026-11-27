export interface SelectableModelOption {
  id: string;
  label: string;
  shortLabel: string;
  provider: string;
  description: string;
  badge?: string;
}

export const DEFAULT_TEXT_MODEL = 'gemini-4-hydrogen';
export const DEFAULT_IMAGE_MODEL = 'ccapi:flux-pro';

export const TEXT_MODEL_OPTIONS: SelectableModelOption[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    shortLabel: 'Hydrogen',
    provider: 'Google Gemini',
    description: 'Balanced speed and creative storytelling for scripts & scenes',
    badge: 'Default',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite',
    shortLabel: 'Flash Lite',
    provider: 'Google Gemini',
    description: 'Ultra-fast, lightweight reasoning and free-tier friendly drafts',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon (Pro)',
    shortLabel: 'Neon Pro',
    provider: 'Google Gemini',
    description: 'Complex narrative arcs, richer hooks, and sharper pacing',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    shortLabel: 'Carbon',
    provider: 'Google Gemini',
    description: 'Deep analytical research, fact verification, and documentaries',
  },
];

export const IMAGE_MODEL_OPTIONS: SelectableModelOption[] = [
  {
    id: 'ccapi:flux-pro',
    label: 'CCAPI Flux Pro',
    shortLabel: 'CCAPI Flux Pro',
    provider: 'CCAPI Art Key',
    description: 'Cinematic high-detail scenes via your configured cc_ API key',
    badge: 'API Key',
  },
  {
    id: 'ccapi:gpt-image-1',
    label: 'CCAPI GPT Image 1',
    shortLabel: 'GPT Image 1',
    provider: 'CCAPI Art Key',
    description: 'Sharp scene composition, concept art & crisp text rendering',
  },
  {
    id: 'ccapi:seedream-3.0',
    label: 'CCAPI Seedream 3.0',
    shortLabel: 'Seedream 3.0',
    provider: 'CCAPI Art Key',
    description: 'Expressive illustration, vibrant lighting & stylized art',
  },
  {
    id: 'ccapi:nano-banana',
    label: 'CCAPI Nano Banana',
    shortLabel: 'CC Nano Banana',
    provider: 'CCAPI Art Key',
    description: 'Rapid character & storyboard visual synthesis via CCAPI',
  },
  {
    id: 'flux',
    label: 'Pollinations Flux',
    shortLabel: 'Pollinations Flux',
    provider: 'Pollinations',
    description: 'Free high-resolution Flux fallback storyboard engine',
  },
  {
    id: 'cloudflare',
    label: 'Cloudflare Flux.1 Schnell',
    shortLabel: 'CF Flux Schnell',
    provider: 'Cloudflare AI',
    description: 'Fast Workers AI diffusion when Account ID is configured',
  },
  {
    id: 'gemini-3.1-flash-lite-image',
    label: 'Gemini Flash Image',
    shortLabel: 'Gemini Image',
    provider: 'Google Gemini',
    description: 'Character-consistent reference image & storyboard editing',
  },
  {
    id: 'gemini-nano-banana-2.1',
    label: 'Nano Banana 2.1 (Gemini)',
    shortLabel: 'Nano Banana 2.1',
    provider: 'Google Gemini',
    description: 'High-resolution 2K/4K cinematic Gemini visual generation',
  },
];

export function getTextModelDisplay(modelId?: string): string {
  if (!modelId) return 'Hydrogen';
  const match = TEXT_MODEL_OPTIONS.find((m) => m.id === modelId);
  if (match) return match.shortLabel;
  return modelId.replace(/^custom:/, '');
}

export function getImageModelDisplay(modelId?: string): string {
  if (!modelId) return 'CCAPI Flux Pro';
  const match = IMAGE_MODEL_OPTIONS.find((m) => m.id === modelId);
  if (match) return match.shortLabel;
  if (modelId.startsWith('ccapi:')) {
    return `CCAPI · ${modelId.slice(6)}`;
  }
  return modelId;
}
