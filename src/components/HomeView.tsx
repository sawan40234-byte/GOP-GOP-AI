import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Code2,
  Film,
  GraduationCap,
  Image as ImageIcon,
  Languages,
  MessageSquare,
  Mic,
  PenTool,
  Plus,
  Search,
  Settings,
} from 'lucide-react';
import {
  AI_MODE_LIST,
  AI_MODES,
  type AssistantModeId,
  type ConversationSummary,
  type WorkspaceView,
} from '../utils/aiWorkspace';
import { BrandMark } from './BrandMark';

interface HomeViewProps {
  userName: string;
  conversations: ConversationSummary[];
  onStartNewChat: (initialPrompt?: string, mode?: AssistantModeId) => void;
  onSelectConversation: (conversationId: string) => void;
  onSelectFeature: (mode: AssistantModeId, view: WorkspaceView) => void;
  onOpenSettings: () => void;
}

const MODE_ICONS: Record<AssistantModeId, typeof MessageSquare> = {
  chat: MessageSquare,
  image: ImageIcon,
  writing: PenTool,
  coding: Code2,
  study: GraduationCap,
  translator: Languages,
  voice: Mic,
  video: Film,
};

export function HomeView({
  userName,
  conversations,
  onStartNewChat,
  onSelectConversation,
  onSelectFeature,
  onOpenSettings,
}: HomeViewProps) {
  const [quickPrompt, setQuickPrompt] = useState('');

  function handleQuickSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = quickPrompt.trim();
    if (!trimmed) {
      onStartNewChat(undefined, 'chat');
      return;
    }
    onStartNewChat(trimmed, 'chat');
    setQuickPrompt('');
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-8">
      <div className="max-w-5xl mx-auto space-y-10">
        {/* Hero Welcome + Logo */}
        <section className="rounded-3xl bg-[#0B1226] border border-slate-800/90 p-7 sm:p-10 text-center space-y-6">
          <BrandMark variant="full" size="lg" showTagline />

          <div className="space-y-2 max-w-2xl mx-auto">
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight text-balance">
              Welcome back, {userName}
            </h1>
            <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
              Ask a question, write content, debug code, study faster, translate languages, talk by voice, or direct images and video.
            </p>
          </div>

          {/* Search / Quick Chat Input + New Chat */}
          <form onSubmit={handleQuickSubmit} className="max-w-2xl mx-auto space-y-3">
            <div className="flex items-center gap-2 p-2 rounded-2xl bg-[#070B19] border border-slate-700/80 focus-within:border-blue-500 transition">
              <Search className="w-5 h-5 text-slate-500 ml-2.5 shrink-0" aria-hidden="true" />
              <input
                type="text"
                value={quickPrompt}
                onChange={(e) => setQuickPrompt(e.target.value)}
                placeholder="Ask GOP GOP AI anything or search an idea..."
                aria-label="Ask GOP GOP AI anything"
                className="flex-1 bg-transparent text-sm sm:text-base text-white placeholder:text-slate-500 py-2 px-1 focus:outline-none min-w-0"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-semibold hover:brightness-110 transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Ask AI</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onStartNewChat(undefined, 'chat')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#111933] border border-slate-700/70 text-xs font-semibold text-slate-200 hover:border-blue-500/50 transition whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4 text-blue-400" />
                <span>New Chat</span>
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#111933] border border-slate-700/70 text-xs font-semibold text-slate-200 hover:border-violet-500/50 transition whitespace-nowrap cursor-pointer"
              >
                <Settings className="w-4 h-4 text-violet-400" />
                <span>Profile & Settings</span>
              </button>
            </div>
          </form>
        </section>

        {/* AI Feature Cards */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-white tracking-tight">
              AI Capabilities
            </h2>
            <span className="text-xs text-slate-400">8 specialized modes</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {AI_MODE_LIST.map((feature) => {
              const Icon = MODE_ICONS[feature.id] || BookOpen;
              return (
                <button
                  key={feature.id}
                  type="button"
                  aria-label={`${feature.title} — ${feature.shortTitle}`}
                  onClick={() => onSelectFeature(feature.id, feature.targetView)}
                  className="group text-left p-5 rounded-2xl bg-[#0B1226] border border-slate-800/90 hover:border-blue-500/50 hover:bg-[#0E1730] transition flex flex-col justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600/20 to-violet-600/20 border border-blue-500/25 flex items-center justify-center text-blue-400 group-hover:text-white group-hover:from-blue-600 group-hover:to-violet-600 transition">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-semibold text-white">
                        {feature.title}
                      </h3>
                      <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                        {feature.description}
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-400 group-hover:text-blue-300">
                    Open {feature.shortTitle}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Recent Chats */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-white tracking-tight">
              Recent Chats
            </h2>
            <span className="text-xs text-slate-400 tabular-nums">
              {conversations.length} saved
            </span>
          </div>

          {conversations.length === 0 ? (
            <div className="rounded-2xl bg-[#0B1226] border border-slate-800/90 p-7 text-center space-y-3">
              <p className="text-sm text-slate-300 font-medium">
                No conversations yet
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Start a conversation above or choose any AI feature card to begin saving your history.
              </p>
              <button
                type="button"
                onClick={() => onStartNewChat(undefined, 'chat')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold hover:brightness-110 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Start First Chat
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {conversations.slice(0, 6).map((conv) => {
                const modeLabel = AI_MODES[conv.mode]?.shortTitle || 'AI Chat';
                return (
                  <button
                    key={conv.id}
                    type="button"
                    aria-label={`Open chat: ${conv.title}`}
                    onClick={() => onSelectConversation(conv.id)}
                    className="text-left p-4 rounded-2xl bg-[#0B1226] border border-slate-800/90 hover:border-blue-500/45 transition space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-display text-sm font-semibold text-white truncate">
                        {conv.title}
                      </h3>
                      <span className="text-xs text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                        {modeLabel} · {conv.messageCount} msgs
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 line-clamp-1">
                      {conv.lastMessagePreview || 'Open conversation'}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
