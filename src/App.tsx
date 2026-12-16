import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, updateProfile, type User } from 'firebase/auth';
import {
  Film,
  Home,
  Image as ImageIcon,
  Languages,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { auth } from './lib/firebase';
import {
  appendChatTurnToFirestore,
  deleteConversationWithMessages,
  deleteToolCreation,
  ensureUserProfile,
  generateSafeDocId,
  listUserCreations,
  loadConversationMessages,
  saveToolCreation,
  subscribeUserConversations,
  updateUserProfilePreferences,
  type StoredToolCreation,
  type UserProfileData,
} from './lib/firestoreService';
import {
  AI_MODES,
  buildConversationTitle,
  buildMessagePreview,
  filterConversations,
  type AssistantModeId,
  type ConversationSummary,
  type WorkspaceView,
} from './utils/aiWorkspace';
import { AuthScreen } from './components/AuthScreen';
import { BrandMark } from './components/BrandMark';
import { ChatView, type UiChatMessage } from './components/ChatView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { ImageStudioView } from './components/ImageStudioView';
import { SettingsView } from './components/SettingsView';
import { SplashScreen } from './components/SplashScreen';
import { TranslatorView } from './components/TranslatorView';
import { VideoStudioView } from './components/VideoStudioView';
import { VoiceAssistantView } from './components/VoiceAssistantView';

function hasAutostartFlag(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

const NAV_ITEMS: Array<{
  view: WorkspaceView;
  label: string;
  mode?: AssistantModeId;
  icon: typeof Home;
}> = [
  { view: 'home', label: 'Home', icon: Home },
  { view: 'chat', label: 'AI Chat', mode: 'chat', icon: MessageSquare },
  { view: 'image', label: 'Image Studio', mode: 'image', icon: ImageIcon },
  { view: 'video', label: 'Video Studio', mode: 'video', icon: Film },
  { view: 'translator', label: 'Translator', mode: 'translator', icon: Languages },
  { view: 'voice', label: 'Voice Assistant', mode: 'voice', icon: Mic },
];

function GopGopWorkspace() {
  const autostart = hasAutostartFlag();

  const [splashDone, setSplashDone] = useState(autostart);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [isGuestPreview, setIsGuestPreview] = useState(autostart);

  const [activeView, setActiveView] = useState<WorkspaceView>('home');
  const [chatMode, setChatMode] = useState<AssistantModeId>('chat');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messagesByConv, setMessagesByConv] = useState<Record<string, UiChatMessage[]>>({});
  const [historySearch, setHistorySearch] = useState('');

  const [creations, setCreations] = useState<StoredToolCreation[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  // Brief branded splash screen on normal startup
  useEffect(() => {
    if (splashDone) return;
    const timer = setTimeout(() => setSplashDone(true), 700);
    return () => clearTimeout(timer);
  }, [splashDone]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        setIsGuestPreview(false);
        try {
          const loadedProfile = await ensureUserProfile(firebaseUser);
          setProfile(loadedProfile);
          if (loadedProfile.preferredMode && AI_MODES[loadedProfile.preferredMode]) {
            setChatMode(loadedProfile.preferredMode);
          }
          const userCreations = await listUserCreations(firebaseUser.uid);
          setCreations(userCreations);
        } catch (err) {
          console.error('Failed to initialize user profile:', err);
        }
      } else {
        setProfile(null);
        setConversations([]);
        setCreations([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Firestore real-time conversations subscription (strictly gated on authReady & user)
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribeUserConversations(
      user.uid,
      (items) => {
        setConversations(items);
      },
      (err) => {
        setChatError(err.message);
      }
    );
    return () => unsub();
  }, [authReady, user]);

  const filteredConversations = useMemo(
    () => filterConversations(conversations, historySearch, 'all'),
    [conversations, historySearch]
  );

  const activeMessages = activeConvId ? messagesByConv[activeConvId] || [] : [];

  async function selectConversation(conversationId: string) {
    setActiveConvId(conversationId);
    setActiveView('chat');
    setMobileMenuOpen(false);
    setChatError(null);

    const found = conversations.find((c) => c.id === conversationId);
    if (found) {
      setChatMode(found.mode);
    }

    if (user && !messagesByConv[conversationId]) {
      try {
        const stored = await loadConversationMessages(user.uid, conversationId);
        const mapped: UiChatMessage[] = stored.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          mode: m.mode,
          attachmentName: m.attachmentName || undefined,
          createdAtMs: m.createdAtMs,
        }));
        setMessagesByConv((prev) => ({ ...prev, [conversationId]: mapped }));
      } catch (err) {
        setChatError(err instanceof Error ? err.message : 'Failed to load chat history.');
      }
    }
  }

  function startNewChat(initialPrompt?: string, mode: AssistantModeId = 'chat') {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setActiveConvId(null);
    setChatMode(mode);
    setActiveView('chat');
    setMobileMenuOpen(false);
    setChatError(null);
    setStreamingText('');
    setIsGenerating(false);

    if (initialPrompt && initialPrompt.trim()) {
      void sendChatMessage({ text: initialPrompt.trim() }, mode, null);
    }
  }

  function handleSelectFeature(mode: AssistantModeId, view: WorkspaceView) {
    setMobileMenuOpen(false);
    if (view === 'chat') {
      startNewChat(undefined, mode);
    } else {
      setChatMode(mode);
      setActiveView(view);
    }
  }

  async function sendChatMessage(
    payload: {
      text: string;
      imageBase64?: string;
      imageMimeType?: string;
      imagePreviewUrl?: string;
      attachmentName?: string;
    },
    overrideMode?: AssistantModeId,
    overrideConvId?: string | null
  ) {
    const effectiveMode = overrideMode || chatMode;
    const convId =
      overrideConvId === null
        ? generateSafeDocId('conv')
        : activeConvId || generateSafeDocId('conv');

    const existingMsgs = overrideConvId === null ? [] : messagesByConv[convId] || [];
    const isFirstTurn = existingMsgs.length === 0;
    const userMsgId = generateSafeDocId('msg');
    const assistantMsgId = generateSafeDocId('msg');

    const userMessage: UiChatMessage = {
      id: userMsgId,
      role: 'user',
      content: payload.text || 'Analyze this attached image.',
      mode: effectiveMode,
      imagePreviewUrl: payload.imagePreviewUrl,
      attachmentName: payload.attachmentName,
      createdAtMs: Date.now(),
    };

    const nextMessages = [...existingMsgs, userMessage];
    setActiveConvId(convId);
    setMessagesByConv((prev) => ({ ...prev, [convId]: nextMessages }));
    setChatError(null);
    setIsGenerating(true);
    setStreamingText('');

    const title = isFirstTurn
      ? buildConversationTitle(userMessage.content)
      : conversations.find((c) => c.id === convId)?.title || 'Conversation';

    // Optimistic local conversation list update (also supports guest preview)
    if (!user) {
      setConversations((prev) => {
        const preview = buildMessagePreview(userMessage.content);
        const others = prev.filter((c) => c.id !== convId);
        return [
          {
            id: convId,
            userId: 'guest',
            title,
            mode: effectiveMode,
            lastMessagePreview: preview,
            messageCount: nextMessages.length,
            updatedAtMs: Date.now(),
          },
          ...others,
        ];
      });
    }

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: userMessage.content,
          history: existingMsgs.map((m) => ({ role: m.role, content: m.content })),
          mode: effectiveMode,
          imageBase64: payload.imageBase64,
          imageMimeType: payload.imageMimeType,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `Request failed (${response.status})`);
      }

      if (!response.body) {
        throw new Error('No response stream received.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';
        for (const evt of events) {
          if (!evt.startsWith('data: ')) continue;
          const chunkObj = JSON.parse(evt.slice(6));
          if (chunkObj.error) {
            throw new Error(chunkObj.error);
          }
          if (chunkObj.text) {
            accumulated += chunkObj.text;
            setStreamingText(accumulated);
          }
        }
      }

      const finalAssistantText = accumulated.trim() || 'I could not generate a response.';
      const assistantMessage: UiChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: finalAssistantText,
        mode: effectiveMode,
        createdAtMs: Date.now(),
      };

      const completedThread = [...nextMessages, assistantMessage];
      setMessagesByConv((prev) => ({ ...prev, [convId]: completedThread }));
      setStreamingText('');

      if (!user) {
        setConversations((prev) => {
          const others = prev.filter((c) => c.id !== convId);
          return [
            {
              id: convId,
              userId: 'guest',
              title,
              mode: effectiveMode,
              lastMessagePreview: buildMessagePreview(finalAssistantText),
              messageCount: completedThread.length,
              updatedAtMs: Date.now(),
            },
            ...others,
          ];
        });
      } else {
        await appendChatTurnToFirestore({
          uid: user.uid,
          conversationId: convId,
          titleIfNew: title,
          mode: effectiveMode,
          userMessageId: userMsgId,
          userContent: userMessage.content,
          attachmentName: payload.attachmentName,
          assistantMessageId: assistantMsgId,
          assistantContent: finalAssistantText,
          preview: buildMessagePreview(finalAssistantText),
          isFirstTurn,
        });
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setChatError(err instanceof Error ? err.message : 'Failed to generate AI response.');
      }
    } finally {
      setIsGenerating(false);
      abortRef.current = null;
    }
  }

  async function handleRegenerateLast() {
    if (!activeConvId || isGenerating) return;
    const current = messagesByConv[activeConvId] || [];
    const lastUserIdx = [...current].reverse().findIndex((m) => m.role === 'user');
    if (lastUserIdx === -1) return;

    const actualIdx = current.length - 1 - lastUserIdx;
    const targetUserMsg = current[actualIdx];
    const truncated = current.slice(0, actualIdx);

    setMessagesByConv((prev) => ({ ...prev, [activeConvId]: truncated }));
    await sendChatMessage({ text: targetUserMsg.content }, chatMode, activeConvId);
  }

  async function handleDeleteConversation(convId: string) {
    setConversations((prev) => prev.filter((c) => c.id !== convId));
    setMessagesByConv((prev) => {
      const next = { ...prev };
      delete next[convId];
      return next;
    });
    if (activeConvId === convId) {
      setActiveConvId(null);
      setActiveView('home');
    }
    if (user) {
      await deleteConversationWithMessages(user.uid, convId);
    }
  }

  async function handleSaveCreation(
    toolType: StoredToolCreation['toolType'],
    title: string,
    prompt: string,
    outputSummary: string
  ) {
    if (!user) {
      setCreations((prev) => [
        {
          id: `guest_${Date.now()}`,
          userId: 'guest',
          toolType,
          title,
          prompt,
          outputSummary,
          createdAtMs: Date.now(),
        },
        ...prev,
      ]);
      return;
    }
    const id = await saveToolCreation({
      uid: user.uid,
      toolType,
      title,
      prompt,
      outputSummary,
    });
    setCreations((prev) => [
      {
        id,
        userId: user.uid,
        toolType,
        title,
        prompt,
        outputSummary,
        createdAtMs: Date.now(),
      },
      ...prev,
    ]);
  }

  async function handleDeleteCreation(id: string) {
    setCreations((prev) => prev.filter((c) => c.id !== id));
    if (user) {
      await deleteToolCreation(id);
    }
  }

  async function handleSaveProfile(updates: {
    displayName: string;
    preferredMode: AssistantModeId;
    preferredLanguage: string;
  }) {
    if (user) {
      await updateProfile(user, { displayName: updates.displayName });
      await updateUserProfilePreferences(user.uid, updates);
      setProfile((prev) =>
        prev
          ? { ...prev, ...updates }
          : {
              uid: user.uid,
              displayName: updates.displayName,
              email: user.email || '',
              photoURL: user.photoURL || '',
              preferredMode: updates.preferredMode,
              preferredLanguage: updates.preferredLanguage,
            }
      );
    } else {
      setProfile({
        uid: 'guest',
        displayName: updates.displayName,
        email: 'Guest Session',
        photoURL: '',
        preferredMode: updates.preferredMode,
        preferredLanguage: updates.preferredLanguage,
      });
    }
    setChatMode(updates.preferredMode);
  }

  async function handleLogout() {
    await signOut(auth);
    setIsGuestPreview(false);
    setActiveConvId(null);
    setMessagesByConv({});
    setActiveView('home');
  }

  if (!splashDone || !authReady) {
    return <SplashScreen statusText="Starting GOP GOP AI..." />;
  }

  if (!user && !isGuestPreview) {
    return <AuthScreen onPreviewWorkspace={() => setIsGuestPreview(true)} />;
  }

  const displayName =
    profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Explorer';
  const userEmail = profile?.email || user?.email || 'Guest Preview';
  const userPhoto = profile?.photoURL || user?.photoURL || '';

  const currentHeaderTitle =
    activeView === 'home'
      ? 'Home'
      : activeView === 'chat'
        ? AI_MODES[chatMode]?.title || 'AI Chat Assistant'
        : activeView === 'image'
          ? 'AI Image Generator'
          : activeView === 'video'
            ? 'AI Video Generation'
            : activeView === 'translator'
              ? 'AI Translator'
              : activeView === 'voice'
                ? 'AI Voice Assistant'
                : 'Profile & Settings';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#090F22] border-r border-slate-800/80">
      <div className="p-4 flex items-center justify-between gap-2 border-b border-slate-800/80">
        <button
          type="button"
          onClick={() => {
            setActiveView('home');
            setMobileMenuOpen(false);
          }}
          className="text-left cursor-pointer"
          aria-label="Go to GOP GOP AI Home"
        >
          <BrandMark variant="horizontal" size="sm" />
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation drawer"
          className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-3.5 space-y-3">
        <button
          type="button"
          onClick={() => startNewChat(undefined, 'chat')}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold hover:brightness-110 transition whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Chat</span>
        </button>

        <nav className="space-y-1" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.view;
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => {
                  if (item.mode) setChatMode(item.mode);
                  setActiveView(item.view);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#141F3D] text-white border border-blue-500/30'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Chat History Search & List */}
      <div className="px-3.5 pt-2 pb-2 border-t border-slate-800/80 flex-1 min-h-0 flex flex-col">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-400">Recent Chats</span>
          <span className="text-[11px] text-slate-500 tabular-nums">
            {filteredConversations.length}
          </span>
        </div>

        <div className="relative mb-2.5">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            placeholder="Search chats..."
            aria-label="Search recent chats"
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#070B19] border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex-1 overflow-y-auto space-y-1 pr-0.5">
          {filteredConversations.length === 0 ? (
            <p className="text-xs text-slate-500 px-2 py-3">
              {historySearch ? 'No matching chats.' : 'No saved chats yet.'}
            </p>
          ) : (
            filteredConversations.map((conv) => {
              const selected = activeView === 'chat' && activeConvId === conv.id;
              return (
                <div
                  key={conv.id}
                  className={`group flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 transition ${
                    selected
                      ? 'bg-[#141F3D] text-white'
                      : 'text-slate-300 hover:bg-slate-800/40'
                  }`}
                >
                  <button
                    type="button"
                    aria-label={`Open chat: ${conv.title}`}
                    onClick={() => void selectConversation(conv.id)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <p className="text-xs font-medium truncate">{conv.title}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {AI_MODES[conv.mode]?.shortTitle || 'Chat'}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteConversation(conv.id)}
                    aria-label={`Delete '${conv.title}'`}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-rose-500/10 opacity-70 group-hover:opacity-100 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* User profile footer */}
      <div className="p-3 border-t border-slate-800/80 space-y-2">
        <div className="flex items-center gap-2.5 p-2 rounded-xl bg-[#070B19] border border-slate-800/90">
          <div className="w-9 h-9 rounded-lg overflow-hidden bg-gradient-to-br from-blue-600 to-violet-600 flex items-center justify-center text-xs font-bold text-white shrink-0">
            {userPhoto ? (
              <img
                src={userPhoto}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span>{displayName.charAt(0).toUpperCase()}</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">{displayName}</p>
            <p className="text-[11px] text-slate-400 truncate">{userEmail}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveView('settings');
              setMobileMenuOpen(false);
            }}
            aria-label="Open profile and settings"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
          {user && (
            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Log out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="h-screen bg-[#070B19] text-slate-100 flex overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-72 shrink-0 h-full">{sidebarContent}</aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Workspace Viewport */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Top Header */}
        <header className="h-14 px-4 sm:px-6 border-b border-slate-800/80 bg-[#080D1E]/90 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/60 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-sm font-semibold text-white truncate">
              {currentHeaderTitle}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {!user && (
              <button
                type="button"
                onClick={() => setIsGuestPreview(false)}
                className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold hover:brightness-110 transition whitespace-nowrap cursor-pointer"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveView('settings')}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0E162E] border border-slate-800 text-xs font-medium text-slate-200 hover:border-blue-500/45 transition whitespace-nowrap cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 flex flex-col min-h-0">
          {activeView === 'home' && (
            <HomeView
              userName={displayName}
              conversations={conversations}
              onStartNewChat={startNewChat}
              onSelectConversation={(id) => void selectConversation(id)}
              onSelectFeature={handleSelectFeature}
              onOpenSettings={() => setActiveView('settings')}
            />
          )}

          {activeView === 'chat' && (
            <ChatView
              mode={chatMode}
              onModeChange={setChatMode}
              messages={activeMessages}
              streamingText={streamingText}
              isGenerating={isGenerating}
              error={chatError}
              onSendMessage={(payload) => sendChatMessage(payload)}
              onRegenerateLast={handleRegenerateLast}
              onNewChat={() => startNewChat(undefined, chatMode)}
              userPhotoUrl={userPhoto}
              userName={displayName}
            />
          )}

          {activeView === 'translator' && (
            <TranslatorView
              defaultTargetLanguage={profile?.preferredLanguage || 'Spanish'}
              onSaveCreation={(title, prompt, summary) =>
                handleSaveCreation('translator', title, prompt, summary)
              }
            />
          )}

          {activeView === 'voice' && <VoiceAssistantView />}

          {activeView === 'image' && (
            <ImageStudioView
              onSaveCreation={(title, prompt, summary) =>
                handleSaveCreation('image', title, prompt, summary)
              }
            />
          )}

          {activeView === 'video' && (
            <VideoStudioView
              onSaveCreation={(title, prompt, summary) =>
                handleSaveCreation('video', title, prompt, summary)
              }
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              profile={profile}
              isGuestPreview={!user}
              creations={creations}
              onSaveProfile={handleSaveProfile}
              onDeleteCreation={handleDeleteCreation}
              onLogout={handleLogout}
              onGoToSignIn={() => setIsGuestPreview(false)}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GopGopWorkspace />
    </ErrorBoundary>
  );
}
