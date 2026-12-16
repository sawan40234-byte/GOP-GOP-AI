import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import {
  AI_MODES,
  sanitizeSvgMarkup,
  type AssistantModeId,
} from './src/utils/aiWorkspace.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

// Shared server-side Gemini clients (API key stays strictly on the backend)
function getGeminiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim();
}

const ai = new GoogleGenAI({
  apiKey: getGeminiKey() || 'MISSING_KEY',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: getGeminiKey() || 'MISSING_KEY',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function extractReadableErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message && typeof parsed.error.message === 'string') {
      return parsed.error.message;
    }
    if (typeof parsed?.message === 'string') {
      return parsed.message;
    }
  } catch {
    // Not raw JSON
  }
  return raw;
}

function isTransientError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('high demand') ||
    raw.includes('ECONNRESET') ||
    raw.includes('ETIMEDOUT')
  );
}

const PRIMARY_TEXT_MODEL = 'gemini-4-hydrogen';
const FAST_TEXT_MODEL = 'gemini-3.5-flash-lite';

async function withGeminiRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts && isTransientError(err)) {
        const delayMs = 500 * attempt;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

async function withModelFallback<T>(
  models: string[],
  fn: (model: string) => Promise<T>
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < models.length; i++) {
    try {
      return await fn(models[i]);
    } catch (err) {
      lastError = err;
      if (i < models.length - 1 && isTransientError(err)) {
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = extractReadableErrorMessage(err);
  if (!getGeminiKey()) {
    return {
      status: 503,
      message:
        'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403') || raw.includes('401')) {
    return {
      status: 403,
      message:
        'Your Gemini API key was rejected or lacks permission for this model. Please check Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Quota limit reached or this model requires a billing-enabled API key in Settings > Secrets.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: 'The requested AI model is currently unavailable for this key.',
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return {
      status: 503,
      message: 'The AI model is temporarily busy due to high demand. Please try again in a moment.',
    };
  }
  return {
    status: 500,
    message: raw || 'An unexpected AI service error occurred.',
  };
}

function isValidMode(mode: unknown): mode is AssistantModeId {
  return typeof mode === 'string' && mode in AI_MODES;
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'gop-gop-ai' });
  });

  // 1. Streaming Multimodal AI Chat (Chat, Writing, Coding, Study, Voice-Text)
  app.post('/api/ai/chat', async (req, res) => {
    if (!getGeminiKey()) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please configure GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { message, history, mode, imageBase64, imageMimeType } = req.body ?? {};
    const promptText = typeof message === 'string' ? message.trim() : '';
    const hasImage = typeof imageBase64 === 'string' && imageBase64.length > 0;

    if (!promptText && !hasImage) {
      res.status(400).json({ error: 'Please provide a message or an image.' });
      return;
    }
    if (promptText.length > 20000) {
      res.status(400).json({ error: 'Message exceeds the 20,000 character limit.' });
      return;
    }

    const activeMode: AssistantModeId = isValidMode(mode) ? mode : 'chat';
    const modeConfig = AI_MODES[activeMode];

    const contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> = [];
    if (Array.isArray(history)) {
      for (const item of history.slice(-16)) {
        if (
          item &&
          typeof item.content === 'string' &&
          item.content.trim().length > 0 &&
          (item.role === 'user' || item.role === 'assistant')
        ) {
          contents.push({
            role: item.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: item.content.slice(0, 12000) }],
          });
        }
      }
    }

    const currentParts: Array<Record<string, unknown>> = [];
    if (hasImage) {
      const safeMime =
        typeof imageMimeType === 'string' && /^image\/(png|jpeg|jpg|webp|gif)$/i.test(imageMimeType)
          ? imageMimeType
          : 'image/png';
      currentParts.push({
        inlineData: {
          mimeType: safeMime,
          data: imageBase64,
        },
      });
    }
    currentParts.push({
      text: promptText || 'Please analyze this uploaded image in detail.',
    });
    contents.push({ role: 'user', parts: currentParts });

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    try {
      const stream = await withModelFallback(
        [PRIMARY_TEXT_MODEL, FAST_TEXT_MODEL],
        (model) =>
          ai.models.generateContentStream({
            model,
            contents,
            config: {
              systemInstruction: modeConfig.systemInstruction,
            },
          })
      );

      for await (const chunk of stream) {
        const textChunk = chunk.text;
        if (textChunk) {
          res.write(`data: ${JSON.stringify({ text: textChunk })}\n\n`);
        }
      }
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.write(`data: ${JSON.stringify({ error: formatted.message })}\n\n`);
      res.end();
    }
  });

  // 2. Structured AI Translator
  app.post('/api/ai/translate', async (req, res) => {
    if (!getGeminiKey()) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
      return;
    }

    const { text, sourceLang, targetLang, tone } = req.body ?? {};
    const inputText = typeof text === 'string' ? text.trim() : '';
    const target = typeof targetLang === 'string' ? targetLang.trim() : 'Spanish';
    const source = typeof sourceLang === 'string' ? sourceLang.trim() : 'Auto-detect';
    const selectedTone = typeof tone === 'string' ? tone.trim() : 'Natural';

    if (!inputText) {
      res.status(400).json({ error: 'Please enter text to translate.' });
      return;
    }
    if (inputText.length > 6000) {
      res.status(400).json({ error: 'Translation text must be 6,000 characters or fewer.' });
      return;
    }

    try {
      const response = await withModelFallback(
        [FAST_TEXT_MODEL, PRIMARY_TEXT_MODEL],
        (model) =>
          ai.models.generateContent({
            model,
            contents: `Translate the following text from ${source} into ${target} using a ${selectedTone} tone:\n\n${inputText}`,
            config: {
              systemInstruction:
                'You are GOP GOP AI Translator. Provide accurate, natural translations, helpful pronunciation or grammar notes, and key phrase breakdowns.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                required: ['detectedLanguage', 'translatedText', 'pronunciationOrNotes', 'keyPhrases'],
                properties: {
                  detectedLanguage: { type: Type.STRING },
                  translatedText: { type: Type.STRING },
                  pronunciationOrNotes: { type: Type.STRING },
                  keyPhrases: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      required: ['original', 'translated'],
                      properties: {
                        original: { type: Type.STRING },
                        translated: { type: Type.STRING },
                      },
                    },
                  },
                },
              },
            },
          })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Voice Transcription (gemini-3.5-transcribe)
  app.post('/api/ai/voice/transcribe', async (req, res) => {
    if (!getGeminiKey()) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }

    const { audioBase64, mimeType } = req.body ?? {};
    if (typeof audioBase64 !== 'string' || !audioBase64.length) {
      res.status(400).json({ error: 'No audio recording was received.' });
      return;
    }

    const safeMime =
      typeof mimeType === 'string' && /^audio\/(webm|mp3|mpeg|wav|ogg|mp4|m4a)/i.test(mimeType)
        ? mimeType.split(';')[0]
        : 'audio/webm';

    try {
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              { inlineData: { mimeType: safeMime, data: audioBase64 } },
              { text: 'Transcribe this speech accurately into plain text. Return only the transcription.' },
            ],
          },
        })
      );
      res.json({ transcript: (response.text ?? '').trim() });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. Text-to-Speech Voice Output (gemini-3.8-flash-lite-tts via v1beta)
  app.post('/api/ai/voice/tts', async (req, res) => {
    if (!getGeminiKey()) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }

    const { text, voiceName, style } = req.body ?? {};
    const speakText = typeof text === 'string' ? text.trim() : '';
    if (!speakText) {
      res.status(400).json({ error: 'Text is required for speech generation.' });
      return;
    }

    const allowedVoices = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
    const selectedVoice = typeof voiceName === 'string' && allowedVoices.has(voiceName) ? voiceName : 'Kore';
    const voiceStyle = typeof style === 'string' && style.trim() ? style.trim().slice(0, 120) : 'Clear, warm, natural AI assistant';

    try {
      const response = await withGeminiRetry(() =>
        ttsAi.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: speakText.slice(0, 2000),
                  speechMetadata: {
                    style: voiceStyle,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: selectedVoice },
              },
            },
          },
        })
      );

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'Speech service returned no audio data.' });
        return;
      }

      res.json({ audioDataUrl: `data:audio/wav;base64,${base64Audio}` });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5A. AI Image Concept & Vector Artwork Studio (gemini-4-hydrogen)
  app.post('/api/ai/image/concept', async (req, res) => {
    if (!getGeminiKey()) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }

    const { prompt, style, aspectRatio } = req.body ?? {};
    const userPrompt = typeof prompt === 'string' ? prompt.trim() : '';
    if (!userPrompt) {
      res.status(400).json({ error: 'Please describe the image you want to create.' });
      return;
    }

    try {
      const response = await withModelFallback(
        [FAST_TEXT_MODEL, PRIMARY_TEXT_MODEL],
        (model) =>
          ai.models.generateContent({
            model,
            contents: `Create a visual art direction concept and a rich multi-layer SVG vector illustration depicting: "${userPrompt}". Style: "${style || 'Modern 3D & Editorial'}". Aspect ratio: "${aspectRatio || '1:1'}".`,
            config: {
              systemInstruction:
                'You are GOP GOP AI Image Studio Director. Always populate every JSON field thoroughly. refinedPrompt must be an expanded 2-3 sentence cinematic description with lighting, materials, lens, and mood. svgMarkup must be a complete standalone <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">...</svg> artwork featuring rich <defs> linear/radial gradients, background sky/backdrop, hero shapes, glow highlights, and depth layers—never empty, never include script tags or event handlers.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                required: ['title', 'refinedPrompt', 'lightingAndCamera', 'palette', 'svgMarkup'],
                properties: {
                  title: { type: Type.STRING, description: 'Short evocative artwork title' },
                  refinedPrompt: { type: Type.STRING, description: 'Detailed 2-3 sentence art direction prompt' },
                  lightingAndCamera: { type: Type.STRING, description: 'Camera angle, lighting setup, and lens notes' },
                  palette: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: '4 hex color codes matching the artwork',
                  },
                  svgMarkup: {
                    type: Type.STRING,
                    description: 'Complete valid <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">...</svg> vector illustration',
                  },
                },
              },
            },
          })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const safeSvg = typeof parsed.svgMarkup === 'string' ? sanitizeSvgMarkup(parsed.svgMarkup) : '';
      res.json({
        title: parsed.title || 'AI Visual Concept',
        refinedPrompt: parsed.refinedPrompt || userPrompt,
        lightingAndCamera: parsed.lightingAndCamera || '',
        palette: Array.isArray(parsed.palette) && parsed.palette.length > 0 ? parsed.palette.slice(0, 5) : ['#3B82F6', '#7C3AED', '#0F172A', '#E2E8F0'],
        svgDataUrl: safeSvg
          ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safeSvg)}`
          : null,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5B. High-Definition Raster Image Generation (gemini-3.1-flash-lite-image)
  app.post('/api/ai/image/generate', async (req, res) => {
    if (!getGeminiKey()) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }

    const { prompt, style, aspectRatio } = req.body ?? {};
    const userPrompt = typeof prompt === 'string' ? prompt.trim() : '';
    if (!userPrompt) {
      res.status(400).json({ error: 'Please describe the image you want to generate.' });
      return;
    }

    const allowedRatios = new Set(['1:1', '4:3', '16:9', '9:16', '3:4']);
    const ratio = typeof aspectRatio === 'string' && allowedRatios.has(aspectRatio) ? aspectRatio : '1:1';
    const fullPrompt = style ? `${userPrompt}. Art direction style: ${style}.` : userPrompt;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite-image',
        contents: { parts: [{ text: fullPrompt }] },
        config: {
          imageConfig: {
            aspectRatio: ratio,
          },
        },
      });

      let imageUrl: string | null = null;
      let caption = '';
      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.thought) continue;
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType ?? 'image/png';
          imageUrl = `data:${mime};base64,${part.inlineData.data}`;
        } else if (part.text) {
          caption += part.text;
        }
      }

      if (!imageUrl) {
        res.status(502).json({ error: 'No image data was returned by the model.' });
        return;
      }

      res.json({ imageUrl, caption: caption.trim() });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({
        error:
          formatted.status === 403 || formatted.status === 429
            ? 'HD Image Generation requires a billing-enabled GEMINI_API_KEY in Settings > Secrets. Use "Create Vector Concept" above for instant free-tier artwork.'
            : formatted.message,
      });
    }
  });

  // 6A. AI Video Storyboard & Director Script (gemini-4-hydrogen)
  app.post('/api/ai/video/storyboard', async (req, res) => {
    if (!getGeminiKey()) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }

    const { prompt, duration, aspectRatio, visualStyle } = req.body ?? {};
    const userPrompt = typeof prompt === 'string' ? prompt.trim() : '';
    if (!userPrompt) {
      res.status(400).json({ error: 'Please describe the video concept you want to direct.' });
      return;
    }

    try {
      const response = await withModelFallback(
        [FAST_TEXT_MODEL, PRIMARY_TEXT_MODEL],
        (model) =>
          ai.models.generateContent({
            model,
            contents: `Create a production-ready ${duration || '10s'} (${aspectRatio || '16:9'}) video storyboard in "${visualStyle || 'Cinematic'}" style for: "${userPrompt}".`,
            config: {
              systemInstruction:
                'You are GOP GOP AI Video Director. Break the video down into 3 to 4 crisp timed shots with camera motion, lighting, visual prompt, and audio/narration cues.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                required: ['title', 'logline', 'audioDirection', 'scenes'],
                properties: {
                  title: { type: Type.STRING },
                  logline: { type: Type.STRING },
                  audioDirection: { type: Type.STRING },
                  scenes: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      required: ['timecode', 'camera', 'visualAction', 'narrationOrSfx'],
                      properties: {
                        timecode: { type: Type.STRING },
                        camera: { type: Type.STRING },
                        visualAction: { type: Type.STRING },
                        narrationOrSfx: { type: Type.STRING },
                      },
                    },
                  },
                },
              },
            },
          })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 6B. AI Video Clip Rendering (gemini-omni-1.2-flash via Interactions API)
  app.post('/api/ai/video/generate', async (req, res) => {
    if (!getGeminiKey()) {
      res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
      return;
    }

    const { prompt, duration, aspectRatio, visualStyle } = req.body ?? {};
    const userPrompt = typeof prompt === 'string' ? prompt.trim() : '';
    if (!userPrompt) {
      res.status(400).json({ error: 'Please provide a video prompt.' });
      return;
    }

    const safeRatio = aspectRatio === '9:16' ? '9:16' : '16:9';
    const safeDuration = typeof duration === 'string' && /^(3|5|8|10)s$/.test(duration) ? duration : '5s';
    const fullPrompt = visualStyle ? `${userPrompt}. Visual style: ${visualStyle}.` : userPrompt;

    try {
      const interaction = await ai.interactions.create(
        {
          model: 'gemini-omni-1.2-flash',
          input: fullPrompt,
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: safeRatio,
            duration: safeDuration,
            resolution: '720p',
          },
        },
        { timeout: 300000 }
      );

      const videoPart = interaction.output_video;
      if (!videoPart?.data) {
        res.status(502).json({ error: 'Video generation returned no video payload.' });
        return;
      }
      const mime = videoPart.mime_type || 'video/mp4';
      res.json({ videoUrl: `data:${mime};base64,${videoPart.data}` });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({
        error:
          formatted.status === 403 || formatted.status === 429
            ? 'MP4 Video Rendering requires a billing-enabled GEMINI_API_KEY in Settings > Secrets. Use "Direct AI Storyboard" above for instant shot-by-shot production scripts.'
            : formatted.message,
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GOP GOP AI server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start GOP GOP AI server:', err);
  process.exit(1);
});
