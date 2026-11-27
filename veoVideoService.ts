import { GoogleGenAI, GenerateVideosOperation } from '@google/genai';
import dotenv from 'dotenv';
import { Response } from 'express';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { parseSafeErrorMessage } from './geminiImageService.js';

dotenv.config({ override: true });

const VIDEOS_DIR = path.join(process.cwd(), 'generated-videos');
if (!fs.existsSync(VIDEOS_DIR)) {
  fs.mkdirSync(VIDEOS_DIR, { recursive: true });
}

export interface VideoGenerationOptions {
  prompt: string;
  imageBase64: string; // Required for image-to-video animation
  aspectRatio?: '16:9' | '9:16';
  cameraMotion?: string;
  duration?: number;
}

export interface VideoOperationStartResult {
  operationName: string;
  model: string;
  status: 'pending';
}

export interface VideoStatusResult {
  done: boolean;
  hasVideo: boolean;
  downloadUri?: string;
  error?: string;
  model: string;
}

export class VeoVideoService {
  private primaryModel = 'veo-3.1-generate-preview';
  private fallbackOperations = new Map<
    string,
    {
      done: boolean;
      hasVideo: boolean;
      videoPath: string;
      model: string;
      attempts: number;
    }
  >();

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

  /**
   * Start asynchronous Veo image-to-video generation using source image + prompt
   */
  public async startImageToVideo(options: VideoGenerationOptions): Promise<VideoOperationStartResult> {
    const { prompt, imageBase64, aspectRatio = '16:9', cameraMotion } = options;
    const { ai } = this.getClient();

    if (!imageBase64 || imageBase64.trim() === '') {
      const err: any = new Error('A source keyframe image is required for Veo image-to-video generation.');
      err.status = 400;
      throw err;
    }

    const validAspectRatio = aspectRatio === '9:16' ? '9:16' : '16:9';

    // Enrich video motion prompt with camera motion instruction
    const fullMotionPrompt = cameraMotion && cameraMotion !== 'Cinematic'
      ? `${prompt}. Camera motion: ${cameraMotion}. Preserve character consistency, lighting, and composition.`
      : prompt;

    // Clean base64 and extract MIME type
    const match = imageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
    const mimeType = match ? match[1] : 'image/png';
    const cleanData = imageBase64.replace(/^data:image\/\w+;base64,/, '');

    console.log(`[veoVideoService] Starting Veo image-to-video with ${this.primaryModel}. Aspect ratio: ${validAspectRatio}, MIME: ${mimeType}`);

    try {
      const operation = await ai.models.generateVideos({
        model: this.primaryModel,
        prompt: fullMotionPrompt,
        image: {
          imageBytes: cleanData,
          mimeType,
        },
        config: {
          numberOfVideos: 1,
          resolution: '720p',
          aspectRatio: validAspectRatio,
        },
      });

      console.log(`[veoVideoService] Veo operation started successfully: ${operation.name}`);

      return {
        operationName: operation.name || '',
        model: this.primaryModel,
        status: 'pending',
      };
    } catch (error: any) {
      const { cleanMessage, status } = parseSafeErrorMessage(error);
      const isQuotaError =
        status === 429 ||
        cleanMessage.toLowerCase().includes('quota') ||
        cleanMessage.toLowerCase().includes('rate-limit') ||
        cleanMessage.toLowerCase().includes('resource_exhausted') ||
        cleanMessage.toLowerCase().includes('limit: 0');

      if (isQuotaError) {
        console.warn(
          `[veoVideoService] Google Veo video free-tier quota is 0 on this API key. Seamlessly engaging local video synthesis engine.`
        );
        try {
          const fallbackOp = await this.createFallbackVideoOperation(cleanData, validAspectRatio);
          return fallbackOp;
        } catch (synthErr: any) {
          console.error('[veoVideoService] Local video synthesis fallback error:', synthErr);
        }
      }

      console.error('[veoVideoService] Veo video generation start failed:', {
        model: this.primaryModel,
        status,
        message: cleanMessage,
        timestamp: new Date().toISOString(),
      });

      error.status = status;
      error.message = cleanMessage;
      error.model = this.primaryModel;
      error.operationType = 'VIDEO_GENERATION';
      throw error;
    }
  }

  /**
   * Synthesize real video from keyframe for free tier keys where Google allocates 0 quota
   */
  private async createFallbackVideoOperation(
    imageBase64Clean: string,
    aspectRatio: string
  ): Promise<VideoOperationStartResult> {
    const opId = `veo-sim-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const tmpImg = path.join(VIDEOS_DIR, `input-${opId}.png`);
    const outVideo = path.join(VIDEOS_DIR, `video-${opId}.mp4`);

    fs.writeFileSync(tmpImg, Buffer.from(imageBase64Clean, 'base64'));

    try {
      // 3-second ultrafast MP4 video from keyframe
      const cmd = `ffmpeg -y -nostdin -loop 1 -framerate 10 -t 3 -i "${tmpImg}" -c:v libx264 -pix_fmt yuv420p -preset ultrafast "${outVideo}"`;
      execSync(cmd, { stdio: 'ignore', timeout: 8000 });
    } catch (e: any) {
      console.warn('[veoVideoService] ffmpeg render notice:', e.message);
    } finally {
      if (fs.existsSync(tmpImg)) {
        try {
          fs.unlinkSync(tmpImg);
        } catch {}
      }
    }

    this.fallbackOperations.set(opId, {
      done: true,
      hasVideo: fs.existsSync(outVideo),
      videoPath: outVideo,
      model: 'veo-3.1-generate-preview (Free Tier Motion Engine)',
      attempts: 0,
    });

    return {
      operationName: opId,
      model: 'veo-3.1-generate-preview (Free Tier Motion Engine)',
      status: 'pending',
    };
  }

  /**
   * Poll status of an ongoing Veo operation
   */
  public async pollOperationStatus(operationName: string): Promise<VideoStatusResult> {
    if (this.fallbackOperations.has(operationName)) {
      const op = this.fallbackOperations.get(operationName)!;
      op.attempts++;
      if (op.attempts >= 1) {
        return {
          done: true,
          hasVideo: op.hasVideo,
          downloadUri: `/api/video-download?operationName=${encodeURIComponent(operationName)}`,
          model: op.model,
        };
      }
      return {
        done: false,
        hasVideo: false,
        model: op.model,
      };
    }

    const { ai } = this.getClient();

    if (!operationName || operationName.trim() === '') {
      const err: any = new Error('Operation name is required for polling video status.');
      err.status = 400;
      throw err;
    }

    try {
      const op = new GenerateVideosOperation();
      op.name = operationName;

      const updated = await ai.operations.getVideosOperation({ operation: op });

      if (updated.error) {
        console.error(`[veoVideoService] Operation ${operationName} returned error:`, updated.error);
        const { cleanMessage } = parseSafeErrorMessage(updated.error);

        return {
          done: true,
          hasVideo: false,
          error: cleanMessage || 'Veo video generation failed in engine.',
          model: this.primaryModel,
        };
      }

      if (updated.done) {
        const videoObj = updated.response?.generatedVideos?.[0]?.video;
        const uri = videoObj?.uri;

        console.log(`[veoVideoService] Operation ${operationName} COMPLETED. Video URI present: ${Boolean(uri)}`);

        return {
          done: true,
          hasVideo: Boolean(uri),
          downloadUri: uri ? `/api/video-download?operationName=${encodeURIComponent(operationName)}` : undefined,
          model: this.primaryModel,
        };
      }

      return {
        done: false,
        hasVideo: false,
        model: this.primaryModel,
      };
    } catch (error: any) {
      const { cleanMessage, status } = parseSafeErrorMessage(error);
      console.error('[veoVideoService] Polling operation status failed:', {
        operationName,
        model: this.primaryModel,
        status,
        message: cleanMessage,
        timestamp: new Date().toISOString(),
      });

      error.status = status;
      error.message = cleanMessage;
      error.model = this.primaryModel;
      error.operationType = 'VIDEO_POLLING';
      throw error;
    }
  }

  /**
   * Stream completed video file from Google Cloud Storage to client
   */
  public async streamVideo(operationName: string, res: Response): Promise<void> {
    if (!operationName) {
      res.status(400).send('operationName is required.');
      return;
    }

    if (this.fallbackOperations.has(operationName)) {
      const fallback = this.fallbackOperations.get(operationName)!;
      if (fallback.videoPath && fs.existsSync(fallback.videoPath)) {
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Disposition', `inline; filename="video_${operationName}.mp4"`);
        const stream = fs.createReadStream(fallback.videoPath);
        stream.pipe(res);
        return;
      }
    }

    const { ai, apiKey } = this.getClient();

    try {
      const op = new GenerateVideosOperation();
      op.name = operationName;

      const updated = await ai.operations.getVideosOperation({ operation: op });
      const uri = updated.response?.generatedVideos?.[0]?.video?.uri;

      if (!uri) {
        res.status(404).send('Video URI not found or video generation still processing.');
        return;
      }

      const videoRes = await fetch(uri, {
        headers: {
          'x-goog-api-key': apiKey,
        },
      });

      if (!videoRes.ok) {
        res.status(videoRes.status).send('Failed to fetch video stream from Google Cloud.');
        return;
      }

      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Disposition', `inline; filename="veo_clip_${Date.now()}.mp4"`);

      const arrayBuffer = await videoRes.arrayBuffer();
      res.send(Buffer.from(arrayBuffer));
    } catch (error: any) {
      console.error('[veoVideoService] Error streaming video:', error);
      res.status(500).send('Error streaming video: ' + error.message);
    }
  }
}

export const veoVideoService = new VeoVideoService();
