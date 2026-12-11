import React, { useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  LogIn,
  LogOut,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Translations } from '../i18n/translations';
import { CHAT_MODELS, IMAGE_STYLES } from '../shared/models';
import type {
  ImageAspectRatio,
  ImageStyle,
  Language,
  ProviderConnectionStatus,
  ProviderId,
  ThemeMode,
  UserPreferences,
} from '../shared/types';

interface SettingsViewProps {
  t: Translations;
  initialTab?: 'general' | 'keys' | 'account';
  prefs: UserPreferences;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  providerStatuses: ProviderConnectionStatus[];
  onTestProviderKey: (provider: ProviderId, apiKey: string) => Promise<{ ok: boolean; message: string }>;
  onSaveProviderKey: (provider: ProviderId, apiKey: string) => Promise<void>;
  onRemoveProviderKey: (provider: ProviderId) => Promise<void>;
  onClearAllConversations: () => Promise<void>;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onDeleteAccountAndData: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  t,
  initialTab = 'general',
  prefs,
  onUpdatePrefs,
  providerStatuses,
  onTestProviderKey,
  onSaveProviderKey,
  onRemoveProviderKey,
  onClearAllConversations,
  user,
  onSignIn,
  onSignOut,
  onDeleteAccountAndData,
}) => {
  const [tab, setTab] = useState<'general' | 'keys' | 'account'>(initialTab);
  const [keyInputs, setKeyInputs] = useState<Record<ProviderId, string>>({
    gemini: '',
    openai: '',
    anthropic: '',
    openrouter: '',
    huggingface: '',
  });
  const [keyFeedback, setKeyFeedback] = useState<
    Record<string, { ok: boolean; message: string } | undefined>
  >({});
  const [busyProvider, setBusyProvider] = useState<ProviderId | null>(null);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [confirmClearChats, setConfirmClearChats] = useState(false);

  const handleTest = async (provider: ProviderId) => {
    const val = keyInputs[provider];
    if (!val.trim()) return;
    setBusyProvider(provider);
    setKeyFeedback((prev) => ({ ...prev, [provider]: undefined }));
    try {
      const res = await onTestProviderKey(provider, val);
      setKeyFeedback((prev) => ({ ...prev, [provider]: res }));
    } catch (err) {
      setKeyFeedback((prev) => ({
        ...prev,
        [provider]: {
          ok: false,
          message: err instanceof Error ? err.message : 'Test failed.',
        },
      }));
    } finally {
      setBusyProvider(null);
    }
  };

  const handleSave = async (provider: ProviderId) => {
    const val = keyInputs[provider];
    if (!val.trim()) return;
    setBusyProvider(provider);
    setKeyFeedback((prev) => ({ ...prev, [provider]: undefined }));
    try {
      await onSaveProviderKey(provider, val);
      setKeyInputs((prev) => ({ ...prev, [provider]: '' }));
      setKeyFeedback((prev) => ({
        ...prev,
        [provider]: { ok: true, message: t.connectedVault },
      }));
    } catch (err) {
      setKeyFeedback((prev) => ({
        ...prev,
        [provider]: {
          ok: false,
          message: err instanceof Error ? err.message : 'Save failed.',
        },
      }));
    } finally {
      setBusyProvider(null);
    }
  };

  const handleRemove = async (provider: ProviderId) => {
    setBusyProvider(provider);
    try {
      await onRemoveProviderKey(provider);
      setKeyFeedback((prev) => ({ ...prev, [provider]: undefined }));
    } finally {
      setBusyProvider(null);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-950 dark:text-white">
            {t.settingsTitle}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {t.settingsSubtitle}
          </p>
        </div>

        {/* Segmented Tabs */}
        <div className="inline-flex p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 gap-1">
          <button
            type="button"
            onClick={() => setTab('general')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'general'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            {t.tabGeneral}
          </button>
          <button
            type="button"
            onClick={() => setTab('keys')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'keys'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            {t.tabApiKeys}
          </button>
          <button
            type="button"
            onClick={() => setTab('account')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'account'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            {t.tabAccount}
          </button>
        </div>

        {tab === 'general' && (
          <div className="space-y-4">
            <div className="p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/70 space-y-5">
              {/* Language */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  {t.languageLabel}
                </label>
                <div className="inline-flex p-1 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 gap-1">
                  {(
                    [
                      { id: 'ar', label: 'العربية' },
                      { id: 'en', label: 'English' },
                      { id: 'fr', label: 'Français' },
                    ] as { id: Language; label: string }[]
                  ).map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => onUpdatePrefs({ language: l.id })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                        prefs.language === l.id
                          ? 'bg-[#5D3FD3] text-white'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Theme */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                <label className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  {t.themeLabel}
                </label>
                <div className="inline-flex p-1 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 gap-1">
                  {(
                    [
                      { id: 'light', label: t.themeLight },
                      { id: 'dark', label: t.themeDark },
                      { id: 'system', label: t.themeSystem },
                    ] as { id: ThemeMode; label: string }[]
                  ).map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => onUpdatePrefs({ theme: th.id })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                        prefs.theme === th.id
                          ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                      }`}
                    >
                      {th.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Default Model */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                <label
                  htmlFor="default-model-select"
                  className="text-sm font-medium text-zinc-900 dark:text-zinc-100"
                >
                  {t.defaultModelLabel}
                </label>
                <select
                  id="default-model-select"
                  value={prefs.defaultModel}
                  onChange={(e) => onUpdatePrefs({ defaultModel: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100"
                >
                  {CHAT_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Default Image Preferences */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                    {t.imageStyleLabel}
                  </label>
                  <select
                    value={prefs.defaultImageStyle}
                    onChange={(e) =>
                      onUpdatePrefs({ defaultImageStyle: e.target.value as ImageStyle })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100"
                  >
                    {IMAGE_STYLES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                    {t.imageRatioLabel}
                  </label>
                  <select
                    value={prefs.defaultImageRatio}
                    onChange={(e) =>
                      onUpdatePrefs({ defaultImageRatio: e.target.value as ImageAspectRatio })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100"
                  >
                    {(['1:1', '16:9', '9:16', '4:3', '3:4'] as ImageAspectRatio[]).map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-3 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-sm text-zinc-800 dark:text-zinc-200">
                    {t.defaultSearchLabel}
                  </span>
                  <input
                    type="checkbox"
                    checked={prefs.defaultSearchEnabled}
                    onChange={(e) => onUpdatePrefs({ defaultSearchEnabled: e.target.checked })}
                    className="w-4 h-4 accent-[#5D3FD3]"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-sm text-zinc-800 dark:text-zinc-200">
                    {t.saveHistoryLabel}
                  </span>
                  <input
                    type="checkbox"
                    checked={prefs.saveHistory}
                    onChange={(e) => onUpdatePrefs({ saveHistory: e.target.checked })}
                    className="w-4 h-4 accent-[#5D3FD3]"
                  />
                </label>
              </div>
            </div>

            {/* Clear Chats */}
            <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/70 flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-zinc-700 dark:text-zinc-300">
                {t.clearAllChats}
              </span>
              {confirmClearChats ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmClearChats(false)}
                    className="px-3 py-1.5 rounded-lg text-xs border border-zinc-300 dark:border-zinc-700 cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onClearAllConversations();
                      setConfirmClearChats(false);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs bg-red-600 text-white font-medium cursor-pointer"
                  >
                    {t.confirmAction}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearChats(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t.clearAllChats}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {tab === 'keys' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl border border-[#5D3FD3]/25 bg-[#5D3FD3]/5 dark:bg-violet-500/10 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#5D3FD3] dark:text-violet-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">
                  {t.vaultTitle}
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-0.5">
                  {t.vaultSubtitle}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {providerStatuses.map((status) => {
                const feedback = keyFeedback[status.provider];
                const isBusy = busyProvider === status.provider;
                return (
                  <div
                    key={status.provider}
                    className="p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/70 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <KeyRound className="w-4 h-4 text-zinc-500" />
                        <span className="font-display font-semibold text-sm text-zinc-950 dark:text-white">
                          {status.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs">
                        {status.connected ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {status.source === 'server' ? t.connectedServer : t.connectedVault}
                            </span>
                            {status.maskedKey && (
                              <span className="font-mono text-zinc-500 dark:text-zinc-400">
                                ({status.maskedKey})
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-zinc-500">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{t.notConnected}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {status.provider !== 'gemini' && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="password"
                          autoComplete="off"
                          value={keyInputs[status.provider]}
                          onChange={(e) =>
                            setKeyInputs((prev) => ({
                              ...prev,
                              [status.provider]: e.target.value,
                            }))
                          }
                          placeholder={t.apiKeyPlaceholder}
                          aria-label={`${status.label} API Key`}
                          className="flex-1 px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-xs font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#5D3FD3]"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy || !keyInputs[status.provider].trim()}
                            onClick={() => handleTest(status.provider)}
                            className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                          >
                            {t.testKeyBtn}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || !keyInputs[status.provider].trim()}
                            onClick={() => handleSave(status.provider)}
                            className="px-3.5 py-2 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-medium hover:opacity-90 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                          >
                            {t.saveKeyBtn}
                          </button>
                          {status.source === 'vault' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRemove(status.provider)}
                              className="px-3 py-2 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer whitespace-nowrap"
                            >
                              {t.removeKeyBtn}
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {feedback && (
                      <div
                        className={`text-xs ${
                          feedback.ok
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {feedback.message}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'account' && (
          <div className="p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/70 space-y-5">
            <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-white">
              {t.profileTitle}
            </h2>

            {user ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName || 'User'}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-[#5D3FD3] text-white text-lg font-semibold flex items-center justify-center">
                        {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="text-sm font-semibold text-zinc-950 dark:text-white">
                        {user.displayName || 'NOTHING AI User'}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {user.email}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{t.signOut}</span>
                  </button>
                </div>

                <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
                  {confirmDeleteAccount ? (
                    <div className="p-4 rounded-xl border border-red-300 dark:border-red-800 bg-red-50/80 dark:bg-red-950/30 space-y-3">
                      <p className="text-xs text-red-800 dark:text-red-200">
                        {t.deleteAccountConfirm}
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAccount(false)}
                          className="px-3 py-1.5 rounded-lg text-xs border border-zinc-300 dark:border-zinc-700 cursor-pointer"
                        >
                          {t.cancel}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteAccountAndData();
                            setConfirmDeleteAccount(false);
                          }}
                          className="px-3.5 py-1.5 rounded-lg text-xs bg-red-600 text-white font-medium cursor-pointer"
                        >
                          {t.confirmAction}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAccount(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t.deleteAccountBtn}</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {t.guestMode}
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-medium hover:opacity-90 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{t.signInGoogle}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
