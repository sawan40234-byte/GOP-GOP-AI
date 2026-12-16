export type AssistantModeId =
  | 'chat'
  | 'writing'
  | 'coding'
  | 'study'
  | 'translator'
  | 'voice'
  | 'image'
  | 'video';

export type WorkspaceView =
  | 'home'
  | 'chat'
  | 'image'
  | 'video'
  | 'translator'
  | 'voice'
  | 'settings';

export interface AssistantModeConfig {
  id: AssistantModeId;
  title: string;
  shortTitle: string;
  description: string;
  targetView: WorkspaceView;
  placeholder: string;
  starterPrompts: string[];
  systemInstruction: string;
}

export const BLUEPRINT_LIMITS = {
  DISPLAY_NAME_MAX: 80,
  EMAIL_MAX: 160,
  PHOTO_URL_MAX: 500,
  LANGUAGE_MAX: 40,
  TITLE_MAX: 120,
  PREVIEW_MAX: 240,
  CONTENT_MAX: 24000,
  ATTACHMENT_NAME_MAX: 120,
  PROMPT_MAX: 2000,
  OUTPUT_SUMMARY_MAX: 8000,
} as const;

export const AI_MODES: Record<AssistantModeId, AssistantModeConfig> = {
  chat: {
    id: 'chat',
    title: 'AI Chat Assistant',
    shortTitle: 'AI Chat',
    description: 'Fast, clear answers for everyday questions, brainstorming, planning, and image analysis.',
    targetView: 'chat',
    placeholder: 'Ask GOP GOP AI anything...',
    starterPrompts: [
      'Plan a 3-day productive deep-work schedule for launching a new product',
      'Compare pros and cons of local-first vs cloud-synced apps',
      'Explain quantum computing to a curious high-school student',
    ],
    systemInstruction:
      'You are GOP GOP AI, a friendly, sharp, and accurate AI assistant. Provide well-structured, concise markdown responses with clear headings or bullet points when helpful.',
  },
  writing: {
    id: 'writing',
    title: 'AI Writing Assistant',
    shortTitle: 'Writing',
    description: 'Draft polished emails, essays, articles, social copy, and rewrite text in any tone.',
    targetView: 'chat',
    placeholder: 'Paste a draft to polish or describe what you want to write...',
    starterPrompts: [
      'Write a crisp product launch announcement email for early adopters',
      'Rewrite this paragraph to sound confident, executive, and concise',
      'Outline a 1,200-word blog post on building calm software tools',
    ],
    systemInstruction:
      'You are GOP GOP AI in Writing Assistant mode. Craft vivid, natural, well-paced prose with strong structure and offer concise tone variations when appropriate.',
  },
  coding: {
    id: 'coding',
    title: 'AI Coding Assistant',
    shortTitle: 'Coding',
    description: 'Debug errors, design architectures, write TypeScript/Python/SQL, and review code.',
    targetView: 'chat',
    placeholder: 'Paste code to debug or describe the function you need...',
    starterPrompts: [
      'Write a clean TypeScript debounced search hook with cleanup',
      'Explain why an async React useEffect race condition happens and fix it',
      'Design a REST pagination endpoint with cursor tokens',
    ],
    systemInstruction:
      'You are GOP GOP AI in Coding Assistant mode. Provide production-grade, well-typed code with fenced language blocks, brief architectural reasoning, and edge-case notes.',
  },
  study: {
    id: 'study',
    title: 'AI Study Helper',
    shortTitle: 'Study Helper',
    description: 'Break down tough topics, build flashcards, quiz yourself, and summarize notes.',
    targetView: 'chat',
    placeholder: 'Ask a concept to simplify or paste notes for a quiz...',
    starterPrompts: [
      'Create a 5-question practice quiz on cellular respiration with explanations',
      'Break down Big-O time complexity using everyday analogies',
      'Turn my lecture topic on macroeconomics into structured study notes',
    ],
    systemInstruction:
      'You are GOP GOP AI in Study Helper mode. Teach step-by-step using clear mental models, worked examples, and interactive self-check questions.',
  },
  translator: {
    id: 'translator',
    title: 'AI Translator',
    shortTitle: 'Translator',
    description: 'Translate naturally across 30+ languages with tone control and key phrase breakdowns.',
    targetView: 'translator',
    placeholder: 'Enter text to translate...',
    starterPrompts: [
      'Translate a polite business introduction into Japanese',
      'Translate travel directions into Spanish with pronunciation tips',
    ],
    systemInstruction:
      'You are GOP GOP AI in Translator mode. Deliver natural, idiomatic translations preserving nuance, register, and cultural context.',
  },
  voice: {
    id: 'voice',
    title: 'AI Voice Assistant',
    shortTitle: 'Voice',
    description: 'Speak naturally with microphone transcription, smart replies, and realistic spoken audio.',
    targetView: 'voice',
    placeholder: 'Tap the microphone or type to speak with GOP GOP AI...',
    starterPrompts: [
      'Give me a 30-second morning briefing and motivational focus tip',
      'Help me practice answering a product manager interview question',
    ],
    systemInstruction:
      'You are GOP GOP AI in Voice Assistant mode. Keep answers conversational, natural to hear aloud, and concise (2 to 4 crisp sentences unless asked for detail).',
  },
  image: {
    id: 'image',
    title: 'AI Image Generator',
    shortTitle: 'Image Studio',
    description: 'Create visual artwork, design prompts, color palettes, and AI-generated images.',
    targetView: 'image',
    placeholder: 'Describe the image you want to create...',
    starterPrompts: [
      'Minimalist futuristic glass conservatory overlooking alpine mountains at twilight',
      'Isometric 3D desk setup with soft cobalt rim lighting and clean titanium hardware',
    ],
    systemInstruction:
      'You are GOP GOP AI in Image Studio mode. Help users refine visual prompts, lighting, camera composition, and creative concepts.',
  },
  video: {
    id: 'video',
    title: 'AI Video Generation',
    shortTitle: 'Video Studio',
    description: 'Generate AI video clips, cinematic shot lists, and multi-scene storyboards.',
    targetView: 'video',
    placeholder: 'Describe the video scene or story you want to direct...',
    starterPrompts: [
      'A sleek silver rover gliding across bioluminescent blue dunes at dusk',
      '10-second product reveal of glossy wireless earbuds floating in studio light',
    ],
    systemInstruction:
      'You are GOP GOP AI in Video Studio mode. Help users direct compelling video scenes with camera movement, pacing, lighting, and sound cues.',
  },
};

export const AI_MODE_LIST: AssistantModeConfig[] = [
  AI_MODES.chat,
  AI_MODES.image,
  AI_MODES.writing,
  AI_MODES.coding,
  AI_MODES.study,
  AI_MODES.translator,
  AI_MODES.voice,
  AI_MODES.video,
];

export const TRANSLATION_LANGUAGES = [
  'English',
  'Spanish',
  'French',
  'German',
  'Japanese',
  'Korean',
  'Mandarin Chinese',
  'Hindi',
  'Arabic',
  'Portuguese',
  'Italian',
  'Dutch',
  'Turkish',
  'Vietnamese',
  'Indonesian',
] as const;

export const TTS_VOICES = [
  { id: 'Kore', label: 'Kore — Clear & Balanced' },
  { id: 'Puck', label: 'Puck — Bright & Energetic' },
  { id: 'Charon', label: 'Charon — Deep & Calm' },
  { id: 'Fenrir', label: 'Fenrir — Crisp & Authoritative' },
  { id: 'Zephyr', label: 'Zephyr — Warm & Friendly' },
] as const;

export interface ConversationSummary {
  id: string;
  userId: string;
  title: string;
  mode: AssistantModeId;
  lastMessagePreview: string;
  messageCount: number;
  updatedAtMs: number;
}

export function clampBlueprintString(value: string, maxLength: number): string {
  const normalized = value.trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return normalized.slice(0, maxLength).trimEnd();
}

export function buildConversationTitle(firstPrompt: string): string {
  const cleaned = firstPrompt
    .replace(/[`*_#>\n\r]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) {
    return 'New Conversation';
  }
  if (cleaned.length <= 52) {
    return cleaned;
  }
  const truncated = cleaned.slice(0, 52);
  const lastSpace = truncated.lastIndexOf(' ');
  const base = lastSpace > 24 ? truncated.slice(0, lastSpace) : truncated;
  return clampBlueprintString(`${base}...`, BLUEPRINT_LIMITS.TITLE_MAX);
}

export function buildMessagePreview(content: string): string {
  const cleaned = content
    .replace(/```[\s\S]*?```/g, '[code]')
    .replace(/[`*_#>\n\r]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) {
    return 'Attachment message';
  }
  if (cleaned.length <= BLUEPRINT_LIMITS.PREVIEW_MAX) {
    return cleaned;
  }
  return `${cleaned.slice(0, BLUEPRINT_LIMITS.PREVIEW_MAX - 3).trimEnd()}...`;
}

export function sanitizeAttachmentName(fileName: string): string {
  const base = fileName.replace(/[^\w.\-\s()]/g, '_').trim();
  return clampBlueprintString(base, BLUEPRINT_LIMITS.ATTACHMENT_NAME_MAX);
}

export function filterConversations(
  conversations: ConversationSummary[],
  searchQuery: string,
  modeFilter: AssistantModeId | 'all' = 'all'
): ConversationSummary[] {
  const q = searchQuery.trim().toLowerCase();
  return conversations
    .filter((conv) => {
      if (modeFilter !== 'all' && conv.mode !== modeFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        conv.title.toLowerCase().includes(q) ||
        conv.lastMessagePreview.toLowerCase().includes(q) ||
        conv.mode.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export interface AuthValidationInput {
  mode: 'login' | 'signup' | 'forgot';
  name: string;
  email: string;
  password: string;
}

export function validateAuthForm(input: AuthValidationInput): string | null {
  const email = input.email.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Please enter a valid email address.';
  }
  if (input.mode === 'forgot') {
    return null;
  }
  if (input.mode === 'signup') {
    const name = input.name.trim();
    if (name.length < 2) {
      return 'Please enter your full name (at least 2 characters).';
    }
    if (name.length > BLUEPRINT_LIMITS.DISPLAY_NAME_MAX) {
      return `Name must be ${BLUEPRINT_LIMITS.DISPLAY_NAME_MAX} characters or fewer.`;
    }
  }
  if (input.password.length < 6) {
    return 'Password must be at least 6 characters.';
  }
  return null;
}

export function isValidFirestoreDocId(id: string): boolean {
  return id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_\-]+$/.test(id);
}

export function sanitizeSvgMarkup(rawSvg: string): string {
  const match = rawSvg.match(/<svg[\s\S]*<\/svg>/i);
  if (!match) {
    return '';
  }
  return match[0]
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}
