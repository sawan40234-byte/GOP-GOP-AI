import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Static and structural verification suite for GOP GOP AI Firestore Rules
 * ensuring all Dirty Dozen attack vectors are guarded by explicit rule gates.
 */
const rulesPath = path.resolve(process.cwd(), 'firestore.rules');

test('firestore.rules exists and enforces rules_version = 2 and global default-deny', () => {
  const rules = fs.readFileSync(rulesPath, 'utf-8');
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/);
});

test('Dirty Dozen guards: PII isolation, Master Gate, validation helpers, and strict keys', () => {
  const rules = fs.readFileSync(rulesPath, 'utf-8');
  // 1-3: Users PII isolation & no list
  const usersStart = rules.indexOf('match /users/{userId}');
  const convStart = rules.indexOf('match /conversations/{conversationId}');
  const usersBlock = rules.slice(usersStart, convStart);
  assert.match(usersBlock, /allow\s+get:\s*if\s+isSignedIn\(\)\s*&&\s*isValidId\(userId\)\s*&&\s*request\.auth\.uid\s*==\s*userId/);
  assert.doesNotMatch(usersBlock, /allow\s+list:/);
  // 4: Strict keys & ghost field protection
  assert.match(rules, /isValidUserProfile\(incoming\(\)\)/);
  assert.match(rules, /hasOnly\(/);
  // 5-8: Conversations owner enforcement & immutability
  assert.match(rules, /isValidConversation\(incoming\(\)\)/);
  assert.match(rules, /incoming\(\)\.userId\s*==\s*existing\(\)\.userId/);
  assert.match(rules, /incoming\(\)\.createdAt\s*==\s*existing\(\)\.createdAt/);
  assert.match(rules, /incoming\(\)\.createdAt\s*==\s*request\.time/);
  assert.match(rules, /allow\s+list:\s*if\s+isSignedIn\(\)\s*&&\s*resource\.data\.userId\s*==\s*request\.auth\.uid/);
  // 9-12: Path hardening, Master Gate, and atomic parent sync
  assert.match(rules, /isValidId\(conversationId\)/);
  assert.match(rules, /isValidId\(messageId\)/);
  assert.match(rules, /get\(\/databases\/\$\(database\)\/documents\/conversations\/\$\(conversationId\)\)\.data\.userId\s*==\s*request\.auth\.uid/);
  assert.match(rules, /getAfter\(\/databases\/\$\(database\)\/documents\/conversations\/\$\(conversationId\)\)\.data\.updatedAt\s*==\s*request\.time/);
  assert.match(rules, /data\.content\.size\(\)\s*<=\s*24000/);
});
