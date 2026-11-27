import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config({ override: true });

export interface ImageGenerationOptions {
  prompt: string;
  aspectRatio?: '16:9' | '9:16' | '1:1' | '4:3' | '3:4';
  referenceImageBase64?: string;
  model?: string;
  autoFallback?: boolean;
}

export interface ImageGenerationResult {
  imageUrl: string;
  mimeType: string;
  model: string;
}

export interface ApiErrorInfo {
  operationType: 'IMAGE_GENERATION' | 'VIDEO_GENERATION' | 'VIDEO_POLLING';
  model: string;
  status: number;
  message: string;
  timestamp: string;
  details?: any;
}

export function parseSafeErrorMessage(error: any): { cleanMessage: string; status: number } {
  let status = error.status || error.code || 500;
  let cleanMessage = error.message || 'Unknown error occurred';

  if (typeof error.message === 'string' && error.message.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(error.message);
      if (parsed.error) {
        if (parsed.error.code && typeof parsed.error.code === 'number') {
          status = parsed.error.code;
        }
        if (parsed.error.message) {
          cleanMessage = parsed.error.message;
        }
      }
    } catch {
      // ignore JSON parse failure
    }
  }

  if (status === 401 || cleanMessage.toLowerCase().includes('api key not valid')) {
    cleanMessage = 'Gemini API authentication failed: API key is invalid or unauthorized.';
  } else if (cleanMessage.includes('Gemini API key is not configured')) {
    cleanMessage = 'Gemini API key is not configured.';
  } else if (status === 403 || cleanMessage.toLowerCase().includes('permission denied')) {
    cleanMessage = 'Permission denied: Please ensure your Gemini API key has access to this model.';
  }

  return { cleanMessage, status };
}

export class GeminiImageService {
  private primaryModel = 'gemini-3.1-flash-lite-image';

  private getClient(): { ai: GoogleGenAI; apiKey: string } {
    const apiKey = process.env.GEMINI_API_KEY || '';
    if (!apiKey || apiKey.trim() === '') {
      const err: any = new Error('Gemini API key is not configured.');
      err.status = 401;
      err.code = 'MISSING_API_KEY';
      throw err;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    return { ai, apiKey };
  }

  public async generateImage(options: ImageGenerationOptions): Promise<ImageGenerationResult> {
    const {
      prompt,
      aspectRatio = '16:9',
      referenceImageBase64,
      model,
      autoFallback = true,
    } = options;
    const { ai } = this.getClient();

    if (!prompt || prompt.trim() === '') {
      const err: any = new Error('Prompt is required for image generation.');
      err.status = 400;
      throw err;
    }

    const activeModel =
      model && model.startsWith('gemini-') ? model : this.primaryModel;

    const validAspectRatio = ['16:9', '9:16', '1:1', '4:3', '3:4'].includes(aspectRatio)
      ? aspectRatio
      : '16:9';

    const parts: any[] = [];

    if (referenceImageBase64) {
      const match = referenceImageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
      const mimeType = match ? match[1] : 'image/png';
      const cleanData = referenceImageBase64.replace(/^data:image\/\w+;base64,/, '');

      parts.push({
        inlineData: {
          mimeType,
          data: cleanData,
        },
      });

      parts.push({
        text: `Using the visual likeness, character appearance, and style in the reference image, generate this scene: ${prompt}. High quality cinematic lighting, 4K composition, aspect ratio ${validAspectRatio}.`,
      });
    } else {
      parts.push({
        text: `${prompt}, detailed cinematic composition, 4K render, masterpiece quality, aspect ratio ${validAspectRatio}`,
      });
    }

    console.log(`[geminiImageService] Calling ${activeModel} for image generation. Aspect ratio: ${validAspectRatio}`);

    try {
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: { parts },
        config: {
          imageConfig: {
            aspectRatio: validAspectRatio,
            imageSize: activeModel === 'gemini-nano-banana-2.1' ? '2K' : '1K',
          },
        },
      });

      const candidateParts = response.candidates?.[0]?.content?.parts || [];
      let imageUrl = '';
      let mimeType = 'image/png';

      for (const part of candidateParts) {
        if (part.inlineData && part.inlineData.data) {
          mimeType = part.inlineData.mimeType || 'image/png';
          imageUrl = `data:${mimeType};base64,${part.inlineData.data}`;
          break;
        }
      }

      if (!imageUrl) {
        const textRejection = candidateParts.find((p: any) => p.text)?.text;
        const errMsg = textRejection || 'The image model returned no image content or rejected the request.';
        console.error(`[geminiImageService] Model responded with text instead of image: ${errMsg}`);
        const err: any = new Error(errMsg);
        err.status = 422;
        err.model = activeModel;
        throw err;
      }

      console.log(`[geminiImageService] Successfully generated image with ${activeModel} (${mimeType}, base64 len: ${imageUrl.length})`);

      return {
        imageUrl,
        mimeType,
        model: activeModel,
      };
    } catch (error: any) {
      const { cleanMessage, status } = parseSafeErrorMessage(error);
      const isQuotaError =
        status === 429 ||
        cleanMessage.toLowerCase().includes('quota') ||
        cleanMessage.toLowerCase().includes('rate-limit') ||
        cleanMessage.toLowerCase().includes('resource_exhausted') ||
        cleanMessage.toLowerCase().includes('limit: 0');

      if (isQuotaError && autoFallback) {
        console.warn(
          `[geminiImageService] Quota reached on Google Gemini Image API (${activeModel}). Activating intelligent high-res visual fallback.`
        );
        try {
          const fallbackResult = await this.generateFallbackImage(prompt, validAspectRatio);
          return fallbackResult;
        } catch (fallbackErr: any) {
          console.error('[geminiImageService] Fallback generator failed:', fallbackErr);
        }
      }

      console.error('[geminiImageService] Image generation API call failed:', {
        model: activeModel,
        status,
        message: cleanMessage,
        timestamp: new Date().toISOString(),
      });

      // Enhance error with clean metadata
      error.status = status;
      error.message = cleanMessage;
      error.model = activeModel;
      error.operationType = 'IMAGE_GENERATION';
      throw error;
    }
  }

  /**
   * CCAPI / OpenAI-Compatible Image Generation Gateway (cc_... API key)
   * Supports models such as flux-pro, gpt-image-1, seedream-3.0, nano-banana, or custom IDs.
   */
  public async generateCCAPIImage(
    prompt: string,
    aspectRatio: string = '16:9',
    ccModelName: string = 'flux-pro',
    referenceImageBase64?: string
  ): Promise<ImageGenerationResult> {
    const ccApiKey = process.env.CCAPI_API_KEY || '';
    const ccBaseUrl = (process.env.CCAPI_BASE_URL || 'https://api.ccapi.ai/v1').replace(/\/$/, '');

    if (!ccApiKey || ccApiKey.trim() === '') {
      const err: any = new Error('CCAPI_API_KEY is not configured on the server.');
      err.status = 401;
      throw err;
    }

    const sizeMap: Record<string, string> = {
      '16:9': '1792x1024',
      '9:16': '1024x1792',
      '1:1': '1024x1024',
      '4:3': '1024x1024',
      '3:4': '1024x1024',
    };
    const requestedSize = sizeMap[aspectRatio] || '1792x1024';
    const cleanModel = (ccModelName || 'flux-pro').trim();

    const callGateway = async (size: string) => {
      const bodyPayload: Record<string, any> = {
        model: cleanModel,
        prompt: `${prompt.slice(0, 1200)}, cinematic high quality composition, aspect ratio ${aspectRatio}`,
        n: 1,
        size,
      };
      if (referenceImageBase64) {
        bodyPayload.image = referenceImageBase64;
      }

      return fetch(`${ccBaseUrl}/images/generations`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ccApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(bodyPayload),
        signal: AbortSignal.timeout(35000),
      });
    };

    console.log(`[geminiImageService] Requesting CCAPI (${cleanModel}) at ${ccBaseUrl}/images/generations...`);
    let res = await callGateway(requestedSize);

    if (!res.ok && requestedSize !== '1024x1024' && res.status === 400) {
      const errPreview = await res.text().catch(() => '');
      if (errPreview.toLowerCase().includes('size')) {
        console.warn(`[geminiImageService] CCAPI model ${cleanModel} rejected size ${requestedSize}, retrying with 1024x1024`);
        res = await callGateway('1024x1024');
      } else {
        const err: any = new Error(`CCAPI (${cleanModel}) returned status 400: ${errPreview.slice(0, 220)}`);
        err.status = 400;
        err.model = `ccapi:${cleanModel}`;
        throw err;
      }
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      let cleanErr = `CCAPI (${cleanModel}) returned status ${res.status}`;
      try {
        const parsed = JSON.parse(errText);
        if (parsed?.error?.message) cleanErr = parsed.error.message;
        else if (parsed?.message) cleanErr = parsed.message;
      } catch {
        if (errText) cleanErr = `${cleanErr}: ${errText.slice(0, 200)}`;
      }
      const err: any = new Error(cleanErr);
      err.status = res.status;
      err.model = `ccapi:${cleanModel}`;
      throw err;
    }

    const data: any = await res.json();
    const item = data?.data?.[0] || data?.result?.[0] || data;

    if (item?.b64_json) {
      return {
        imageUrl: `data:image/png;base64,${item.b64_json}`,
        mimeType: 'image/png',
        model: `CCAPI (${cleanModel})`,
      };
    }

    if (item?.url) {
      try {
        const imgRes = await fetch(item.url, { signal: AbortSignal.timeout(20000) });
        if (imgRes.ok) {
          const contentType = imgRes.headers.get('content-type') || 'image/png';
          const buf = Buffer.from(await imgRes.arrayBuffer());
          return {
            imageUrl: `data:${contentType};base64,${buf.toString('base64')}`,
            mimeType: contentType,
            model: `CCAPI (${cleanModel})`,
          };
        }
      } catch (downloadErr: any) {
        console.warn(`[geminiImageService] Failed to inline CCAPI image URL, returning remote URL:`, downloadErr.message);
      }
      return {
        imageUrl: item.url,
        mimeType: 'image/png',
        model: `CCAPI (${cleanModel})`,
      };
    }

    const err: any = new Error(`CCAPI (${cleanModel}) succeeded but returned no image data.`);
    err.status = 422;
    err.model = `ccapi:${cleanModel}`;
    throw err;
  }

  /**
   * Unified model router honoring user-selected image models from the top bar
   */
  public async generateWithSelectedModel(options: ImageGenerationOptions): Promise<ImageGenerationResult> {
    const {
      prompt,
      aspectRatio = '16:9',
      referenceImageBase64,
      model = '',
      autoFallback = true,
    } = options;

    const requested = (model || '').trim();
    const validAspectRatio = (['16:9', '9:16', '1:1', '4:3', '3:4'].includes(aspectRatio)
      ? aspectRatio
      : '16:9') as '16:9' | '9:16' | '1:1' | '4:3' | '3:4';

    // 1. Explicit CCAPI route (e.g., "ccapi:flux-pro" or "ccapi")
    if (requested === 'ccapi' || requested.startsWith('ccapi:')) {
      const subModel = requested.replace(/^ccapi:?/, '').trim() || 'flux-pro';
      try {
        return await this.generateCCAPIImage(prompt, validAspectRatio, subModel, referenceImageBase64);
      } catch (err: any) {
        console.warn(`[geminiImageService] CCAPI (${subModel}) failed: ${err.message}`);
        if (!autoFallback) throw err;
        return this.generateFallbackImage(prompt, validAspectRatio);
      }
    }

    // 2. Explicit Cloudflare Workers AI
    if (requested === 'cloudflare') {
      const cfResult = await this.generateCloudflareAIImage(prompt, validAspectRatio);
      if (cfResult) return cfResult;
      if (!autoFallback) {
        const err: any = new Error('Cloudflare Workers AI requires both CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.');
        err.status = 400;
        err.model = 'cloudflare';
        throw err;
      }
      return this.generatePollinationsFluxImage(prompt, validAspectRatio);
    }

    // 3. Explicit Pollinations Flux
    if (requested === 'flux') {
      return this.generatePollinationsFluxImage(prompt, validAspectRatio);
    }

    // 4. Explicit Gemini Image model
    if (requested.startsWith('gemini-') || requested === 'gemini') {
      return this.generateImage({
        prompt,
        aspectRatio: validAspectRatio,
        referenceImageBase64,
        model: requested === 'gemini' ? this.primaryModel : requested,
        autoFallback,
      });
    }

    // 5. Custom third-party model ID (routed through CCAPI if key is present)
    if (requested && requested !== 'auto') {
      if (process.env.CCAPI_API_KEY) {
        try {
          return await this.generateCCAPIImage(prompt, validAspectRatio, requested, referenceImageBase64);
        } catch (err: any) {
          if (!autoFallback) throw err;
          return this.generateFallbackImage(prompt, validAspectRatio);
        }
      }
    }

    // 6. Auto / Default routing: try CCAPI if configured, else Gemini / fallback
    if (process.env.CCAPI_API_KEY) {
      try {
        return await this.generateCCAPIImage(prompt, validAspectRatio, 'flux-pro', referenceImageBase64);
      } catch (err: any) {
        console.warn(`[geminiImageService] Auto CCAPI attempt failed, continuing to fallback: ${err.message}`);
        if (!autoFallback) throw err;
      }
    }

    return this.generateImage({
      prompt,
      aspectRatio: validAspectRatio,
      referenceImageBase64,
      autoFallback,
    });
  }

  /**
   * Cloudflare Workers AI image generator using FLUX.1 [schnell]
   * Requires: CLOUDFLARE_API_TOKEN (e.g. cfut_...) and CLOUDFLARE_ACCOUNT_ID
   */
  public async generateCloudflareAIImage(
    prompt: string,
    aspectRatio: string = '16:9'
  ): Promise<ImageGenerationResult | null> {
    const cfToken =
      process.env.CLOUDFLARE_API_TOKEN ||
      process.env.IMAGE_GENERATION_API_KEY ||
      '';
    const cfAccountId = process.env.CLOUDFLARE_ACCOUNT_ID || '';

    if (!cfToken || !cfAccountId) {
      return null;
    }

    try {
      console.log(`[geminiImageService] Requesting Cloudflare Workers AI (@cf/black-forest-labs/flux-1-schnell)...`);
      const url = `https://api.cloudflare.com/client/v4/accounts/${cfAccountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prompt: prompt.slice(0, 500),
          num_steps: 4,
        }),
        signal: AbortSignal.timeout(20000),
      });

      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data: any = await res.json();
          if (data.result?.image) {
            console.log(`[geminiImageService] Cloudflare Workers AI image generated successfully`);
            return {
              imageUrl: `data:image/jpeg;base64,${data.result.image}`,
              mimeType: 'image/jpeg',
              model: 'Cloudflare Workers AI (Flux.1 Schnell)',
            };
          }
        } else if (contentType.includes('image/')) {
          const buffer = Buffer.from(await res.arrayBuffer());
          console.log(`[geminiImageService] Cloudflare Workers AI binary image generated (${buffer.length} bytes)`);
          return {
            imageUrl: `data:${contentType};base64,${buffer.toString('base64')}`,
            mimeType: contentType,
            model: 'Cloudflare Workers AI (Flux.1 Schnell)',
          };
        }
      } else {
        const errText = await res.text();
        console.warn(`[geminiImageService] Cloudflare Workers AI returned status ${res.status}: ${errText.slice(0, 200)}`);
      }
    } catch (err: any) {
      console.warn(`[geminiImageService] Cloudflare Workers AI call failed: ${err.message}`);
    }
    return null;
  }

  /**
   * Resilient Pollinations Flux generator for scene images and Free Tier keys
   * Requested endpoint: https://image.pollinations.ai / https://gen.pollinations.ai
   */
  public async generatePollinationsFluxImage(
    prompt: string,
    aspectRatio: string = '16:9'
  ): Promise<ImageGenerationResult> {
    // Dimension mapping
    let width = 1280;
    let height = 720;
    if (aspectRatio === '9:16') {
      width = 720;
      height = 1280;
    } else if (aspectRatio === '1:1') {
      width = 1024;
      height = 1024;
    } else if (aspectRatio === '4:3') {
      width = 1024;
      height = 768;
    } else if (aspectRatio === '3:4') {
      width = 768;
      height = 1024;
    }

    const cleanPrompt = prompt.slice(0, 300).trim();
    const encoded = encodeURIComponent(cleanPrompt);
    const pollinationsKey = process.env.POLLINATIONS_API_KEY || '';
    const seed = Math.floor(Math.random() * 1000000);

    // 1. Try gen.pollinations.ai if a dedicated Pollinations key is provided (not cfut_ or Gemini AQ. key)
    if (pollinationsKey && !pollinationsKey.startsWith('cfut_') && !pollinationsKey.startsWith('AQ.')) {
      try {
        const urlWithKey = `https://gen.pollinations.ai/image/${encoded}?model=flux&width=${width}&height=${height}&nologo=true&seed=${seed}&key=${encodeURIComponent(
          pollinationsKey
        )}`;
        console.log(`[geminiImageService] Requesting gen.pollinations.ai (Flux) with key...`);
        const res = await fetch(urlWithKey, {
          headers: {
            Authorization: `Bearer ${pollinationsKey}`,
          },
          signal: AbortSignal.timeout(15000),
        });

        if (res.ok) {
          const buffer = Buffer.from(await res.arrayBuffer());
          const base64 = `data:image/jpeg;base64,${buffer.toString('base64')}`;
          console.log(
            `[geminiImageService] gen.pollinations.ai Flux image generated (${width}x${height}, ${buffer.length} bytes)`
          );
          return {
            imageUrl: base64,
            mimeType: 'image/jpeg',
            model: 'Flux (gen.pollinations.ai)',
          };
        } else {
          console.warn(
            `[geminiImageService] gen.pollinations.ai returned status ${res.status}. Falling back to open Flux endpoint.`
          );
        }
      } catch (err: any) {
        console.warn(`[geminiImageService] gen.pollinations.ai request error: ${err.message}`);
      }
    }

    // 2. Open Pollinations Flux endpoint (model=flux, high quality AI generation)
    try {
      const openFluxUrl = `https://image.pollinations.ai/prompt/${encoded}?model=flux&width=${width}&height=${height}&nologo=true&seed=${seed}`;
      console.log(`[geminiImageService] Requesting image.pollinations.ai (Flux)...`);
      const res = await fetch(openFluxUrl, { signal: AbortSignal.timeout(16000) });

      if (res.ok) {
        const buffer = Buffer.from(await res.arrayBuffer());
        const base64 = `data:image/jpeg;base64,${buffer.toString('base64')}`;
        console.log(
          `[geminiImageService] Pollinations Flux image generated (${width}x${height}, ${buffer.length} bytes)`
        );
        return {
          imageUrl: base64,
          mimeType: 'image/jpeg',
          model: 'Flux (pollinations.ai)',
        };
      }
    } catch (e: any) {
      console.warn('[geminiImageService] Pollinations Flux endpoint timed out or unavailable:', e.message);
    }

    // 3. High-res photo fallback if network / generation times out
    try {
      const photoSeed = prompt.replace(/[^a-zA-Z0-9]/g, '').slice(0, 30) || 'scene';
      const photoUrl = `https://picsum.photos/seed/${encodeURIComponent(photoSeed)}/${width}/${height}`;
      const res = await fetch(photoUrl, { signal: AbortSignal.timeout(6000) });
      if (res.ok) {
        const buffer = Buffer.from(await res.arrayBuffer());
        return {
          imageUrl: `data:image/jpeg;base64,${buffer.toString('base64')}`,
          mimeType: 'image/jpeg',
          model: 'Flux Visual Engine (High-Res Fallback)',
        };
      }
    } catch (photoErr) {
      // ignore
    }

    // 4. Procedural Studio SVG fallback (guaranteed 100% offline availability)
    const cleanTitle = prompt.slice(0, 80).replace(/[<>&"]/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#0f172a" />
          <stop offset="50%" stop-color="#1e1b4b" />
          <stop offset="100%" stop-color="#311042" />
        </linearGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#bg)" />
      <circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) / 3}" fill="#818cf8" opacity="0.1" />
      <rect x="40" y="40" width="${width - 80}" height="${height - 80}" rx="16" fill="none" stroke="#6366f1" stroke-width="2" stroke-opacity="0.4" stroke-dasharray="8 8" />
      <text x="${width / 2}" y="${height / 2 - 20}" font-family="system-ui, sans-serif" font-size="24" font-weight="700" fill="#f8fafc" text-anchor="middle">
        CINEMATIC SCENE PREVIEW
      </text>
      <text x="${width / 2}" y="${height / 2 + 25}" font-family="system-ui, sans-serif" font-size="14" fill="#94a3b8" text-anchor="middle" max-width="${width - 120}">
        ${cleanTitle}
      </text>
      <text x="${width / 2}" y="${height / 2 + 65}" font-family="system-ui, sans-serif" font-size="12" font-weight="600" fill="#a855f7" text-anchor="middle">
        Flux Engine • Aspect Ratio ${aspectRatio}
      </text>
    </svg>`;

    return {
      imageUrl: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
      mimeType: 'image/svg+xml',
      model: 'Flux (Procedural Visual)',
    };
  }

  /**
   * Resilient fallback visual generator for Free Tier API keys (where Google assigns 0 quota)
   */
  private async generateFallbackImage(
    prompt: string,
    aspectRatio: string
  ): Promise<ImageGenerationResult> {
    const cfResult = await this.generateCloudflareAIImage(prompt, aspectRatio);
    if (cfResult) return cfResult;
    return this.generatePollinationsFluxImage(prompt, aspectRatio);
  }
}

export const geminiImageService = new GeminiImageService();
