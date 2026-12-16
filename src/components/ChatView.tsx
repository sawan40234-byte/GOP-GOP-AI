import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import {
  Check,
  Copy,
  ImagePlus,
  Mic,
  MicOff,
  Plus,
  RotateCcw,
  Send,
  Volume2,
  X,
} from 'lucide-react';
import { AI_MODES, type AssistantModeId } from '../utils/aiWorkspace';
import { BrandMark } from './BrandMark';
import { MarkdownRenderer } from './MarkdownRenderer';

export interface UiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode: AssistantModeId;
  imagePreviewUrl?: string;
  attachmentName?: string;
  createdAtMs: number;
}

interface ChatViewProps {
  mode: AssistantModeId;
  onModeChange: (mode: AssistantModeId) => void;
  messages: UiChatMessage[];
  streamingText: string;
  isGenerating: boolean;
  error: string | null;
  onSendMessage: (payload: {
    text: string;
    imageBase64?: string;
    imageMimeType?: string;
    imagePreviewUrl?: string;
    attachmentName?: string;
  }) => Promise<void>;
  onRegenerateLast: () => Promise<void>;
  onNewChat: () => void;
  userPhotoUrl?: string;
  userName?: string;
}

const CHAT_MODE_OPTIONS: AssistantModeId[] = ['chat', 'writing', 'coding', 'study'];

export function ChatView({
  mode,
  onModeChange,
  messages,
  streamingText,
  isGenerating,
  error,
  onSendMessage,
  onRegenerateLast,
  onNewChat,
  userPhotoUrl,
  userName,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [attachedImage, setAttachedImage] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
    name: string;
  } | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  const modeConfig = AI_MODES[mode] || AI_MODES.chat;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingText, isGenerating]);

  async function handleCopyMessage(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // Ignore clipboard rejection
    }
  }

  async function handleSpeakMessage(id: string, text: string) {
    if (speakingId === id && audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      setSpeakingId(null);
      return;
    }
    setSpeakingId(id);
    try {
      const res = await fetch('/api/ai/voice/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.slice(0, 1000), voiceName: 'Kore' }),
      });
      const data = await res.json();
      if (!res.ok || !data.audioDataUrl) {
        throw new Error(data.error || 'Voice playback failed.');
      }
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
      const audio = new Audio(data.audioDataUrl);
      audioPlayerRef.current = audio;
      audio.onended = () => setSpeakingId(null);
      audio.onerror = () => setSpeakingId(null);
      await audio.play();
    } catch {
      setSpeakingId(null);
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setVoiceError('Please upload an image file (PNG, JPEG, or WebP).');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setVoiceError('Image size must be 6 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx >= 0) {
        setAttachedImage({
          base64: dataUrl.slice(commaIdx + 1),
          mimeType: file.type || 'image/png',
          previewUrl: dataUrl,
          name: file.name,
        });
        setVoiceError(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function toggleRecording() {
    setVoiceError(null);
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (evt) => {
        if (evt.data.size > 0) audioChunksRef.current.push(evt.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 100) return;

        setIsTranscribing(true);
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

          const response = await fetch('/api/ai/voice/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: base64, mimeType: blob.type || 'audio/webm' }),
          });
          const data = await response.json();
          if (!response.ok) {
            throw new Error(data.error || 'Could not transcribe audio.');
          }
          if (data.transcript) {
            setInput((prev) => (prev ? `${prev} ${data.transcript}` : data.transcript));
          }
        } catch (err) {
          setVoiceError(err instanceof Error ? err.message : 'Voice transcription failed.');
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setVoiceError('Microphone access was denied or unavailable.');
    }
  }

  async function submitCurrentMessage() {
    const trimmed = input.trim();
    if ((!trimmed && !attachedImage) || isGenerating) return;

    const payload = {
      text: trimmed,
      imageBase64: attachedImage?.base64,
      imageMimeType: attachedImage?.mimeType,
      imagePreviewUrl: attachedImage?.previewUrl,
      attachmentName: attachedImage?.name,
    };

    setInput('');
    setAttachedImage(null);
    await onSendMessage(payload);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitCurrentMessage();
    }
  }

  const lastAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id;

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Mode selector bar */}
      <div className="px-4 sm:px-6 py-3 border-b border-slate-800/80 bg-[#080D1E]/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#070B19] border border-slate-800 overflow-x-auto">
          {CHAT_MODE_OPTIONS.map((mId) => {
            const item = AI_MODES[mId];
            const active = mode === mId;
            return (
              <button
                key={mId}
                type="button"
                onClick={() => onModeChange(mId)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.shortTitle}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onNewChat}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111933] border border-slate-700/70 text-xs font-medium text-slate-200 hover:border-blue-500/50 transition whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New Chat
        </button>
      </div>

      {/* Message stream */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-6">
        {messages.length === 0 && !isGenerating ? (
          <div className="max-w-2xl mx-auto py-10 text-center space-y-6">
            <BrandMark variant="icon" size="xl" className="mx-auto" />
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-bold text-white tracking-tight">
                {modeConfig.title}
              </h2>
              <p className="text-sm text-slate-400 max-w-lg mx-auto leading-relaxed">
                {modeConfig.description}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2.5 text-left max-w-xl mx-auto">
              {modeConfig.starterPrompts.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => setInput(starter)}
                  className="p-3.5 rounded-xl bg-[#0D152B] border border-slate-800 hover:border-blue-500/45 text-sm text-slate-200 hover:text-white transition text-left cursor-pointer"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-6">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <article
                  key={msg.id}
                  className={`flex items-start gap-3.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && <BrandMark variant="icon" size="md" className="mt-0.5" />}

                  <div
                    className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-3.5 ${
                      isUser
                        ? 'bg-gradient-to-br from-blue-600/90 to-violet-600/90 text-white'
                        : 'bg-[#0D152B] border border-slate-800/90 text-slate-100'
                    }`}
                  >
                    {msg.imagePreviewUrl && (
                      <div className="mb-2.5 rounded-xl overflow-hidden border border-white/15 max-w-xs">
                        <img
                          src={msg.imagePreviewUrl}
                          alt={msg.attachmentName || 'Uploaded image'}
                          referrerPolicy="no-referrer"
                          className="w-full h-auto max-h-60 object-cover"
                        />
                      </div>
                    )}
                    {!msg.imagePreviewUrl && msg.attachmentName && (
                      <p className="text-xs text-blue-200/80 mb-1.5 font-mono">
                        Attached image: {msg.attachmentName}
                      </p>
                    )}

                    {isUser ? (
                      <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                    ) : (
                      <MarkdownRenderer content={msg.content} />
                    )}

                    {!isUser && (
                      <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg.id, msg.content)}
                          aria-label="Copy response"
                          className="inline-flex items-center gap-1.5 hover:text-white transition cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSpeakMessage(msg.id, msg.content)}
                          aria-label="Listen to response"
                          className="inline-flex items-center gap-1.5 hover:text-white transition cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{speakingId === msg.id ? 'Stop Audio' : 'Listen'}</span>
                        </button>

                        {msg.id === lastAssistantId && !isGenerating && (
                          <button
                            type="button"
                            onClick={onRegenerateLast}
                            aria-label="Regenerate response"
                            className="inline-flex items-center gap-1.5 hover:text-white transition cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Regenerate</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {isUser && (
                    <div className="w-9 h-9 rounded-xl overflow-hidden bg-[#16203D] border border-slate-700 shrink-0 flex items-center justify-center text-xs font-bold text-white mt-0.5">
                      {userPhotoUrl ? (
                        <img
                          src={userPhotoUrl}
                          alt={userName || 'User avatar'}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{(userName || 'U').charAt(0).toUpperCase()}</span>
                      )}
                    </div>
                  )}
                </article>
              );
            })}

            {isGenerating && (
              <div className="flex items-start gap-3.5 justify-start">
                <BrandMark variant="icon" size="md" className="mt-0.5" />
                <div className="max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-3.5 bg-[#0D152B] border border-slate-800/90 text-slate-100">
                  {streamingText ? (
                    <MarkdownRenderer content={streamingText} />
                  ) : (
                    <div className="flex items-center gap-1.5 py-1.5" aria-label="GOP GOP AI is typing">
                      <span className="w-2 h-2 rounded-full bg-blue-400 typing-dot" />
                      <span className="w-2 h-2 rounded-full bg-indigo-400 typing-dot" />
                      <span className="w-2 h-2 rounded-full bg-purple-400 typing-dot" />
                    </div>
                  )}
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Composer area */}
      <div className="px-4 sm:px-6 pb-5 pt-3 border-t border-slate-800/80 bg-[#080D1E]/95">
        <div className="max-w-3xl mx-auto space-y-2.5">
          {(error || voiceError) && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-xs text-rose-200"
            >
              {error || voiceError}
            </div>
          )}

          {attachedImage && (
            <div className="inline-flex items-center gap-3 p-2 rounded-xl bg-[#0D152B] border border-slate-700/80">
              <img
                src={attachedImage.previewUrl}
                alt={attachedImage.name}
                className="w-12 h-12 rounded-lg object-cover"
              />
              <div className="text-xs">
                <p className="text-slate-200 font-medium truncate max-w-[180px]">
                  {attachedImage.name}
                </p>
                <p className="text-slate-400">Image ready for analysis</p>
              </div>
              <button
                type="button"
                onClick={() => setAttachedImage(null)}
                aria-label="Remove attached image"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="rounded-2xl bg-[#0D152B] border border-slate-700/80 focus-within:border-blue-500/70 transition p-2.5 flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
              aria-label="Upload image file"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isGenerating}
              aria-label="Upload image"
              title="Upload image"
              className="p-2.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition shrink-0 cursor-pointer"
            >
              <ImagePlus className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={toggleRecording}
              disabled={isGenerating || isTranscribing}
              aria-label={isRecording ? 'Stop voice input' : 'Start voice input'}
              title={isRecording ? 'Stop recording' : 'Voice input'}
              className={`p-2.5 rounded-xl transition shrink-0 cursor-pointer ${
                isRecording
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              {isRecording ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              placeholder={
                isTranscribing
                  ? 'Transcribing voice...'
                  : isRecording
                    ? 'Listening... tap mic to stop'
                    : modeConfig.placeholder
              }
              aria-label="Message GOP GOP AI"
              className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 resize-none py-2.5 px-1.5 focus:outline-none max-h-40"
            />

            <button
              type="button"
              onClick={submitCurrentMessage}
              disabled={isGenerating || (!input.trim() && !attachedImage)}
              aria-label="Send message"
              className="inline-flex items-center justify-center p-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white hover:brightness-110 transition disabled:opacity-45 shrink-0 cursor-pointer"
            >
              <Send className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
