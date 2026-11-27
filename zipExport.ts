import JSZip from 'jszip';
import { Project } from '../types';

export async function exportProjectZip(project: Project): Promise<void> {
  const zip = new JSZip();

  // Root project meta
  zip.file('project.json', JSON.stringify(project, null, 2));

  // 1. Script folder
  const scriptFolder = zip.folder('script');
  if (scriptFolder) {
    if (project.script?.fullText) {
      scriptFolder.file('script.txt', project.script.fullText);
    }
    if (project.script?.sections) {
      const sectionFormatted = project.script.sections
        .map(
          (s) =>
            `=== ${s.type} (${s.title}) [~${s.estimatedSeconds}s] ===\n${s.content}\n`
        )
        .join('\n');
      scriptFolder.file('script_sections.txt', sectionFormatted);
      scriptFolder.file('script_data.json', JSON.stringify(project.script, null, 2));
    }
  }

  // 2. Research folder
  const researchFolder = zip.folder('research');
  if (researchFolder && project.research) {
    researchFolder.file('research_notes.json', JSON.stringify(project.research, null, 2));
    const txtNotes = project.research
      .map(
        (r, i) =>
          `[#${i + 1}] CLAIM: ${r.claim}\nSTATUS: ${r.status} (Confidence: ${r.confidence}%)\nEVIDENCE: ${r.evidence}\nSOURCE: ${r.sourceTitle || 'N/A'} (${r.sourceUrl || 'N/A'})\n`
      )
      .join('\n---\n\n');
    researchFolder.file('research_notes.txt', txtNotes);
  }

  // 3. Characters folder
  const charactersFolder = zip.folder('characters');
  if (charactersFolder && project.characters) {
    charactersFolder.file(
      'character_profiles.json',
      JSON.stringify(project.characters, null, 2)
    );

    project.characters.forEach((char, idx) => {
      if (char.referenceImage && char.referenceImage.startsWith('data:image')) {
        const base64Data = char.referenceImage.split(',')[1];
        charactersFolder.file(`character_${idx + 1}_${char.name.replace(/[^a-zA-Z0-9]/g, '_')}.png`, base64Data, {
          base64: true,
        });
      }
    });
  }

  // 4. Prompts folder
  const promptsFolder = zip.folder('prompts');
  if (promptsFolder && project.scenes) {
    let imgPrompts = '';
    let vidPrompts = '';

    project.scenes.forEach((sc, i) => {
      imgPrompts += `--- Scene ${i + 1} (${sc.storyLine}) ---\n${sc.imagePrompt}\n\n`;
      vidPrompts += `--- Scene ${i + 1} Animation (Camera: ${sc.camera}) ---\n${sc.videoPrompt}\n\n`;
    });

    promptsFolder.file('image_prompts.txt', imgPrompts);
    promptsFolder.file('video_prompts.txt', vidPrompts);
  }

  // 5. Images folder
  const imagesFolder = zip.folder('images');
  if (imagesFolder && project.scenes) {
    project.scenes.forEach((sc, i) => {
      if (sc.imageAsset && sc.imageAsset.startsWith('data:image')) {
        const base64Data = sc.imageAsset.split(',')[1];
        imagesFolder.file(`scene_${String(i + 1).padStart(2, '0')}.png`, base64Data, {
          base64: true,
        });
      }
    });

    if (project.seo?.thumbnailAsset && project.seo.thumbnailAsset.startsWith('data:image')) {
      const base64Data = project.seo.thumbnailAsset.split(',')[1];
      imagesFolder.file('youtube_thumbnail.png', base64Data, { base64: true });
    }
  }

  // 6. Audio folder
  const audioFolder = zip.folder('audio');
  if (audioFolder && project.voiceover?.audioUrl) {
    if (project.voiceover.audioUrl.startsWith('data:audio')) {
      const base64Data = project.voiceover.audioUrl.split(',')[1];
      audioFolder.file('voiceover.wav', base64Data, { base64: true });
    }
  }

  // 7. Subtitles folder
  const subtitlesFolder = zip.folder('subtitles');
  if (subtitlesFolder && project.subtitles) {
    if (project.subtitles.srt) {
      subtitlesFolder.file('subtitles.srt', project.subtitles.srt);
    }
    if (project.subtitles.vtt) {
      subtitlesFolder.file('subtitles.vtt', project.subtitles.vtt);
    }
  }

  // 8. SEO folder
  const seoFolder = zip.folder('seo');
  if (seoFolder && project.seo) {
    seoFolder.file('seo_data.json', JSON.stringify(project.seo, null, 2));

    const seoTxt = `YOUTUBE TITLES (5 High-CTR Options):
${project.seo.titles.map((t, i) => `${i + 1}. ${t}`).join('\n')}

DESCRIPTION:
${project.seo.description}

TAGS:
${project.seo.tags.join(', ')}

KEYWORDS:
${project.seo.keywords.join(', ')}

HASHTAGS:
${project.seo.hashtags.join(' ')}

PINNED COMMENT:
${project.seo.pinnedComment}

THUMBNAIL CONCEPT:
- Focal Point: ${project.seo.thumbnailConcept.focalPoint}
- Text Overlay: "${project.seo.thumbnailConcept.textOverlay}"
- Color Palette: ${project.seo.thumbnailConcept.colorPalette}
- Curiosity Hook: ${project.seo.thumbnailConcept.curiosityHook}
`;
    seoFolder.file('youtube_package.txt', seoTxt);
  }

  // Generate ZIP blob and trigger download
  const content = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(content);
  const a = document.createElement('a');
  a.href = url;
  const safeTitle = (project.title || 'AI-Video-Factory')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40);
  a.download = `${safeTitle}-project-package.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
