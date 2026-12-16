import { useState } from 'react';
import { Check, Copy, Download, Image as ImageIcon, Palette, Sparkles } from 'lucide-react';

interface ImageConceptResult {
  title: string;
  refinedPrompt: string;
  lightingAndCamera: string;
  palette: string[];
  svgDataUrl: string | null;
}

interface ImageStudioViewProps {
  onSaveCreation?: (title: string, prompt: string, outputSummary: string) => Promise<void>;
}

const IMAGE_STYLES = ['3D Metallic Render', 'Editorial Photography', 'Minimalist Vector', 'Cybernetic Studio'];
const ASPECT_RATIOS = ['1:1', '16:9', '4:3', '9:16'];

export function ImageStudioView({ onSaveCreation }: ImageStudioViewProps) {
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState(IMAGE_STYLES[0]);
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [concept, setConcept] = useState<ImageConceptResult | null>(null);
  const [rasterUrl, setRasterUrl] = useState<string | null>(null);
  const [loadingConcept, setLoadingConcept] = useState(false);
  const [loadingRaster, setLoadingRaster] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  async function handleCreateConcept() {
    if (!prompt.trim()) {
      setError('Describe the image you want to create.');
      return;
    }
    setError(null);
    setLoadingConcept(true);
    try {
      const res = await fetch('/api/ai/image/concept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim(), style, aspectRatio }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate image concept.');
      setConcept(data);
      if (onSaveCreation) {
        void onSaveCreation(
          data.title || 'AI Image Concept',
          prompt.trim(),
          data.refinedPrompt || prompt.trim()
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image concept generation failed.');
    } finally {
      setLoadingConcept(false);
    }
  }

  async function handleGenerateRaster() {
    if (!prompt.trim()) {
      setError('Describe the image you want to generate.');
      return;
    }
    setError(null);
    setLoadingRaster(true);
    try {
      const res = await fetch('/api/ai/image/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: concept?.refinedPrompt || prompt.trim(),
          style,
          aspectRatio,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'HD image generation failed.');
      setRasterUrl(data.imageUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'HD image generation failed.');
    } finally {
      setLoadingRaster(false);
    }
  }

  async function handleCopyPrompt() {
    if (!concept?.refinedPrompt) return;
    try {
      await navigator.clipboard.writeText(concept.refinedPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header>
          <h1 className="font-display text-2xl font-bold text-white tracking-tight">
            AI Image Generator
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Generate vector artwork, art direction palettes, and HD AI images.
          </p>
        </header>

        {/* Controls */}
        <section className="rounded-2xl bg-[#0B1226] border border-slate-800 p-5 space-y-4">
          <div>
            <label htmlFor="image-prompt" className="block text-xs font-medium text-slate-300 mb-1.5">
              Image Prompt
            </label>
            <textarea
              id="image-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g., Sleek titanium smartwatch resting on dark volcanic stone with cobalt rim light..."
              className="w-full px-4 py-3 rounded-xl bg-[#070B19] border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="image-style" className="block text-xs font-medium text-slate-300 mb-1.5">
                Visual Style
              </label>
              <select
                id="image-style"
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B19] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                {IMAGE_STYLES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-300 mb-1.5">Aspect Ratio</span>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#070B19] border border-slate-800">
                {ASPECT_RATIOS.map((r) => (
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
              onClick={handleCreateConcept}
              disabled={loadingConcept || loadingRaster}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold hover:brightness-110 transition disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <Palette className="w-4 h-4" />
              <span>{loadingConcept ? 'Designing Artwork...' : 'Create Vector Concept'}</span>
            </button>

            <button
              type="button"
              onClick={handleGenerateRaster}
              disabled={loadingConcept || loadingRaster}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#111933] border border-slate-700 text-slate-200 text-xs font-semibold hover:border-blue-500/50 transition disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-blue-400" />
              <span>{loadingRaster ? 'Rendering HD Image...' : 'Render HD Image'}</span>
            </button>
          </div>
        </section>

        {/* Output Preview */}
        {(concept || rasterUrl) && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-6 rounded-2xl bg-[#0B1226] border border-slate-800 p-4 flex flex-col items-center justify-center min-h-[300px]">
              {rasterUrl ? (
                <img
                  src={rasterUrl}
                  alt={prompt || 'Generated AI image'}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[420px] rounded-xl object-contain"
                />
              ) : concept?.svgDataUrl ? (
                <img
                  src={concept.svgDataUrl}
                  alt={concept.title}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[380px] rounded-xl object-contain bg-[#070B19]"
                />
              ) : (
                <div className="text-center text-slate-500 space-y-2">
                  <ImageIcon className="w-8 h-8 mx-auto" />
                  <p className="text-xs">Visual preview ready</p>
                </div>
              )}

              {(rasterUrl || concept?.svgDataUrl) && (
                <a
                  href={rasterUrl || concept?.svgDataUrl || '#'}
                  download={rasterUrl ? 'gop-gop-ai-image.png' : 'gop-gop-ai-artwork.svg'}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#070B19] border border-slate-700 text-xs font-medium text-slate-200 hover:border-blue-500/50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Artwork</span>
                </a>
              )}
            </div>

            {concept && (
              <div className="lg:col-span-6 rounded-2xl bg-[#0B1226] border border-slate-800 p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">{concept.title}</h2>
                    <p className="text-xs text-slate-400 mt-0.5">{style} · {aspectRatio}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyPrompt}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#070B19] border border-slate-800 text-xs text-slate-300 hover:text-white cursor-pointer"
                  >
                    {copiedPrompt ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedPrompt ? 'Copied' : 'Copy Prompt'}</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-xs font-semibold text-slate-300">Refined Generation Prompt</h3>
                  <p className="text-sm text-slate-200 leading-relaxed bg-[#070B19] border border-slate-800 rounded-xl p-3.5">
                    {concept.refinedPrompt}
                  </p>
                </div>

                {concept.lightingAndCamera && (
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold text-slate-300">Lighting & Composition</h3>
                    <p className="text-xs text-slate-400 leading-relaxed">{concept.lightingAndCamera}</p>
                  </div>
                )}

                {concept.palette && concept.palette.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-300">Color Palette</h3>
                    <div className="flex flex-wrap gap-2">
                      {concept.palette.map((hex, i) => (
                        <div key={i} className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#070B19] border border-slate-800">
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-white/15"
                            style={{ backgroundColor: hex }}
                          />
                          <span className="font-mono text-xs text-slate-300">{hex}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
