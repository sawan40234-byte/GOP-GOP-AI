import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  BLUEPRINT_LIMITS,
  clampBlueprintString,
  sanitizeAttachmentName,
  type AssistantModeId,
  type ConversationSummary,
} from '../utils/aiWorkspace';

export interface UserProfileData {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  preferredMode: AssistantModeId;
  preferredLanguage: string;
}

export interface StoredChatMessage {
  id: string;
  userId: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  mode: AssistantModeId;
  hasAttachment: boolean;
  attachmentName: string;
  createdAtMs: number;
}

export interface StoredToolCreation {
  id: string;
  userId: string;
  toolType: 'image' | 'video' | 'translator' | 'voice' | 'writing' | 'coding' | 'study';
  title: string;
  prompt: string;
  outputSummary: string;
  createdAtMs: number;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) {
    return val.toMillis();
  }
  return Date.now();
}

export function generateSafeDocId(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.slice(0, 64);
}

export async function ensureUserProfile(user: User): Promise<UserProfileData> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const safeName = clampBlueprintString(
      user.displayName || user.email?.split('@')[0] || 'GOP GOP User',
      BLUEPRINT_LIMITS.DISPLAY_NAME_MAX
    );
    const safeEmail = clampBlueprintString(
      user.email || `${user.uid}@gopgop.local`,
      BLUEPRINT_LIMITS.EMAIL_MAX
    );
    const safePhoto = clampBlueprintString(user.photoURL || '', BLUEPRINT_LIMITS.PHOTO_URL_MAX);

    if (!snap.exists()) {
      const profile: UserProfileData = {
        uid: user.uid,
        displayName: safeName,
        email: safeEmail,
        photoURL: safePhoto,
        preferredMode: 'chat',
        preferredLanguage: 'Spanish',
      };
      await setDoc(ref, {
        ...profile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return profile;
    }

    const data = snap.data();
    return {
      uid: user.uid,
      displayName: typeof data.displayName === 'string' ? data.displayName : safeName,
      email: typeof data.email === 'string' ? data.email : safeEmail,
      photoURL: typeof data.photoURL === 'string' ? data.photoURL : safePhoto,
      preferredMode: (data.preferredMode as AssistantModeId) || 'chat',
      preferredLanguage:
        typeof data.preferredLanguage === 'string' ? data.preferredLanguage : 'Spanish',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateUserProfilePreferences(
  uid: string,
  updates: Partial<Pick<UserProfileData, 'displayName' | 'photoURL' | 'preferredMode' | 'preferredLanguage'>>
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.displayName === 'string' && updates.displayName.trim()) {
    payload.displayName = clampBlueprintString(
      updates.displayName,
      BLUEPRINT_LIMITS.DISPLAY_NAME_MAX
    );
  }
  if (typeof updates.photoURL === 'string') {
    payload.photoURL = clampBlueprintString(updates.photoURL, BLUEPRINT_LIMITS.PHOTO_URL_MAX);
  }
  if (updates.preferredMode) {
    payload.preferredMode = updates.preferredMode;
  }
  if (typeof updates.preferredLanguage === 'string' && updates.preferredLanguage.trim()) {
    payload.preferredLanguage = clampBlueprintString(
      updates.preferredLanguage,
      BLUEPRINT_LIMITS.LANGUAGE_MAX
    );
  }
  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserConversations(
  uid: string,
  onData: (items: ConversationSummary[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'conversations';
  const q = query(collection(db, path), where('userId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: ConversationSummary[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId || uid),
          title: String(data.title || 'New Conversation'),
          mode: (data.mode as AssistantModeId) || 'chat',
          lastMessagePreview: String(data.lastMessagePreview || ''),
          messageCount: typeof data.messageCount === 'number' ? data.messageCount : 0,
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export async function loadConversationMessages(
  uid: string,
  conversationId: string
): Promise<StoredChatMessage[]> {
  const path = `conversations/${conversationId}/messages`;
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(150));
    const snap = await getDocs(q);
    const messages: StoredChatMessage[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId || uid),
        conversationId: String(data.conversationId || conversationId),
        role: data.role === 'assistant' ? 'assistant' : 'user',
        content: String(data.content || ''),
        mode: (data.mode as AssistantModeId) || 'chat',
        hasAttachment: Boolean(data.hasAttachment),
        attachmentName: String(data.attachmentName || ''),
        createdAtMs: toMillis(data.createdAt),
      };
    });
    messages.sort((a, b) => a.createdAtMs - b.createdAtMs);
    return messages;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createConversationDoc(
  uid: string,
  conversationId: string,
  title: string,
  mode: AssistantModeId
): Promise<void> {
  const path = `conversations/${conversationId}`;
  try {
    await setDoc(doc(db, 'conversations', conversationId), {
      userId: uid,
      title: clampBlueprintString(title || 'New Conversation', BLUEPRINT_LIMITS.TITLE_MAX),
      mode,
      lastMessagePreview: '',
      messageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function appendChatTurnToFirestore(params: {
  uid: string;
  conversationId: string;
  titleIfNew?: string;
  mode: AssistantModeId;
  userMessageId: string;
  userContent: string;
  attachmentName?: string;
  assistantMessageId: string;
  assistantContent: string;
  preview: string;
  isFirstTurn: boolean;
}): Promise<void> {
  const convRef = doc(db, 'conversations', params.conversationId);
  const path = `conversations/${params.conversationId}/messages`;

  try {
    // Ensure parent conversation exists before batching messages (required by Master Gate)
    if (params.isFirstTurn) {
      await setDoc(convRef, {
        userId: params.uid,
        title: clampBlueprintString(params.titleIfNew || 'New Conversation', BLUEPRINT_LIMITS.TITLE_MAX),
        mode: params.mode,
        lastMessagePreview: clampBlueprintString(params.preview, BLUEPRINT_LIMITS.PREVIEW_MAX),
        messageCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const batch = writeBatch(db);
    const userMsgRef = doc(db, path, params.userMessageId);
    const assistantMsgRef = doc(db, path, params.assistantMessageId);

    const safeAttachment = params.attachmentName ? sanitizeAttachmentName(params.attachmentName) : '';

    batch.set(userMsgRef, {
      userId: params.uid,
      conversationId: params.conversationId,
      role: 'user',
      content: clampBlueprintString(params.userContent, BLUEPRINT_LIMITS.CONTENT_MAX) || 'Image prompt',
      mode: params.mode,
      hasAttachment: Boolean(safeAttachment),
      attachmentName: safeAttachment,
      createdAt: serverTimestamp(),
    });

    batch.set(assistantMsgRef, {
      userId: params.uid,
      conversationId: params.conversationId,
      role: 'assistant',
      content: clampBlueprintString(params.assistantContent, BLUEPRINT_LIMITS.CONTENT_MAX),
      mode: params.mode,
      hasAttachment: false,
      attachmentName: '',
      createdAt: serverTimestamp(),
    });

    batch.update(convRef, {
      lastMessagePreview: clampBlueprintString(params.preview, BLUEPRINT_LIMITS.PREVIEW_MAX),
      messageCount: increment(2),
      mode: params.mode,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteConversationWithMessages(
  uid: string,
  conversationId: string
): Promise<void> {
  const path = `conversations/${conversationId}`;
  try {
    const msgsQuery = query(
      collection(db, `conversations/${conversationId}/messages`),
      where('userId', '==', uid),
      limit(150)
    );
    const msgsSnap = await getDocs(msgsQuery);
    const batch = writeBatch(db);
    for (const msgDoc of msgsSnap.docs) {
      batch.delete(msgDoc.ref);
    }
    batch.delete(doc(db, 'conversations', conversationId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveToolCreation(params: {
  uid: string;
  toolType: StoredToolCreation['toolType'];
  title: string;
  prompt: string;
  outputSummary: string;
}): Promise<string> {
  const id = generateSafeDocId('crt');
  const path = `creations/${id}`;
  try {
    await setDoc(doc(db, 'creations', id), {
      userId: params.uid,
      toolType: params.toolType,
      title: clampBlueprintString(params.title || 'AI Creation', BLUEPRINT_LIMITS.TITLE_MAX),
      prompt: clampBlueprintString(params.prompt || 'Prompt', BLUEPRINT_LIMITS.PROMPT_MAX),
      outputSummary: clampBlueprintString(
        params.outputSummary || 'Output',
        BLUEPRINT_LIMITS.OUTPUT_SUMMARY_MAX
      ),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserCreations(uid: string): Promise<StoredToolCreation[]> {
  const path = 'creations';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(30));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId || uid),
        toolType: (data.toolType as StoredToolCreation['toolType']) || 'image',
        title: String(data.title || 'Saved Creation'),
        prompt: String(data.prompt || ''),
        outputSummary: String(data.outputSummary || ''),
        createdAtMs: toMillis(data.createdAt),
      };
    });
    items.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteToolCreation(creationId: string): Promise<void> {
  const path = `creations/${creationId}`;
  try {
    await deleteDoc(doc(db, 'creations', creationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
