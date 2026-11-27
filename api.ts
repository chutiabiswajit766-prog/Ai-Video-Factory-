import {
  Project,
  VideoBlueprint,
  ResearchNote,
  ScriptData,
  CharacterProfile,
  Scene,
  SEOData,
  VoiceoverData,
  ProjectSettings,
  ApiErrorInfo,
  ProviderStatusResponse,
} from '../types';

export class AppApiError extends Error {
  public status: number;
  public debug?: ApiErrorInfo;

  constructor(message: string, status: number, debug?: ApiErrorInfo) {
    super(message);
    this.status = status;
    this.debug = debug;
  }
}

export const api = {
  async getHealth() {
    const res = await fetch('/api/health');
    if (!res.ok) throw new Error('Health check failed');
    return res.json();
  },

  async getImageProvidersStatus(): Promise<ProviderStatusResponse> {
    const res = await fetch('/api/image-providers/status');
    if (!res.ok) throw new Error('Failed to load provider status');
    return res.json();
  },

  async getProjects(): Promise<{ projects: Project[] }> {
    const res = await fetch('/api/projects');
    if (!res.ok) throw new Error('Failed to load projects');
    return res.json();
  },

  async getProject(id: string): Promise<{ project: Project }> {
    const res = await fetch(`/api/projects/${id}`);
    if (!res.ok) throw new Error('Project not found');
    return res.json();
  },

  async saveProject(project: Project): Promise<{ success: boolean; project: Project }> {
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project),
    });
    if (!res.ok) throw new Error('Failed to save project');
    return res.json();
  },

  async deleteProject(id: string): Promise<{ success: boolean }> {
    const res = await fetch(`/api/projects/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Failed to delete project');
    return res.json();
  },

  async analyzeIdea(idea: string, settings: ProjectSettings): Promise<{ blueprint: VideoBlueprint }> {
    const res = await fetch('/api/analyze-idea', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idea, settings }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to analyze idea');
    }
    return res.json();
  },

  async researchTopic(
    idea: string,
    blueprint?: VideoBlueprint,
    textModel?: string
  ): Promise<{ research: ResearchNote[]; groundingChunks: any[] }> {
    const res = await fetch('/api/research', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idea, blueprint, textModel }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Research failed');
    }
    return res.json();
  },

  async generateScript(
    idea: string,
    blueprint?: VideoBlueprint,
    research?: ResearchNote[],
    settings?: ProjectSettings
  ): Promise<{ script: ScriptData }> {
    const res = await fetch('/api/generate-script', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idea, blueprint, research, settings }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Script generation failed');
    }
    return res.json();
  },

  async profileCharacters(
    script: ScriptData,
    blueprint?: VideoBlueprint,
    settings?: ProjectSettings
  ): Promise<{ characters: CharacterProfile[] }> {
    const res = await fetch('/api/character-profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ script, blueprint, settings }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Character profiling failed');
    }
    return res.json();
  },

  async breakdownScenes(
    script: ScriptData,
    characters: CharacterProfile[],
    blueprint?: VideoBlueprint,
    settings?: ProjectSettings
  ): Promise<{ scenes: Scene[] }> {
    const res = await fetch('/api/breakdown-scenes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ script, characters, blueprint, settings }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Scene breakdown failed');
    }
    return res.json();
  },

  async generateImage(
    prompt: string,
    aspectRatio: string = '16:9',
    qualityMode: string = 'standard',
    referenceImageBase64?: string,
    model?: string,
    autoFallback: boolean = true
  ): Promise<{ imageUrl: string; model?: string; mimeType?: string }> {
    const res = await fetch('/api/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, aspectRatio, qualityMode, referenceImageBase64, model, autoFallback }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new AppApiError(err.error || 'Image generation failed', res.status, err.debug);
    }
    return res.json();
  },

  async generateFluxImage(
    prompt: string,
    aspectRatio: string = '16:9'
  ): Promise<{ imageUrl: string; model?: string; mimeType?: string }> {
    const res = await fetch('/api/generate-flux-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, aspectRatio }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new AppApiError(err.error || 'Flux image generation failed', res.status);
    }
    return res.json();
  },

  async startVideoGeneration(
    prompt: string,
    imageBase64?: string,
    aspectRatio: string = '16:9',
    cameraMotion: string = 'Cinematic',
    duration: number = 7,
    sourceImageId?: string,
    videoSourceImageId?: string
  ): Promise<{ operationName: string; status: string; model?: string; sourceImageId?: string }> {
    const res = await fetch('/api/generate-video', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        imageBase64,
        aspectRatio,
        cameraMotion,
        duration,
        sourceImageId,
        videoSourceImageId,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new AppApiError(err.error || 'Video generation failed to start', res.status, err.debug);
    }
    return res.json();
  },

  async checkVideoStatus(operationName: string): Promise<{ done: boolean; hasVideo: boolean; downloadUri?: string; error?: string; model?: string }> {
    const res = await fetch('/api/video-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operationName }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new AppApiError(err.error || 'Video status check failed', res.status, err.debug);
    }
    return res.json();
  },

  async testImageGeneration(): Promise<{ success: boolean; imageUrl?: string; model?: string; prompt?: string; error?: string; debug?: ApiErrorInfo }> {
    const res = await fetch('/api/test-image-generation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new AppApiError(data.error || 'Test image generation failed', res.status, data.debug);
    }
    return data;
  },

  async testVideoGeneration(imageBase64: string): Promise<{ success: boolean; operationName?: string; model?: string; prompt?: string; error?: string; debug?: ApiErrorInfo }> {
    const res = await fetch('/api/test-video-generation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64 }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new AppApiError(data.error || 'Test video generation failed', res.status, data.debug);
    }
    return data;
  },

  async generateVoiceover(
    text: string,
    voiceName: string = 'Kore',
    style?: string,
    language?: string,
    speed?: string,
    gender?: string
  ): Promise<{ audioUrl: string; voice: string; model?: string; language?: string }> {
    const res = await fetch('/api/generate-voiceover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voiceName, style, language, speed, gender }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Voiceover generation failed');
    }
    return res.json();
  },

  async fillTimelineGap(
    scenes: Scene[],
    targetSeconds: number,
    script?: ScriptData,
    characters?: CharacterProfile[],
    settings?: ProjectSettings
  ): Promise<{ needed: boolean; newScenes?: Scene[]; combinedScenes: Scene[]; currentDuration: number; targetDuration: number }> {
    const res = await fetch('/api/fill-timeline-gap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scenes, targetSeconds, script, characters, settings }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fill timeline gap');
    }
    return res.json();
  },

  async assembleMasterVideo(
    scenes: Scene[],
    voiceoverAudioUrl?: string,
    title?: string
  ): Promise<{ success: boolean; masterVideoUrl: string; filename: string }> {
    const res = await fetch('/api/assemble-master-video', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scenes, voiceoverAudioUrl, title }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Master video assembly failed');
    }
    return res.json();
  },

  async generateSubtitles(scenes: Scene[], script?: ScriptData) {
    const res = await fetch('/api/generate-subtitles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scenes, script }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Subtitle generation failed');
    }
    return res.json();
  },

  async generateSEO(
    idea: string,
    script?: ScriptData,
    blueprint?: VideoBlueprint,
    settings?: ProjectSettings
  ): Promise<{ seo: SEOData }> {
    const res = await fetch('/api/generate-seo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idea, script, blueprint, settings }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'SEO generation failed');
    }
    return res.json();
  },

  async createOrEditImage(
    prompt: string,
    sourceImageBase64?: string,
    aspectRatio: string = '16:9',
    model?: string,
    autoFallback: boolean = true
  ): Promise<{ imageUrl: string; model?: string }> {
    const res = await fetch('/api/create-or-edit-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, sourceImageBase64, aspectRatio, model, autoFallback }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Image generation/editing failed');
    }
    return res.json();
  },

  async generateVeoFastVideo(
    prompt: string,
    imageBase64?: string,
    aspectRatio: '16:9' | '9:16' = '16:9'
  ): Promise<{ operationName: string }> {
    const res = await fetch('/api/veo-fast-video', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, imageBase64, aspectRatio }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Veo video generation failed');
    }
    return res.json();
  },

  async transcribeAudio(
    audioBase64: string,
    mimeType: string = 'audio/webm'
  ): Promise<{ text: string }> {
    const res = await fetch('/api/transcribe-audio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64, mimeType }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Audio transcription failed');
    }
    return res.json();
  },

  async sendChatMessage(
    messages: Array<{ role: 'user' | 'model'; text: string }>,
    model: string = 'gemini-3.5-flash',
    role: string = 'director'
  ): Promise<{ text: string }> {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, model, role }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Chat generation failed');
    }
    return res.json();
  },

  async searchGrounding(
    query: string,
    textModel?: string
  ): Promise<{ answer: string; sources: Array<{ uri: string; title: string }>; groundingMetadata: any }> {
    const res = await fetch('/api/search-grounding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, textModel }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Search grounding failed');
    }
    return res.json();
  },
};
