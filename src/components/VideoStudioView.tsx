import { useState } from 'react';
import { Clapperboard, Download, Film, Sparkles } from 'lucide-react';

interface StoryboardScene {
  timecode: string;
  camera: string;
  visualAction: string;
  narrationOrSfx: string;
}

interface StoryboardResult {
  title: string;
  logline: string;
  audioDirection: string;
  scenes: StoryboardScene[];
}

interface VideoStudioViewProps {
  onSaveCreation?: (title: string, prompt: string, outputSummary: string) => Promise<void>;
}

export function VideoStudioView({ onSaveCreation }: VideoStudioViewProps) {
  const [prompt, setPrompt] = useState('');
  const [duration, setDuration] = useState('5s');
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [visualStyle, setVisualStyle] = useState('Cinematic');
  const [storyboard, setStoryboard] = useState<StoryboardResult | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [loadingVideo, setLoadingVideo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerateStoryboard() {
    if (!prompt.trim()) {
      setError('Describe the video scene you want to direct.');
      return;
    }
    setError(null);
    setLoadingBoard(true);
    try {
      const res = await fetch('/api/ai/video/storyboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          duration,
          aspectRatio,
          visualStyle,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate storyboard.');
      setStoryboard(data);
      if (onSaveCreation) {
        void onSaveCreation(
          data.title || 'AI Video Storyboard',
          prompt.trim(),
          `${data.logline || ''}\n${(data.scenes || []).map((s: StoryboardScene) => `${s.timecode}: ${s.visualAction}`).join('\n')}`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Storyboard generation failed.');
    } finally {
      setLoadingBoard(false);
    }
  }

  async function handleRenderVideo() {
    if (!prompt.trim()) {
      setError('Describe the video scene you want to render.');
      return;
    }
    setError(null);
    setLoadingVideo(true);
    try {
      const res = await fetch('/api/ai/video/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          duration,
          aspectRatio,
          visualStyle,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Video rendering failed.');
      setVideoUrl(data.videoUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Video rendering failed.');
    } finally {
      setLoadingVideo(false);
    }
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header>
          <h1 className="font-display text-2xl font-bold text-white tracking-tight">
            AI Video Generation
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Direct shot-by-shot AI video storyboards and render video clips.
          </p>
        </header>

        <section className="rounded-2xl bg-[#0B1226] border border-slate-800 p-5 space-y-4">
          <div>
            <label htmlFor="video-prompt" className="block text-xs font-medium text-slate-300 mb-1.5">
              Video Scene Prompt
            </label>
            <textarea
              id="video-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g., A futuristic silver explorer rover gliding smoothly over glowing blue sand dunes under a starlit sky..."
              className="w-full px-4 py-3 rounded-xl bg-[#070B19] border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="video-style" className="block text-xs font-medium text-slate-300 mb-1.5">
                Style
              </label>
              <select
                id="video-style"
                value={visualStyle}
                onChange={(e) => setVisualStyle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B19] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                {['Cinematic', '3D Product Reveal', 'Anime & Stylized', 'Documentary'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-300 mb-1.5">Duration</span>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#070B19] border border-slate-800">
                {['5s', '8s', '10s'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDuration(d)}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer tabular-nums ${
                      duration === d
                        ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-300 mb-1.5">Aspect Ratio</span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#070B19] border border-slate-800">
                {['16:9', '9:16'].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAspectRatio(r)}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer tabular-nums ${
                      aspectRatio === r
                        ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 leading-relaxed">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleGenerateStoryboard}
              disabled={loadingBoard || loadingVideo}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold hover:brightness-110 transition disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <Clapperboard className="w-4 h-4" />
              <span>{loadingBoard ? 'Directing Storyboard...' : 'Direct AI Storyboard'}</span>
            </button>

            <button
              type="button"
              onClick={handleRenderVideo}
              disabled={loadingBoard || loadingVideo}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#111933] border border-slate-700 text-slate-200 text-xs font-semibold hover:border-blue-500/50 transition disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-violet-400" />
              <span>{loadingVideo ? 'Rendering Video...' : 'Render MP4 Video'}</span>
            </button>
          </div>
        </section>

        {videoUrl && (
          <section className="rounded-2xl bg-[#0B1226] border border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Film className="w-5 h-5 text-blue-400" />
                Rendered Video Clip
              </h2>
              <a
                href={videoUrl}
                download="gop-gop-ai-video.mp4"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#070B19] border border-slate-700 text-xs font-medium text-slate-200 hover:border-blue-500/50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download MP4</span>
              </a>
            </div>
            <video src={videoUrl} controls className="w-full max-h-[460px] rounded-xl bg-black" />
          </section>
        )}

        {storyboard && (
          <section className="rounded-2xl bg-[#0B1226] border border-slate-800 p-6 space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-white">{storyboard.title}</h2>
              <p className="text-sm text-slate-300 mt-1">{storyboard.logline}</p>
              {storyboard.audioDirection && (
                <p className="text-xs text-blue-300 mt-2">
                  Sound Design: {storyboard.audioDirection}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(storyboard.scenes || []).map((scene, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-[#070B19] border border-slate-800 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-blue-400 tabular-nums">{scene.timecode}</span>
                    <span className="text-slate-400">{scene.camera}</span>
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed">{scene.visualAction}</p>
                  {scene.narrationOrSfx && (
                    <p className="text-xs text-slate-400 pt-1 border-t border-slate-800/80">
                      Audio: {scene.narrationOrSfx}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
