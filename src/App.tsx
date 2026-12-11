import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Menu, Moon, Sun } from 'lucide-react';
import { ChatView } from './components/ChatView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ImageStudioView } from './components/ImageStudioView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { ToolsView } from './components/ToolsView';
import {
  auth,
  deleteAllUserAccountData,
  deleteConversationCascade,
  deleteGalleryImageDoc,
  deleteMessageDoc,
  fetchConversationMessages,
  fetchUserConversations,
  fetchUserGallery,
  loadOrCreateUserProfile,
  saveConversationHeader,
  saveGalleryImageDoc,
  saveMessageDoc,
  signInWithGooglePopup,
  signOutAccount,
  testFirestoreConnection,
  updateUserPreferences,
} from './firebase/client';
import { TRANSLATIONS } from './i18n/translations';
import { deriveConversationTitle } from './shared/logic';
import { getModelById } from './shared/models';
import type {
  AttachmentItem,
  ChatMessage,
  Conversation,
  GalleryImage,
  ImageAspectRatio,
  ImageQuality,
  ImageStyle,
  Language,
  ProviderConnectionStatus,
  ProviderId,
  SearchSource,
  ThinkingMode,
  ToolId,
  UserPreferences,
  WebSearchMode,
  WorkspaceView,
} from './shared/types';

const PREFS_STORAGE_KEY = 'nothing_ai_prefs_v1';

function normalizeModelId(id: string | undefined): string {
  if (!id || id === 'gemini-4-hydrogen') return 'nothing-4.5-pro';
  if (id === 'gemini-3.5-flash-lite') return 'nothing-flash';
  return id;
}

const DEFAULT_PREFS: UserPreferences = {
  language: 'ar',
  theme: 'dark',
  defaultModel: 'nothing-4.5-pro',
  defaultSearchEnabled: true,
  defaultImageStyle: 'Photorealistic',
  defaultImageRatio: '1:1',
  saveHistory: true,
};

function loadLocalPrefs(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      defaultModel: normalizeModelId(parsed?.defaultModel),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function makeId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${random}`.slice(0, 64);
}

export default function App() {
  const [prefs, setPrefs] = useState<UserPreferences>(loadLocalPrefs);
  const [activeView, setActiveView] = useState<WorkspaceView>('chat');
  const [settingsTab, setSettingsTab] = useState<'general' | 'keys' | 'account'>('general');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Ephemeral server vault session token kept strictly in JS memory
  const sessionTokenRef = useRef<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);

  // Firebase Auth & Data
  const [user, setUser] = useState<User | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messagesByConv, setMessagesByConv] = useState<Record<string, ChatMessage[]>>({});
  const [gallery, setGallery] = useState<GalleryImage[]>([]);
  const [providerStatuses, setProviderStatuses] = useState<ProviderConnectionStatus[]>([
    { provider: 'gemini', label: 'Google Gemini', connected: true, source: 'server' },
    { provider: 'openai', label: 'OpenAI GPT', connected: false, source: 'none' },
    { provider: 'anthropic', label: 'Anthropic Claude', connected: false, source: 'none' },
    { provider: 'openrouter', label: 'OpenRouter', connected: false, source: 'none' },
    { provider: 'huggingface', label: 'Hugging Face', connected: false, source: 'none' },
  ]);

  // Active Chat State
  const [selectedModelId, setSelectedModelId] = useState<string>(prefs.defaultModel);
  const [activeToolId, setActiveToolId] = useState<ToolId>('general');
  const [webSearchMode, setWebSearchMode] = useState<WebSearchMode>(
    prefs.defaultSearchEnabled ? 'auto' : 'off',
  );
  const [thinkingMode, setThinkingMode] = useState<ThinkingMode>('auto');
  const [draftText, setDraftText] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<AttachmentItem[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isWaitingFirstToken, setIsWaitingFirstToken] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const streamAbortRef = useRef<AbortController | null>(null);

  const t = TRANSLATIONS[prefs.language];

  // Apply RTL/LTR & Theme on <html>
  useEffect(() => {
    const html = document.documentElement;
    html.lang = prefs.language;
    html.dir = prefs.language === 'ar' ? 'rtl' : 'ltr';

    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark =
      prefs.theme === 'dark' || (prefs.theme === 'system' && prefersDark);
    html.classList.toggle('dark', isDark);

    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage errors
    }
  }, [prefs]);

  // Initialize server session & fetch provider statuses
  const ensureSession = useCallback(async (): Promise<string> => {
    if (sessionTokenRef.current) return sessionTokenRef.current;
    const res = await fetch('/api/session', { method: 'POST' });
    const data = await res.json();
    sessionTokenRef.current = data.token;
    setSessionReady(true);
    return data.token;
  }, []);

  const refreshProviderStatuses = useCallback(async () => {
    try {
      const token = await ensureSession();
      const res = await fetch('/api/providers/status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.providers)) {
          setProviderStatuses(data.providers);
        }
      }
    } catch {
      // Keep default server status
    }
  }, [ensureSession]);

  useEffect(() => {
    refreshProviderStatuses();
    testFirestoreConnection();
  }, [refreshProviderStatuses]);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) return;
      try {
        const profile = await loadOrCreateUserProfile(firebaseUser, prefs);
        const normalizedModel = normalizeModelId(profile.defaultModel);
        setPrefs({
          language: profile.language,
          theme: profile.theme,
          defaultModel: normalizedModel,
          defaultSearchEnabled: profile.defaultSearchEnabled,
          defaultImageStyle: profile.defaultImageStyle,
          defaultImageRatio: profile.defaultImageRatio,
          saveHistory: profile.saveHistory,
        });
        setSelectedModelId(normalizedModel);
        const [convs, imgs] = await Promise.all([
          fetchUserConversations(firebaseUser.uid),
          fetchUserGallery(firebaseUser.uid),
        ]);
        setConversations(convs);
        setGallery(imgs);
      } catch (err) {
        console.error('Failed loading user data:', err);
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpdatePrefs = async (patch: Partial<UserPreferences>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
    if (patch.defaultModel) {
      setSelectedModelId(patch.defaultModel);
    }
    if (patch.defaultSearchEnabled !== undefined) {
      setWebSearchMode(patch.defaultSearchEnabled ? 'auto' : 'off');
    }
    if (user) {
      await updateUserPreferences(user.uid, patch);
    }
  };

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign in failed.');
    }
  };

  const handleSignOut = async () => {
    await signOutAccount();
    setConversations([]);
    setMessagesByConv({});
    setActiveConversationId(null);
    setGallery([]);
  };

  const handleSelectConversation = async (convId: string) => {
    setActiveConversationId(convId);
    setActiveView('chat');
    const conv = conversations.find((c) => c.id === convId);
    if (conv) {
      setSelectedModelId(normalizeModelId(conv.modelId));
      setActiveToolId(conv.toolId || 'general');
    }
    if (user && !messagesByConv[convId]) {
      const loaded = await fetchConversationMessages(user.uid, convId);
      setMessagesByConv((prev) => ({ ...prev, [convId]: loaded }));
    }
  };

  const handleNewChat = () => {
    setActiveConversationId(null);
    setActiveView('chat');
    setActiveToolId('general');
    setDraftText('');
    setPendingAttachments([]);
  };

  const handleTogglePinConversation = async (convId: string) => {
    const target = conversations.find((c) => c.id === convId);
    if (!target) return;
    const updated: Conversation = {
      ...target,
      pinned: !target.pinned,
      updatedAt: Date.now(),
    };
    setConversations((prev) => prev.map((c) => (c.id === convId ? updated : c)));
    if (user && prefs.saveHistory) {
      await saveConversationHeader(user.uid, updated, false);
    }
  };

  const handleDeleteConversation = async (convId: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== convId));
    setMessagesByConv((prev) => {
      const next = { ...prev };
      delete next[convId];
      return next;
    });
    if (activeConversationId === convId) {
      setActiveConversationId(null);
    }
    if (user) {
      await deleteConversationCascade(user.uid, convId);
    }
  };

  const handleClearAllConversations = async () => {
    const current = [...conversations];
    setConversations([]);
    setMessagesByConv({});
    setActiveConversationId(null);
    if (user) {
      for (const c of current) {
        await deleteConversationCascade(user.uid, c.id);
      }
    }
  };

  const handleParseAttachment = async (file: File): Promise<AttachmentItem> => {
    const token = await ensureSession();
    const base64Data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.readAsDataURL(file);
    });

    const res = await fetch('/api/files/parse', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name: file.name,
        mimeType: file.type,
        base64Data,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'File upload failed.');
    }
    return {
      id: makeId('att'),
      name: data.name,
      mimeType: data.mimeType,
      size: data.size,
      base64Data: data.base64Data,
      extractedText: data.extractedText,
      previewUrl: data.mimeType?.startsWith('image/') ? base64Data : undefined,
    };
  };

  const streamAssistantResponse = async (
    convId: string,
    historyForModel: ChatMessage[],
    modelId: string,
    toolId: ToolId,
    isNewConv: boolean,
    convHeader: Conversation,
  ) => {
    const token = await ensureSession();
    const model = getModelById(modelId);
    const provider = model?.provider || 'gemini';

    const assistantMsgId = makeId('msg');
    const now = Date.now();
    const initialAssistant: ChatMessage = {
      id: assistantMsgId,
      ownerId: user?.uid,
      role: 'assistant',
      content: '',
      modelId,
      provider,
      webSearchUsed: false,
      sources: [],
      attachments: [],
      createdAt: now,
      updatedAt: now,
    };

    setMessagesByConv((prev) => ({
      ...prev,
      [convId]: [...(prev[convId] || []), initialAssistant],
    }));

    setIsStreaming(true);
    setIsWaitingFirstToken(true);

    const controller = new AbortController();
    streamAbortRef.current = controller;

    let accumulatedText = '';
    let accumulatedThinking = '';
    let collectedSources: SearchSource[] = [];
    let webSearchUsed = false;
    let hadError = false;

    try {
      const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          modelId,
          provider,
          toolId,
          language: prefs.language,
          webSearchMode,
          thinkingMode,
          messages: historyForModel.map((m) => ({
            role: m.role,
            content: m.content,
            attachments: m.inlineAttachments,
          })),
        }),
      });

      if (!res.ok || !res.body) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = 'message';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trimEnd();
          if (!line) {
            currentEvent = 'message';
            continue;
          }
          if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim();
            continue;
          }
          if (line.startsWith('data:')) {
            const jsonStr = line.slice(5).trim();
            try {
              const payload = JSON.parse(jsonStr);
              if (currentEvent === 'meta') {
                webSearchUsed = Boolean(payload.webSearchUsed);
                const resolvedModelId = typeof payload.modelId === 'string' ? payload.modelId : modelId;
                setMessagesByConv((prev) => ({
                  ...prev,
                  [convId]: (prev[convId] || []).map((m) =>
                    m.id === assistantMsgId ? { ...m, webSearchUsed, modelId: resolvedModelId } : m,
                  ),
                }));
              } else if (currentEvent === 'thought' && typeof payload.text === 'string') {
                setIsWaitingFirstToken(false);
                accumulatedThinking += payload.text;
                setMessagesByConv((prev) => ({
                  ...prev,
                  [convId]: (prev[convId] || []).map((m) =>
                    m.id === assistantMsgId
                      ? { ...m, thinking: accumulatedThinking, updatedAt: Date.now() }
                      : m,
                  ),
                }));
              } else if (currentEvent === 'delta' && typeof payload.text === 'string') {
                setIsWaitingFirstToken(false);
                accumulatedText += payload.text;
                setMessagesByConv((prev) => ({
                  ...prev,
                  [convId]: (prev[convId] || []).map((m) =>
                    m.id === assistantMsgId
                      ? { ...m, content: accumulatedText, updatedAt: Date.now() }
                      : m,
                  ),
                }));
              } else if (currentEvent === 'sources' && Array.isArray(payload.sources)) {
                collectedSources = payload.sources;
                setMessagesByConv((prev) => ({
                  ...prev,
                  [convId]: (prev[convId] || []).map((m) =>
                    m.id === assistantMsgId ? { ...m, sources: collectedSources } : m,
                  ),
                }));
              } else if (currentEvent === 'error') {
                hadError = true;
                setIsWaitingFirstToken(false);
                accumulatedText = payload.message || 'Provider error.';
                setMessagesByConv((prev) => ({
                  ...prev,
                  [convId]: (prev[convId] || []).map((m) =>
                    m.id === assistantMsgId
                      ? { ...m, content: accumulatedText, isError: true }
                      : m,
                  ),
                }));
              }
            } catch {
              // Ignore partial chunk JSON
            }
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        hadError = true;
        accumulatedText = err instanceof Error ? err.message : 'Connection failed.';
        setMessagesByConv((prev) => ({
          ...prev,
          [convId]: (prev[convId] || []).map((m) =>
            m.id === assistantMsgId
              ? { ...m, content: accumulatedText, isError: true }
              : m,
          ),
        }));
      }
    } finally {
      setIsStreaming(false);
      setIsWaitingFirstToken(false);
      streamAbortRef.current = null;
    }

    if (user && prefs.saveHistory && !hadError && accumulatedText.trim()) {
      const finalAssistant: ChatMessage = {
        ...initialAssistant,
        content: accumulatedText,
        ...(accumulatedThinking ? { thinking: accumulatedThinking } : {}),
        webSearchUsed,
        sources: collectedSources,
        updatedAt: Date.now(),
      };
      const updatedHeader: Conversation = {
        ...convHeader,
        messageCount: historyForModel.length + 1,
        lastMessagePreview: accumulatedText.slice(0, 140),
        updatedAt: Date.now(),
      };
      setConversations((prev) => prev.map((c) => (c.id === convId ? updatedHeader : c)));
      await saveConversationHeader(user.uid, updatedHeader, isNewConv);
      await saveMessageDoc(user.uid, convId, finalAssistant, true);
    }
  };

  const handleSendMessage = async (text: string, attachments: AttachmentItem[]) => {
    const model = getModelById(selectedModelId);
    const provider = model?.provider || 'gemini';
    const now = Date.now();
    const isNewConv = !activeConversationId;
    const convId = activeConversationId || makeId('conv');

    const userMsg: ChatMessage = {
      id: makeId('msg'),
      ownerId: user?.uid,
      role: 'user',
      content: text.trim(),
      modelId: selectedModelId,
      provider,
      webSearchUsed: false,
      sources: [],
      attachments: attachments.map((a) => ({
        id: a.id,
        name: a.name,
        mimeType: a.mimeType,
        size: a.size,
      })),
      inlineAttachments: attachments,
      createdAt: now,
      updatedAt: now,
    };

    const prevMessages = messagesByConv[convId] || [];
    const nextHistory = [...prevMessages, userMsg];

    let convHeader: Conversation;
    if (isNewConv) {
      convHeader = {
        id: convId,
        ownerId: user?.uid,
        title: deriveConversationTitle(text || attachments[0]?.name || 'New Chat'),
        modelId: selectedModelId,
        provider,
        toolId: activeToolId,
        pinned: false,
        messageCount: nextHistory.length,
        lastMessagePreview: text.slice(0, 140),
        createdAt: now,
        updatedAt: now,
      };
      setActiveConversationId(convId);
      setConversations((prev) => [convHeader, ...prev]);
    } else {
      const existing = conversations.find((c) => c.id === convId)!;
      convHeader = {
        ...existing,
        modelId: selectedModelId,
        provider,
        messageCount: nextHistory.length,
        lastMessagePreview: text.slice(0, 140),
        updatedAt: now,
      };
      setConversations((prev) => [convHeader, ...prev.filter((c) => c.id !== convId)]);
    }

    setMessagesByConv((prev) => ({ ...prev, [convId]: nextHistory }));

    if (user && prefs.saveHistory) {
      await saveConversationHeader(user.uid, convHeader, isNewConv);
      await saveMessageDoc(user.uid, convId, userMsg, true);
    }

    await streamAssistantResponse(convId, nextHistory, selectedModelId, activeToolId, false, convHeader);
  };

  const handleStopStreaming = () => {
    streamAbortRef.current?.abort();
  };

  const handleRegenerateMessage = async (assistantMessageId: string) => {
    if (!activeConversationId || isStreaming) return;
    const convId = activeConversationId;
    const list = messagesByConv[convId] || [];
    const idx = list.findIndex((m) => m.id === assistantMessageId);
    if (idx <= 0) return;

    const historyBefore = list.slice(0, idx);
    const removed = list.slice(idx);
    setMessagesByConv((prev) => ({ ...prev, [convId]: historyBefore }));

    if (user && prefs.saveHistory) {
      for (const m of removed) {
        await deleteMessageDoc(user.uid, convId, m.id);
      }
    }

    const convHeader = conversations.find((c) => c.id === convId);
    if (convHeader) {
      await streamAssistantResponse(convId, historyBefore, selectedModelId, activeToolId, false, convHeader);
    }
  };

  const handleEditMessage = async (messageId: string, newContent: string) => {
    if (!activeConversationId || isStreaming || !newContent.trim()) return;
    const convId = activeConversationId;
    const list = messagesByConv[convId] || [];
    const idx = list.findIndex((m) => m.id === messageId);
    if (idx === -1) return;

    const updatedMsg: ChatMessage = {
      ...list[idx],
      content: newContent.trim(),
      updatedAt: Date.now(),
    };
    const truncated = [...list.slice(0, idx), updatedMsg];
    const removedAfter = list.slice(idx + 1);
    setMessagesByConv((prev) => ({ ...prev, [convId]: truncated }));

    if (user && prefs.saveHistory) {
      await saveMessageDoc(user.uid, convId, updatedMsg, false);
      for (const m of removedAfter) {
        await deleteMessageDoc(user.uid, convId, m.id);
      }
    }

    const convHeader = conversations.find((c) => c.id === convId);
    if (convHeader) {
      await streamAssistantResponse(convId, truncated, selectedModelId, activeToolId, false, convHeader);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!activeConversationId) return;
    const convId = activeConversationId;
    setMessagesByConv((prev) => ({
      ...prev,
      [convId]: (prev[convId] || []).filter((m) => m.id !== messageId),
    }));
    if (user && prefs.saveHistory) {
      await deleteMessageDoc(user.uid, convId, messageId);
    }
  };

  const handleEnhanceImagePrompt = async (params: {
    prompt: string;
    style: ImageStyle;
    aspectRatio: ImageAspectRatio;
  }): Promise<string> => {
    const token = await ensureSession();
    const res = await fetch('/api/images/enhance', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ ...params, language: prefs.language }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Prompt enhancement failed.');
    }
    return String(data.enhancedPrompt || params.prompt);
  };

  const handleGenerateImages = async (params: {
    prompt: string;
    style: ImageStyle;
    aspectRatio: ImageAspectRatio;
    quality: ImageQuality;
    count: number;
    modelId: string;
    referenceImageBase64?: string;
    referenceImageMimeType?: string;
  }) => {
    const token = await ensureSession();
    const res = await fetch('/api/images/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Image generation failed.');
    }

    const created: GalleryImage[] = (data.images || []).map((url: string) => ({
      id: makeId('img'),
      ownerId: user?.uid,
      prompt: params.prompt,
      style: params.style,
      aspectRatio: params.aspectRatio,
      quality: params.quality,
      modelId: data.modelId || params.modelId,
      imageDataUrl: url,
      createdAt: Date.now(),
    }));

    setGallery((prev) => [...created, ...prev]);

    if (user) {
      for (const item of created) {
        await saveGalleryImageDoc(user.uid, item);
      }
    }
  };

  const handleDeleteGalleryImage = async (id: string) => {
    setGallery((prev) => prev.filter((g) => g.id !== id));
    if (user) {
      await deleteGalleryImageDoc(user.uid, id);
    }
  };

  const handleDiscussImageInChat = (img: GalleryImage) => {
    const isSvg = img.imageDataUrl.startsWith('data:image/svg+xml');
    const base64 = img.imageDataUrl.includes(',')
      ? img.imageDataUrl.split(',')[1]
      : img.imageDataUrl;
    setActiveConversationId(null);
    setPendingAttachments([
      {
        id: makeId('att'),
        name: `generated-${img.style.toLowerCase()}.${isSvg ? 'svg' : 'png'}`,
        mimeType: isSvg ? 'image/svg+xml' : 'image/png',
        size: Math.round((base64.length * 3) / 4),
        ...(isSvg
          ? { extractedText: atob(base64) }
          : { base64Data: base64 }),
        previewUrl: img.imageDataUrl,
      },
    ]);
    setDraftText(
      prefs.language === 'ar'
        ? `حلّل هذه الصورة المولّدة واقترح تحسينات على الوصف: "${img.prompt}"`
        : `Analyze this generated image and suggest prompt refinements for: "${img.prompt}"`,
    );
    setActiveView('chat');
  };

  const handleTestProviderKey = async (provider: ProviderId, apiKey: string) => {
    const token = await ensureSession();
    const res = await fetch('/api/providers/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ provider, apiKey }),
    });
    const data = await res.json();
    return { ok: Boolean(data.ok), message: String(data.message || data.error || '') };
  };

  const handleSaveProviderKey = async (provider: ProviderId, apiKey: string) => {
    const token = await ensureSession();
    const res = await fetch('/api/providers/key', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ provider, apiKey }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Could not save API key.');
    }
    if (Array.isArray(data.providers)) {
      setProviderStatuses(data.providers);
    }
  };

  const handleRemoveProviderKey = async (provider: ProviderId) => {
    const token = await ensureSession();
    const res = await fetch(`/api/providers/key/${provider}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (Array.isArray(data.providers)) {
      setProviderStatuses(data.providers);
    }
  };

  const handleDeleteAccountAndData = async () => {
    if (!user) return;
    await deleteAllUserAccountData(user.uid);
    await handleSignOut();
  };

  const activeMessages = activeConversationId
    ? messagesByConv[activeConversationId] || []
    : [];

  const openApiKeySettings = () => {
    setSettingsTab('keys');
    setActiveView('settings');
  };

  const isDarkActive = document.documentElement.classList.contains('dark');

  return (
    <ErrorBoundary>
      <div
        className="flex h-screen w-screen overflow-hidden bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
        data-session-ready={sessionReady ? 'true' : 'false'}
      >
        <Sidebar
          t={t}
          activeView={activeView}
          onSelectView={(v) => setActiveView(v)}
          conversations={conversations}
          activeConversationId={activeConversationId}
          onSelectConversation={handleSelectConversation}
          onNewChat={handleNewChat}
          onTogglePinConversation={handleTogglePinConversation}
          onDeleteConversation={handleDeleteConversation}
          user={user}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <div className="flex-1 flex flex-col min-w-0 h-full">
          {/* Minimal Top Header */}
          <header className="h-14 shrink-0 px-4 sm:px-6 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/75 dark:bg-zinc-950/75 backdrop-blur-md flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                aria-label="Open navigation menu"
                className="md:hidden p-2 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <span className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {activeView === 'chat'
                  ? getModelById(selectedModelId)?.name || 'NOTHING AI'
                  : activeView === 'images'
                    ? t.navImages
                    : activeView === 'tools'
                      ? t.navTools
                      : t.navSettings}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Quick Language Switcher */}
              <div className="flex items-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900/70 p-0.5 text-xs">
                {(['ar', 'en', 'fr'] as Language[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => handleUpdatePrefs({ language: lang })}
                    aria-label={`Switch language to ${lang.toUpperCase()}`}
                    className={`px-2 py-1 rounded-md font-medium uppercase cursor-pointer transition-colors ${
                      prefs.language === lang
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>

              {/* Quick Light/Dark Toggle */}
              <button
                type="button"
                onClick={() =>
                  handleUpdatePrefs({ theme: isDarkActive ? 'light' : 'dark' })
                }
                aria-label="Toggle color theme"
                className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
              >
                {isDarkActive ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </header>

          {authError && (
            <div className="px-4 py-2 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
              <span>{authError}</span>
              <button
                type="button"
                onClick={() => setAuthError(null)}
                className="underline cursor-pointer"
              >
                {t.cancel}
              </button>
            </div>
          )}

          {/* Main Workspace Content */}
          <main className="flex-1 min-h-0 overflow-hidden">
            {activeView === 'chat' && (
              <ChatView
                t={t}
                language={prefs.language}
                messages={activeMessages}
                selectedModelId={selectedModelId}
                onSelectModel={(id) => setSelectedModelId(id)}
                providerStatuses={providerStatuses}
                activeToolId={activeToolId}
                onClearTool={() => setActiveToolId('general')}
                webSearchMode={webSearchMode}
                onChangeWebSearchMode={setWebSearchMode}
                thinkingMode={thinkingMode}
                onChangeThinkingMode={setThinkingMode}
                isStreaming={isStreaming}
                isWaitingFirstToken={isWaitingFirstToken}
                onSendMessage={handleSendMessage}
                onStopStreaming={handleStopStreaming}
                onRegenerateMessage={handleRegenerateMessage}
                onEditMessage={handleEditMessage}
                onDeleteMessage={handleDeleteMessage}
                onParseAttachment={handleParseAttachment}
                onOpenApiKeySettings={openApiKeySettings}
                pendingAttachments={pendingAttachments}
                onSetPendingAttachments={setPendingAttachments}
                draftText={draftText}
                onChangeDraftText={setDraftText}
              />
            )}

            {activeView === 'images' && (
              <ImageStudioView
                t={t}
                gallery={gallery}
                providerStatuses={providerStatuses}
                defaultStyle={prefs.defaultImageStyle}
                defaultRatio={prefs.defaultImageRatio}
                onEnhancePrompt={handleEnhanceImagePrompt}
                onGenerateImages={handleGenerateImages}
                onDeleteImage={handleDeleteGalleryImage}
                onDiscussImageInChat={handleDiscussImageInChat}
                onOpenApiKeySettings={openApiKeySettings}
              />
            )}

            {activeView === 'tools' && (
              <ToolsView
                t={t}
                language={prefs.language}
                onLaunchTool={(toolId, starterPrompt) => {
                  setActiveConversationId(null);
                  setActiveToolId(toolId);
                  setDraftText(starterPrompt);
                  setActiveView('chat');
                }}
              />
            )}

            {activeView === 'settings' && (
              <SettingsView
                t={t}
                initialTab={settingsTab}
                prefs={prefs}
                onUpdatePrefs={handleUpdatePrefs}
                providerStatuses={providerStatuses}
                onTestProviderKey={handleTestProviderKey}
                onSaveProviderKey={handleSaveProviderKey}
                onRemoveProviderKey={handleRemoveProviderKey}
                onClearAllConversations={handleClearAllConversations}
                user={user}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                onDeleteAccountAndData={handleDeleteAccountAndData}
              />
            )}
          </main>
        </div>
      </div>
    </ErrorBoundary>
  );
}
