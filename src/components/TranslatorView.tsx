import { useRef, useState } from 'react';
import { ArrowLeftRight, Check, Copy, Languages, Volume2 } from 'lucide-react';
import { TRANSLATION_LANGUAGES } from '../utils/aiWorkspace';

interface TranslationResult {
  detectedLanguage: string;
  translatedText: string;
  pronunciationOrNotes: string;
  keyPhrases: Array<{ original: string; translated: string }>;
}

interface TranslatorViewProps {
  defaultTargetLanguage?: string;
  onSaveCreation?: (title: string, prompt: string, outputSummary: string) => Promise<void>;
}

export function TranslatorView({ defaultTargetLanguage = 'Spanish', onSaveCreation }: TranslatorViewProps) {
  const [sourceLang, setSourceLang] = useState('Auto-detect');
  const [targetLang, setTargetLang] = useState(defaultTargetLanguage);
  const [tone, setTone] = useState('Natural');
  const [sourceText, setSourceText] = useState('');
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  function handleSwapLanguages() {
    if (sourceLang === 'Auto-detect') return;
    const prevSource = sourceLang;
    setSourceLang(targetLang);
    setTargetLang(prevSource);
    if (result?.translatedText) {
      setSourceText(result.translatedText);
      setResult(null);
    }
  }

  async function handleTranslate() {
    const clean = sourceText.trim();
    if (!clean) {
      setError('Enter text to translate.');
      return;
    }
    setError(null);
    setSavedNotice(false);
    setLoading(true);
    try {
      const res = await fetch('/api/ai/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          sourceLang,
          targetLang,
          tone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Translation failed.');
      }
      setResult(data);
      if (onSaveCreation && data.translatedText) {
        void onSaveCreation(
          `Translate to ${targetLang}`,
          clean.slice(0, 400),
          `${data.translatedText}\n\n${data.pronunciationOrNotes || ''}`
        );
        setSavedNotice(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!result?.translatedText) return;
    try {
      await navigator.clipboard.writeText(result.translatedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard rejection
    }
  }

  async function handleSpeak() {
    if (!result?.translatedText) return;
    if (speaking && audioRef.current) {
      audioRef.current.pause();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    try {
      const res = await fetch('/api/ai/voice/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: result.translatedText,
          voiceName: 'Kore',
          style: `Speak clearly in ${targetLang}`,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.audioDataUrl) {
        throw new Error(data.error || 'Could not generate audio.');
      }
      const audio = new Audio(data.audioDataUrl);
      audioRef.current = audio;
      audio.onended = () => setSpeaking(false);
      audio.onerror = () => setSpeaking(false);
      await audio.play();
    } catch {
      setSpeaking(false);
    }
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-white tracking-tight">
              AI Translator
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Natural translations with tone control, pronunciation notes, and spoken audio.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0B1226] border border-slate-800">
            {['Natural', 'Formal', 'Casual', 'Technical'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTone(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  tone === t
                    ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </header>

        {/* Language bar */}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-3 p-3 rounded-2xl bg-[#0B1226] border border-slate-800">
          <div>
            <label htmlFor="source-lang" className="sr-only">
              Source language
            </label>
            <select
              id="source-lang"
              value={sourceLang}
              onChange={(e) => setSourceLang(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B19] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              <option value="Auto-detect">Auto-detect</option>
              {TRANSLATION_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSwapLanguages}
            disabled={sourceLang === 'Auto-detect'}
            aria-label="Swap languages"
            className="mx-auto p-2.5 rounded-xl bg-[#070B19] border border-slate-800 text-slate-300 hover:text-white hover:border-blue-500/50 disabled:opacity-40 transition cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <div>
            <label htmlFor="target-lang" className="sr-only">
              Target language
            </label>
            <select
              id="target-lang"
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B19] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              {TRANSLATION_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Dual Pane */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          <div className="rounded-2xl bg-[#0B1226] border border-slate-800 p-4 flex flex-col justify-between gap-4">
            <textarea
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              rows={7}
              placeholder="Enter or paste text to translate..."
              aria-label="Source text to translate"
              className="w-full bg-transparent text-sm sm:text-base text-white placeholder:text-slate-500 resize-none focus:outline-none"
            />
            <div className="flex items-center justify-between pt-3 border-t border-slate-800/80">
              <span className="text-xs text-slate-500 tabular-nums">
                {sourceText.length} / 6000 chars
              </span>
              <button
                type="button"
                onClick={handleTranslate}
                disabled={loading}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold hover:brightness-110 transition disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <Languages className="w-4 h-4" />
                <span>{loading ? 'Translating...' : 'Translate'}</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-[#0B1226] border border-slate-800 p-4 flex flex-col justify-between gap-4">
            <div className="min-h-[172px]">
              {result ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-400">
                    Detected: {result.detectedLanguage || sourceLang} · Target: {targetLang}
                    {savedNotice ? ' · Saved' : ''}
                  </p>
                  <p className="text-base sm:text-lg text-white leading-relaxed whitespace-pre-wrap">
                    {result.translatedText}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  Translation output will appear here.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800/80">
              <button
                type="button"
                onClick={handleSpeak}
                disabled={!result?.translatedText}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#070B19] border border-slate-800 text-xs text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{speaking ? 'Stop' : 'Listen'}</span>
              </button>
              <button
                type="button"
                onClick={handleCopy}
                disabled={!result?.translatedText}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#070B19] border border-slate-800 text-xs text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </div>

        {result && (result.pronunciationOrNotes || result.keyPhrases?.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {result.pronunciationOrNotes && (
              <div className="rounded-2xl bg-[#0B1226] border border-slate-800 p-5 space-y-2">
                <h2 className="font-display text-sm font-semibold text-white">
                  Pronunciation & Context Notes
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {result.pronunciationOrNotes}
                </p>
              </div>
            )}
            {result.keyPhrases && result.keyPhrases.length > 0 && (
              <div className="rounded-2xl bg-[#0B1226] border border-slate-800 p-5 space-y-3">
                <h2 className="font-display text-sm font-semibold text-white">
                  Key Phrases
                </h2>
                <div className="divide-y divide-slate-800/80">
                  {result.keyPhrases.map((pair, idx) => (
                    <div key={idx} className="py-2 flex items-center justify-between gap-4 text-xs">
                      <span className="text-slate-400">{pair.original}</span>
                      <span className="text-blue-300 font-medium text-right">{pair.translated}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
