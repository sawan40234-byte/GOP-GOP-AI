import { useRef, useState } from 'react';
import { Mic, MicOff, Send, Volume2, VolumeX } from 'lucide-react';
import { TTS_VOICES } from '../utils/aiWorkspace';
import { BrandMark } from './BrandMark';

interface VoiceExchange {
  id: string;
  userText: string;
  aiText: string;
  audioDataUrl?: string;
}

export function VoiceAssistantView() {
  const [selectedVoice, setSelectedVoice] = useState<string>('Kore');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [processingStatus, setProcessingStatus] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');
  const [exchanges, setExchanges] = useState<VoiceExchange[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  function playAudio(id: string, url: string) {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingId(id);
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => setPlayingId(null);
    void audio.play().catch(() => setPlayingId(null));
  }

  async function runVoiceTurn(spokenText: string) {
    const clean = spokenText.trim();
    if (!clean) return;

    setError(null);
    setProcessingStatus('Thinking...');
    try {
      // 1. Get concise spoken-friendly reply via SSE stream
      const history = exchanges.flatMap((ex) => [
        { role: 'user', content: ex.userText },
        { role: 'assistant', content: ex.aiText },
      ]);
      const chatRes = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          history,
          mode: 'voice',
        }),
      });

      if (!chatRes.body) {
        throw new Error('No response stream from server.');
      }

      const reader = chatRes.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let aiText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';
        for (const evt of events) {
          if (!evt.startsWith('data: ')) continue;
          const payload = JSON.parse(evt.slice(6));
          if (payload.error) {
            throw new Error(payload.error);
          }
          if (payload.text) {
            aiText += payload.text;
          }
        }
      }

      // 2. Synthesize realistic voice response via Gemini TTS
      let audioDataUrl: string | undefined;
      if (autoSpeak && aiText.trim()) {
        setProcessingStatus('Generating voice...');
        const ttsRes = await fetch('/api/ai/voice/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: aiText.trim(),
            voiceName: selectedVoice,
          }),
        });
        const ttsData = await ttsRes.json();
        if (ttsRes.ok && ttsData.audioDataUrl) {
          audioDataUrl = ttsData.audioDataUrl;
        }
      }

      const id = `vx_${Date.now()}`;
      setExchanges((prev) => [...prev, { id, userText: clean, aiText: aiText.trim(), audioDataUrl }]);
      if (audioDataUrl) {
        playAudio(id, audioDataUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Voice interaction failed.');
    } finally {
      setProcessingStatus(null);
    }
  }

  async function toggleMic() {
    setError(null);
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone capture is unavailable in this browser. Type your message below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (evt) => {
        if (evt.data.size > 0) chunksRef.current.push(evt.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 100) return;

        setProcessingStatus('Transcribing speech...');
        try {
          const reader = new FileReader();
          const base64 = await new Promise<string>((resolve, reject) => {
            reader.onloadend = () => {
              const res = String(reader.result || '');
              const idx = res.indexOf(',');
              resolve(idx >= 0 ? res.slice(idx + 1) : '');
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          const res = await fetch('/api/ai/voice/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: base64, mimeType: blob.type || 'audio/webm' }),
          });
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Transcription failed.');
          }
          if (data.transcript) {
            await runVoiceTurn(data.transcript);
          } else {
            setProcessingStatus(null);
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not process audio.');
          setProcessingStatus(null);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setError('Microphone permission was denied.');
    }
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-white tracking-tight">
              AI Voice Assistant
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Talk naturally with speech transcription and realistic spoken voice replies.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="voice-persona" className="sr-only">
              Voice Persona
            </label>
            <select
              id="voice-persona"
              value={selectedVoice}
              onChange={(e) => setSelectedVoice(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#0B1226] border border-slate-800 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              {TTS_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setAutoSpeak((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition whitespace-nowrap ${
                autoSpeak
                  ? 'bg-blue-600/20 border-blue-500/40 text-blue-200'
                  : 'bg-[#0B1226] border-slate-800 text-slate-400'
              }`}
            >
              {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{autoSpeak ? 'Voice Reply On' : 'Voice Reply Off'}</span>
            </button>
          </div>
        </header>

        {/* Central Voice Orb Stage */}
        <section className="rounded-3xl bg-[#0B1226] border border-slate-800/90 p-8 flex flex-col items-center text-center space-y-5">
          <div className="relative">
            <div
              className={`w-28 h-28 rounded-full flex items-center justify-center transition ${
                isRecording
                  ? 'bg-gradient-to-tr from-rose-500/25 to-purple-600/25 border-2 border-rose-400/70 scale-105'
                  : processingStatus
                    ? 'bg-gradient-to-tr from-blue-500/25 to-purple-600/25 border-2 border-blue-400/70'
                    : 'bg-[#070B19] border border-slate-700'
              }`}
            >
              <BrandMark variant="icon" size="xl" />
            </div>
          </div>

          <div className="space-y-1">
            <p className="font-display text-lg font-semibold text-white">
              {isRecording
                ? 'Listening to your voice...'
                : processingStatus
                  ? processingStatus
                  : 'Tap the microphone to speak'}
            </p>
            <p className="text-xs text-slate-400">
              Voice persona: {selectedVoice}
            </p>
          </div>

          <button
            type="button"
            onClick={toggleMic}
            disabled={Boolean(processingStatus)}
            className={`inline-flex items-center gap-2.5 px-6 py-3 rounded-2xl text-sm font-semibold transition cursor-pointer whitespace-nowrap ${
              isRecording
                ? 'bg-rose-600 text-white hover:bg-rose-500'
                : 'bg-gradient-to-r from-blue-600 to-violet-600 text-white hover:brightness-110'
            } disabled:opacity-50`}
          >
            {isRecording ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            <span>{isRecording ? 'Stop & Send' : 'Start Speaking'}</span>
          </button>

          {/* Text fallback composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const val = textInput;
              setTextInput('');
              void runVoiceTurn(val);
            }}
            className="w-full max-w-xl flex items-center gap-2 pt-2"
          >
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Or type a message to hear GOP GOP AI reply aloud..."
              aria-label="Type message for voice assistant"
              className="flex-1 px-4 py-2.5 rounded-xl bg-[#070B19] border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              disabled={!textInput.trim() || Boolean(processingStatus)}
              aria-label="Send voice text"
              className="p-2.5 rounded-xl bg-[#16203D] text-white hover:bg-blue-600 transition disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>

        {error && (
          <div role="alert" className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Voice transcript log */}
        {exchanges.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-display text-base font-semibold text-white">
              Voice Conversation
            </h2>
            <div className="space-y-3">
              {exchanges.map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-2xl bg-[#0B1226] border border-slate-800 p-4 space-y-2.5"
                >
                  <p className="text-xs text-slate-400">
                    You: <span className="text-slate-200">{ex.userText}</span>
                  </p>
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm text-white leading-relaxed">{ex.aiText}</p>
                    {ex.audioDataUrl && (
                      <button
                        type="button"
                        onClick={() => playAudio(ex.id, ex.audioDataUrl!)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#070B19] border border-slate-800 text-xs text-blue-300 hover:text-white shrink-0 cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{playingId === ex.id ? 'Playing' : 'Replay'}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
