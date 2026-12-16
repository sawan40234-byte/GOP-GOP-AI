import { useState, type FormEvent } from 'react';
import { Check, LogOut, Save, Trash2 } from 'lucide-react';
import {
  AI_MODE_LIST,
  TRANSLATION_LANGUAGES,
  type AssistantModeId,
} from '../utils/aiWorkspace';
import type { StoredToolCreation, UserProfileData } from '../lib/firestoreService';

interface SettingsViewProps {
  profile: UserProfileData | null;
  isGuestPreview: boolean;
  creations: StoredToolCreation[];
  onSaveProfile: (updates: {
    displayName: string;
    preferredMode: AssistantModeId;
    preferredLanguage: string;
  }) => Promise<void>;
  onDeleteCreation: (id: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onGoToSignIn: () => void;
}

export function SettingsView({
  profile,
  isGuestPreview,
  creations,
  onSaveProfile,
  onDeleteCreation,
  onLogout,
  onGoToSignIn,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName || 'Guest User');
  const [preferredMode, setPreferredMode] = useState<AssistantModeId>(
    profile?.preferredMode || 'chat'
  );
  const [preferredLanguage, setPreferredLanguage] = useState(
    profile?.preferredLanguage || 'Spanish'
  );
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!displayName.trim()) {
      setError('Display name cannot be empty.');
      return;
    }
    setError(null);
    setSaving(true);
    setSavedOk(false);
    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        preferredMode,
        preferredLanguage,
      });
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-white tracking-tight">
              Profile & Settings
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Manage your GOP GOP AI account preferences and saved studio history.
            </p>
          </div>

          {isGuestPreview ? (
            <button
              type="button"
              onClick={onGoToSignIn}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold hover:brightness-110 transition cursor-pointer whitespace-nowrap"
            >
              Sign In to Sync
            </button>
          ) : (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs font-semibold hover:bg-rose-500/20 transition cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span>Log Out</span>
            </button>
          )}
        </header>

        {/* Profile Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-[#0B1226] border border-slate-800 p-6 space-y-5"
        >
          <div className="flex items-center gap-4 pb-5 border-b border-slate-800/80">
            <div className="w-16 h-16 rounded-2xl overflow-hidden bg-gradient-to-br from-blue-600 to-violet-600 flex items-center justify-center text-xl font-bold text-white shrink-0">
              {profile?.photoURL ? (
                <img
                  src={profile.photoURL}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{displayName.charAt(0).toUpperCase()}</span>
              )}
            </div>
            <div className="min-w-0">
              <p className="font-display text-lg font-semibold text-white truncate">
                {profile?.displayName || 'Guest Workspace'}
              </p>
              <p className="text-xs text-slate-400 truncate">
                {profile?.email || 'Sign in with Google or email to sync chats across devices.'}
              </p>
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="settings-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                Display Name
              </label>
              <input
                id="settings-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B19] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="settings-mode" className="block text-xs font-medium text-slate-300 mb-1.5">
                Default Assistant Mode
              </label>
              <select
                id="settings-mode"
                value={preferredMode}
                onChange={(e) => setPreferredMode(e.target.value as AssistantModeId)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B19] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                {AI_MODE_LIST.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="settings-lang" className="block text-xs font-medium text-slate-300 mb-1.5">
                Default Translation Target
              </label>
              <select
                id="settings-lang"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B19] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                {TRANSLATION_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold hover:brightness-110 transition disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {savedOk ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              <span>{saving ? 'Saving...' : savedOk ? 'Preferences Saved' : 'Save Preferences'}</span>
            </button>
          </div>
        </form>

        {/* Saved Studio Creations */}
        <section className="rounded-2xl bg-[#0B1226] border border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">
              Saved Studio History
            </h2>
            <span className="text-xs text-slate-400 tabular-nums">{creations.length} items</span>
          </div>

          {creations.length === 0 ? (
            <p className="text-xs text-slate-400">
              Translations, image prompts, and video storyboards you create will appear here.
            </p>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {creations.map((item) => (
                <div key={item.id} className="py-3 flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-medium text-white truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-400">
                      {item.toolType} · {item.prompt.slice(0, 90)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteCreation(item.id)}
                    aria-label={`Delete ${item.title}`}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
