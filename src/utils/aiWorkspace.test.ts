import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_MODE_LIST,
  BLUEPRINT_LIMITS,
  buildConversationTitle,
  buildMessagePreview,
  clampBlueprintString,
  filterConversations,
  isValidFirestoreDocId,
  sanitizeAttachmentName,
  sanitizeSvgMarkup,
  validateAuthForm,
  type ConversationSummary,
} from './aiWorkspace';

test('AI_MODE_LIST exposes all 8 requested AI features', () => {
  const ids = AI_MODE_LIST.map((m) => m.id);
  assert.deepEqual(ids, [
    'chat',
    'image',
    'writing',
    'coding',
    'study',
    'translator',
    'voice',
    'video',
  ]);
});

test('buildConversationTitle cleans markdown and stays within blueprint limits', () => {
  assert.equal(buildConversationTitle('   '), 'New Conversation');
  assert.equal(buildConversationTitle('## **Hello** world'), 'Hello world');
  const longPrompt =
    'Please design a complete microservice architecture for a distributed video transcoding platform with failover';
  const title = buildConversationTitle(longPrompt);
  assert.ok(title.length <= BLUEPRINT_LIMITS.TITLE_MAX);
  assert.ok(title.endsWith('...'));
});

test('buildMessagePreview strips code fences and clamps to 240 chars', () => {
  const withCode = 'Here is the fix:\n```ts\nconst x = 1;\n```\nLet me know!';
  assert.equal(buildMessagePreview(withCode), 'Here is the fix: [code] Let me know!');
  const huge = 'a'.repeat(500);
  const preview = buildMessagePreview(huge);
  assert.equal(preview.length, BLUEPRINT_LIMITS.PREVIEW_MAX);
});

test('clampBlueprintString and sanitizeAttachmentName respect Firestore limits', () => {
  assert.equal(clampBlueprintString('  hello  ', 10), 'hello');
  assert.equal(clampBlueprintString('abcdefghij', 5), 'abcde');
  const weirdName = 'my/bad:file*name?.png';
  assert.equal(sanitizeAttachmentName(weirdName), 'my_bad_file_name_.png');
});

test('filterConversations filters by search query and mode and sorts newest first', () => {
  const items: ConversationSummary[] = [
    {
      id: 'c1',
      userId: 'u1',
      title: 'React Hooks Guide',
      mode: 'coding',
      lastMessagePreview: 'Use useEffect carefully',
      messageCount: 2,
      updatedAtMs: 1000,
    },
    {
      id: 'c2',
      userId: 'u1',
      title: 'Paris Travel Phrases',
      mode: 'translator',
      lastMessagePreview: 'Bonjour!',
      messageCount: 4,
      updatedAtMs: 3000,
    },
    {
      id: 'c3',
      userId: 'u1',
      title: 'TypeScript Generics',
      mode: 'coding',
      lastMessagePreview: 'Constraints with extends',
      messageCount: 6,
      updatedAtMs: 2000,
    },
  ];
  const coding = filterConversations(items, '', 'coding');
  assert.deepEqual(
    coding.map((c) => c.id),
    ['c3', 'c1']
  );
  const searched = filterConversations(items, 'bonjour', 'all');
  assert.deepEqual(
    searched.map((c) => c.id),
    ['c2']
  );
});

test('validateAuthForm checks email, signup name, and password length', () => {
  assert.ok(validateAuthForm({ mode: 'login', name: '', email: 'invalid', password: 'password123' }));
  assert.ok(validateAuthForm({ mode: 'login', name: '', email: 'user@example.com', password: '123' }));
  assert.equal(validateAuthForm({ mode: 'login', name: '', email: 'user@example.com', password: 'password123' }), null);
  assert.ok(validateAuthForm({ mode: 'signup', name: 'A', email: 'user@example.com', password: 'password123' }));
  assert.equal(validateAuthForm({ mode: 'signup', name: 'Ada Lovelace', email: 'user@example.com', password: 'password123' }), null);
  assert.equal(validateAuthForm({ mode: 'forgot', name: '', email: 'user@example.com', password: '' }), null);
});

test('isValidFirestoreDocId enforces safe alphanumeric/underscore/hyphen IDs', () => {
  assert.equal(isValidFirestoreDocId('conv_123-abc'), true);
  assert.equal(isValidFirestoreDocId('bad/id'), false);
  assert.equal(isValidFirestoreDocId(''), false);
});

test('sanitizeSvgMarkup strips scripts and event handlers', () => {
  const dirty =
    '<?xml version="1.0"?><svg viewBox="0 0 100 100" onload="alert(1)"><script>evil()</script><circle cx="50" cy="50" r="20"/></svg>';
  const clean = sanitizeSvgMarkup(dirty);
  assert.ok(clean.startsWith('<svg'));
  assert.ok(!clean.includes('<script'));
  assert.ok(!clean.includes('onload'));
  assert.ok(clean.includes('<circle'));
});
