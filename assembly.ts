import { Scene, SubtitleCue, SubtitleStyle, TransitionType } from '../types';

export interface AssemblyOptions {
  scenes: Scene[];
  cues: SubtitleCue[];
  subtitleStyle: SubtitleStyle;
  aspectRatio: '16:9' | '9:16' | '1:1';
  voiceoverAudioUrl?: string;
  bgMusicAudioUrl?: string;
  voiceoverVolume: number; // 0 to 1
  bgMusicVolume: number; // 0 to 1
}

export class VideoAssembler {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private options: AssemblyOptions;
  private loadedImages: Map<string, HTMLImageElement> = new Map();
  private loadedVideos: Map<string, HTMLVideoElement> = new Map();
  private voiceoverAudio?: HTMLAudioElement;
  private bgMusicAudio?: HTMLAudioElement;

  private isPlaying = false;
  private currentTime = 0; // seconds
  private totalDuration = 0;
  private animFrameId?: number;
  private lastTimestamp = 0;
  private onTimeUpdate?: (time: number, total: number) => void;
  private onEnded?: () => void;

  constructor(canvas: HTMLCanvasElement, options: AssemblyOptions) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.options = options;

    this.calculateTotalDuration();
    this.resizeCanvas();
  }

  public updateOptions(options: AssemblyOptions) {
    this.options = options;
    this.calculateTotalDuration();
    this.resizeCanvas();
    if (this.voiceoverAudio) {
      this.voiceoverAudio.volume = options.voiceoverVolume;
    }
    if (this.bgMusicAudio) {
      this.bgMusicAudio.volume = options.bgMusicVolume;
    }
    this.renderFrame(this.currentTime);
  }

  private calculateTotalDuration() {
    this.totalDuration = this.options.scenes.reduce(
      (sum, sc) => sum + (sc.duration || 5),
      0
    );
  }

  private resizeCanvas() {
    const { aspectRatio } = this.options;
    if (aspectRatio === '9:16') {
      this.canvas.width = 720;
      this.canvas.height = 1280;
    } else if (aspectRatio === '1:1') {
      this.canvas.width = 1080;
      this.canvas.height = 1080;
    } else {
      this.canvas.width = 1280;
      this.canvas.height = 720;
    }
  }

  public async preloadAssets(): Promise<void> {
    const promises: Promise<any>[] = [];

    // Preload images
    for (const sc of this.options.scenes) {
      if (sc.imageAsset && !this.loadedImages.has(sc.id)) {
        const p = new Promise((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            this.loadedImages.set(sc.id, img);
            resolve(img);
          };
          img.onerror = () => resolve(null);
          img.src = sc.imageAsset!;
        });
        promises.push(p);
      }

      if (sc.videoAsset && !this.loadedVideos.has(sc.id)) {
        const p = new Promise((resolve) => {
          const vid = document.createElement('video');
          vid.crossOrigin = 'anonymous';
          vid.src = sc.videoAsset!;
          vid.muted = true;
          vid.playsInline = true;
          vid.preload = 'auto';
          vid.onloadeddata = () => {
            this.loadedVideos.set(sc.id, vid);
            resolve(vid);
          };
          vid.onerror = () => resolve(null);
        });
        promises.push(p);
      }
    }

    if (this.options.voiceoverAudioUrl) {
      const p = new Promise((resolve) => {
        const audio = new Audio(this.options.voiceoverAudioUrl);
        audio.volume = this.options.voiceoverVolume;
        audio.oncanplaythrough = () => {
          this.voiceoverAudio = audio;
          resolve(audio);
        };
        audio.onerror = () => resolve(null);
      });
      promises.push(p);
    }

    if (this.options.bgMusicAudioUrl) {
      const p = new Promise((resolve) => {
        const audio = new Audio(this.options.bgMusicAudioUrl);
        audio.volume = this.options.bgMusicVolume;
        audio.loop = true;
        audio.oncanplaythrough = () => {
          this.bgMusicAudio = audio;
          resolve(audio);
        };
        audio.onerror = () => resolve(null);
      });
      promises.push(p);
    }

    await Promise.all(promises);
    this.renderFrame(this.currentTime);
  }

  public setCallbacks(
    onTimeUpdate: (time: number, total: number) => void,
    onEnded: () => void
  ) {
    this.onTimeUpdate = onTimeUpdate;
    this.onEnded = onEnded;
  }

  public play() {
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.lastTimestamp = performance.now();

    if (this.voiceoverAudio) {
      this.voiceoverAudio.currentTime = this.currentTime;
      this.voiceoverAudio.play().catch(() => {});
    }
    if (this.bgMusicAudio) {
      this.bgMusicAudio.currentTime = this.currentTime % (this.bgMusicAudio.duration || 1);
      this.bgMusicAudio.play().catch(() => {});
    }

    this.tick(performance.now());
  }

  public pause() {
    this.isPlaying = false;
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = undefined;
    }
    if (this.voiceoverAudio) {
      this.voiceoverAudio.pause();
    }
    if (this.bgMusicAudio) {
      this.bgMusicAudio.pause();
    }
  }

  public seek(seconds: number) {
    this.currentTime = Math.max(0, Math.min(seconds, this.totalDuration));
    if (this.voiceoverAudio) {
      this.voiceoverAudio.currentTime = this.currentTime;
    }
    if (this.bgMusicAudio && this.bgMusicAudio.duration) {
      this.bgMusicAudio.currentTime = this.currentTime % this.bgMusicAudio.duration;
    }
    this.renderFrame(this.currentTime);
    if (this.onTimeUpdate) {
      this.onTimeUpdate(this.currentTime, this.totalDuration);
    }
  }

  private tick = (timestamp: number) => {
    if (!this.isPlaying) return;

    const delta = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;

    this.currentTime += delta;
    if (this.currentTime >= this.totalDuration) {
      this.currentTime = this.totalDuration;
      this.pause();
      if (this.onEnded) this.onEnded();
      return;
    }

    this.renderFrame(this.currentTime);

    if (this.onTimeUpdate) {
      this.onTimeUpdate(this.currentTime, this.totalDuration);
    }

    this.animFrameId = requestAnimationFrame(this.tick);
  };

  private getSceneAtTime(time: number): {
    scene: Scene;
    sceneIndex: number;
    sceneStartTime: number;
    localTime: number;
    duration: number;
  } | null {
    let accumulated = 0;
    for (let i = 0; i < this.options.scenes.length; i++) {
      const sc = this.options.scenes[i];
      const duration = sc.duration || 5;
      if (time >= accumulated && time < accumulated + duration) {
        return {
          scene: sc,
          sceneIndex: i,
          sceneStartTime: accumulated,
          localTime: time - accumulated,
          duration,
        };
      }
      accumulated += duration;
    }
    // Return last scene if at exact end
    if (this.options.scenes.length > 0) {
      const lastIdx = this.options.scenes.length - 1;
      const lastScene = this.options.scenes[lastIdx];
      const dur = lastScene.duration || 5;
      return {
        scene: lastScene,
        sceneIndex: lastIdx,
        sceneStartTime: this.totalDuration - dur,
        localTime: dur,
        duration: dur,
      };
    }
    return null;
  }

  public renderFrame(time: number) {
    const { width, height } = this.canvas;
    const ctx = this.ctx;

    ctx.fillStyle = '#0a0a0c';
    ctx.fillRect(0, 0, width, height);

    const current = this.getSceneAtTime(time);
    if (!current) {
      // Empty state
      ctx.fillStyle = '#71717a';
      ctx.font = '24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No scenes available to render', width / 2, height / 2);
      return;
    }

    const { scene, localTime, duration, sceneIndex } = current;
    const transition = scene.transition || 'fade';
    const transitionDuration = 0.8; // seconds

    // Render primary scene visual (Ken Burns on static image or video frame)
    this.drawSceneVisual(scene, localTime, duration, 1.0);

    // Transition handling
    if (localTime < transitionDuration && sceneIndex > 0) {
      const progress = localTime / transitionDuration;
      const prevScene = this.options.scenes[sceneIndex - 1];

      if (transition === 'fade') {
        // Fade in from black
        const alpha = 1 - progress;
        ctx.fillStyle = `rgba(0,0,0,${alpha})`;
        ctx.fillRect(0, 0, width, height);
      } else if (transition === 'crossfade') {
        // Draw previous scene fading out
        ctx.save();
        ctx.globalAlpha = 1 - progress;
        this.drawSceneVisual(prevScene, prevScene.duration || 5, prevScene.duration || 5, 1 - progress);
        ctx.restore();
      }
    }

    // Render Subtitles
    this.renderSubtitles(time);
  }

  private drawSceneVisual(
    scene: Scene,
    localTime: number,
    duration: number,
    alpha: number = 1.0
  ) {
    const { width, height } = this.canvas;
    const ctx = this.ctx;
    const progress = Math.min(1, Math.max(0, localTime / duration));

    const videoEl = this.loadedVideos.get(scene.id);
    const imgEl = this.loadedImages.get(scene.id);

    ctx.save();
    ctx.globalAlpha = alpha;

    if (videoEl && videoEl.readyState >= 2) {
      // Real animated video playback
      if (Math.abs(videoEl.currentTime - (localTime % (videoEl.duration || 1))) > 0.3) {
        videoEl.currentTime = localTime % (videoEl.duration || 1);
      }
      this.drawImageCover(videoEl, 0, 0, width, height);
    } else {
      // Requirement 4 & 16: An image asset MUST NEVER be treated as a video asset.
      // Do NOT silently convert still image into a fake video.
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, '#0f172a');
      gradient.addColorStop(0.5, '#1e1b4b');
      gradient.addColorStop(1, '#09090b');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);

      // Warning box
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Scene ${String(scene.order).padStart(2, '0')} video is missing.`, width / 2, height / 2 - 20);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText('Generate the animation first. Real moving video required.', width / 2, height / 2 + 18);

      ctx.fillStyle = '#64748b';
      ctx.font = '12px monospace';
      ctx.fillText(`imageAssetId: ${scene.imageAssetId || 'none'} • videoAssetId: ${scene.videoAssetId || 'pending'}`, width / 2, height / 2 + 50);
    }

    ctx.restore();
  }

  private drawImageCover(
    img: HTMLImageElement | HTMLVideoElement,
    x: number,
    y: number,
    w: number,
    h: number
  ) {
    const ctx = this.ctx;
    const imgW = (img as HTMLVideoElement).videoWidth || img.width;
    const imgH = (img as HTMLVideoElement).videoHeight || img.height;

    if (!imgW || !imgH) return;

    const imgRatio = imgW / imgH;
    const targetRatio = w / h;

    let sWidth, sHeight, sx, sy;

    if (imgRatio > targetRatio) {
      sHeight = imgH;
      sWidth = imgH * targetRatio;
      sx = (imgW - sWidth) / 2;
      sy = 0;
    } else {
      sWidth = imgW;
      sHeight = imgW / targetRatio;
      sx = 0;
      sy = (imgH - sHeight) / 2;
    }

    ctx.drawImage(img, sx, sy, sWidth, sHeight, x, y, w, h);
  }

  private renderSubtitles(time: number) {
    const cue = this.options.cues.find(
      (c) => time >= c.startTime && time <= c.endTime
    );
    if (!cue || !cue.text.trim()) return;

    const { width, height } = this.canvas;
    const ctx = this.ctx;
    const style = this.options.subtitleStyle || 'clean';
    const text = cue.text.trim();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const bottomMargin = height * 0.12;
    const y = height - bottomMargin;

    if (style === 'social_media') {
      // MrBeast / TikTok viral yellow-white highlight font
      const fontSize = Math.round(width * 0.045);
      ctx.font = `900 ${fontSize}px "Inter", "Impact", sans-serif`;

      // Thick black stroke
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 8;
      ctx.strokeText(text.toUpperCase(), width / 2, y);

      // Bright yellow fill with subtle glow
      ctx.fillStyle = '#facc15';
      ctx.fillText(text.toUpperCase(), width / 2, y);
    } else if (style === 'bold') {
      const fontSize = Math.round(width * 0.038);
      ctx.font = `bold ${fontSize}px sans-serif`;

      const textWidth = ctx.measureText(text).width;
      const padX = 24;
      const padY = 12;

      // Dark translucent pill box
      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.beginPath();
      ctx.roundRect(
        width / 2 - textWidth / 2 - padX,
        y - fontSize / 2 - padY,
        textWidth + padX * 2,
        fontSize + padY * 2,
        8
      );
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, width / 2, y);
    } else if (style === 'cinematic') {
      const fontSize = Math.round(width * 0.032);
      ctx.font = `italic ${fontSize}px "Georgia", serif`;

      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#f4f4f5';
      ctx.fillText(text, width / 2, y);
    } else {
      // Clean standard YouTube subtitle
      const fontSize = Math.round(width * 0.035);
      ctx.font = `600 ${fontSize}px sans-serif`;

      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 6;
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 4;
      ctx.strokeText(text, width / 2, y);

      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, width / 2, y);
    }

    ctx.restore();
  }

  // Export recording to WebM / MP4 video file
  public async exportRenderedVideo(
    onProgress?: (progress: number) => void
  ): Promise<Blob> {
    const originalTime = this.currentTime;
    const wasPlaying = this.isPlaying;
    this.pause();

    const stream = this.canvas.captureStream(30);

    // Mix audio tracks if available
    let combinedStream: MediaStream = stream;
    if (this.voiceoverAudio && (window as any).AudioContext) {
      try {
        const audioCtx = new AudioContext();
        const dest = audioCtx.createMediaStreamDestination();

        const vSource = audioCtx.createMediaElementSource(this.voiceoverAudio);
        vSource.connect(dest);

        dest.stream.getAudioTracks().forEach((track) => {
          combinedStream.addTrack(track);
        });
      } catch (e) {
        console.warn('Could not attach audio to video capture stream', e);
      }
    }

    const mimeTypes = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    let selectedMime = 'video/webm';
    for (const mime of mimeTypes) {
      if (MediaRecorder.isTypeSupported(mime)) {
        selectedMime = mime;
        break;
      }
    }

    const recorder = new MediaRecorder(combinedStream, {
      mimeType: selectedMime,
      videoBitsPerSecond: 5000000,
    });

    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    return new Promise(async (resolve, reject) => {
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: selectedMime });
        this.seek(originalTime);
        if (wasPlaying) this.play();
        resolve(blob);
      };

      recorder.onerror = (e) => reject(e);

      recorder.start();

      // Render step by step
      const fps = 30;
      const totalFrames = Math.ceil(this.totalDuration * fps);
      for (let f = 0; f < totalFrames; f++) {
        const t = f / fps;
        this.renderFrame(t);
        if (onProgress) {
          onProgress(Math.round((f / totalFrames) * 100));
        }
        await new Promise((r) => setTimeout(r, 1000 / fps));
      }

      recorder.stop();
    });
  }

  public destroy() {
    this.pause();
    this.loadedImages.clear();
    this.loadedVideos.clear();
  }
}
