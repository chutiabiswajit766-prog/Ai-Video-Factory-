export type VideoType =
  | 'YouTube Short'
  | 'Long-form YouTube Video'
  | 'Documentary'
  | 'Explainer'
  | 'Story'
  | 'Educational'
  | 'Mystery'
  | 'Science'
  | 'History'
  | 'Technology'
  | 'Finance'
  | 'Entertainment';

export type VideoLanguage =
  | 'English'
  | 'Hindi'
  | 'Hinglish'
  | 'Assamese'
  | 'Bengali'
  | 'Tamil'
  | 'Telugu'
  | 'Marathi'
  | 'Gujarati'
  | 'Punjabi'
  | 'Malayalam'
  | 'Kannada'
  | 'Odia'
  | 'Nepali'
  | 'Hindi + English'
  | 'Assamese + English'
  | 'Spanish'
  | 'French'
  | 'German'
  | 'Japanese'
  | 'Korean';

export type VoiceGender = 'Male' | 'Female' | 'Neutral';

export type VoiceStyle =
  | 'Natural'
  | 'Storytelling'
  | 'Documentary'
  | 'Energetic'
  | 'Calm'
  | 'Dramatic'
  | 'Conversational';

export type VoiceSpeed = 'Slow' | 'Normal' | 'Fast';

export type VideoDuration =
  | '30 seconds'
  | '60 seconds'
  | '3 minutes'
  | '5 minutes'
  | '8 minutes'
  | '10 minutes'
  | 'Custom';

export type VisualStyle =
  | 'Cinematic realistic'
  | 'Premium 3D'
  | '3D cartoon'
  | 'Anime-inspired'
  | 'Documentary'
  | 'Photorealistic'
  | 'Dark cinematic'
  | 'Minimal cinematic';

export type AspectRatio = '16:9' | '9:16' | '1:1';

export type GenerationQualityMode = 'draft' | 'standard' | 'high_quality';

export type CameraMotion =
  | 'Static'
  | 'Push in'
  | 'Pull out'
  | 'Pan'
  | 'Tilt'
  | 'Tracking'
  | 'Orbit'
  | 'Handheld'
  | 'Cinematic';

export type SubtitleStyle = 'clean' | 'bold' | 'cinematic' | 'minimal' | 'social_media';

export type TransitionType = 'cut' | 'fade' | 'crossfade' | 'slide';

export type SceneStatus =
  | 'IDLE'
  | 'WAITING'
  | 'GENERATING_IMAGE'
  | 'IMAGE_READY'
  | 'GENERATING_VIDEO'
  | 'VIDEO_READY'
  | 'ERROR';

export interface ApiErrorInfo {
  operationType: 'IMAGE_GENERATION' | 'VIDEO_GENERATION' | 'VIDEO_POLLING';
  model: string;
  status: number | string;
  message: string;
  timestamp: string;
}

export interface ProjectSettings {
  videoType: VideoType;
  language: VideoLanguage;
  targetAudience: string;
  duration: VideoDuration;
  customDurationSeconds?: number;
  visualStyle: VisualStyle;
  aspectRatio: AspectRatio;
  qualityMode: GenerationQualityMode;
  cameraMotionDefault: CameraMotion;
  voiceName: 'Kore' | 'Fenrir' | 'Puck' | 'Charon' | 'Zephyr';
  voiceGender?: VoiceGender;
  voiceStyle?: VoiceStyle;
  voiceSpeed?: VoiceSpeed;
  subtitleStyle: SubtitleStyle;
  textModel?: string;
  imageModel?: string;
  autoModelFallback?: boolean;
}

export interface ProviderStatusResponse {
  ccapi: {
    configured: boolean;
    tokenPreview: string | null;
    baseUrl: string;
    defaultModel: string;
  };
  cloudflare: {
    configured: boolean;
    tokenPreview: string | null;
    tokenType: string;
    accountConfigured: boolean;
    model: string;
  };
  flux: {
    ready: boolean;
    provider: string;
  };
  gemini: {
    configured: boolean;
    textModel: string;
    imageModel: string;
  };
  activeImageEngine: string;
}

export interface VideoBlueprint {
  mainConcept: string;
  hook: string;
  targetAudience: string;
  tone: string;
  storyStructure: string[];
  estimatedDuration: string;
  numberOfScenes: number;
  visualStyle: string;
  researchRequired: boolean;
  uniqueAngle: string;
  emotionalAngle: string;
  keyRetentionPoints: string[];
  payoff: string;
  isApproved: boolean;
}

export interface ResearchNote {
  id: string;
  claim: string;
  status: 'verified_fact' | 'commonly_reported' | 'uncertain' | 'creative_interpretation';
  confidence: number; // 0 to 100
  evidence: string;
  sourceUrl?: string;
  sourceTitle?: string;
}

export interface ScriptSection {
  id: string;
  type: 'HOOK' | 'INTRODUCTION' | 'MAIN_STORY' | 'RETENTION_BEAT' | 'PAYOFF' | 'ENDING_CTA';
  title: string;
  content: string;
  estimatedSeconds: number;
}

export interface ScriptData {
  title: string;
  fullText: string;
  sections: ScriptSection[];
  totalEstimatedSeconds: number;
  isApproved: boolean;
}

export interface CharacterProfile {
  id: string;
  name: string;
  approxAge: string;
  genderPresentation: string;
  faceCharacteristics: string;
  hairstyle: string;
  clothing: string;
  bodyProportions: string;
  accessories: string;
  colorPalette: string;
  personality: string;
  visualStyle: string;
  promptDescription: string;
  referenceImage?: string; // base64 or url
  isGenerated?: boolean;
}

export interface Scene {
  id: string;
  order: number;
  scriptLines: string;
  storyLine: string; // What is visually happening
  characters: string[]; // Character IDs or names
  location: string;
  timeLighting: string;
  camera: string;
  visualStyle: string;
  imagePrompt: string;
  imageAssetId?: string; // Unique image asset identifier
  imageAsset?: string; // base64 or URL
  videoPrompt: string;
  videoAssetId?: string; // Unique video asset identifier
  videoSourceImageId?: string; // MUST match imageAssetId to verify 1:1 image-to-video source lineage
  videoAsset?: string; // Verified real video URL / stream
  audioAssetId?: string;
  audioAsset?: string; // Scene-specific voice/audio URL
  videoOperationName?: string;
  duration: number; // in seconds
  transition: TransitionType;
  status: SceneStatus;
  errorMessage?: string;
  debugInfo?: ApiErrorInfo;
}

export interface SEOData {
  titles: string[]; // 5 high CTR honest titles
  description: string;
  keywords: string[];
  tags: string[];
  hashtags: string[];
  pinnedComment: string;
  thumbnailConcept: {
    focalPoint: string;
    textOverlay: string;
    curiosityHook: string;
    colorPalette: string;
    compositionNote: string;
  };
  thumbnailPrompt: string;
  thumbnailAsset?: string;
}

export interface VoiceoverData {
  audioUrl?: string; // base64 data:audio/wav or blob url
  voice: string;
  durationSeconds?: number;
  language: string;
  speed: number;
}

export interface SubtitleCue {
  id: string;
  startTime: number; // in seconds
  endTime: number;
  text: string;
}

export interface ProjectAsset {
  id: string;
  name: string;
  type: 'image' | 'video' | 'audio' | 'text';
  category: 'character' | 'scene_image' | 'scene_video' | 'voiceover' | 'music' | 'thumbnail' | 'script' | 'subtitles';
  url: string;
  sizeBytes?: number;
  createdAt: string;
}

export interface Project {
  id: string;
  title: string;
  idea: string;
  settings: ProjectSettings;
  blueprint?: VideoBlueprint;
  research: ResearchNote[];
  script?: ScriptData;
  characters: CharacterProfile[];
  scenes: Scene[];
  voiceover?: VoiceoverData;
  subtitles: {
    srt: string;
    vtt: string;
    cues: SubtitleCue[];
  };
  seo?: SEOData;
  assets: ProjectAsset[];
  finalVideoUrl?: string;
  status: 'draft' | 'analyzing' | 'scripting' | 'producing' | 'ready';
  createdAt: string;
  updatedAt: string;
}

export interface GenerationJob {
  id: string;
  projectId: string;
  sceneId?: string;
  type: 'blueprint' | 'research' | 'script' | 'scenes' | 'character_ref' | 'image' | 'video' | 'voiceover' | 'seo' | 'thumbnail' | 'all';
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number; // 0 to 100
  label: string;
  error?: string;
  output?: any;
}
