import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Brain,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FileText,
  Paperclip,
  Pencil,
  RefreshCw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { Translations } from '../i18n/translations';
import { formatFileSize, sanitizeHttpUrl } from '../shared/logic';
import { AI_TOOLS, CHAT_MODELS, getModelById } from '../shared/models';
import type {
  AttachmentItem,
  ChatMessage,
  Language,
  ProviderConnectionStatus,
  ThinkingMode,
  ToolId,
  WebSearchMode,
} from '../shared/types';
import { BrandMark } from './BrandMark';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ThreeBodyLoader } from './ThreeBodyLoader';

interface ChatViewProps {
  t: Translations;
  language: Language;
  messages: ChatMessage[];
  selectedModelId: string;
  onSelectModel: (modelId: string) => void;
  providerStatuses: ProviderConnectionStatus[];
  activeToolId: ToolId;
  onClearTool: () => void;
  webSearchMode: WebSearchMode;
  onChangeWebSearchMode: (mode: WebSearchMode) => void;
  thinkingMode: ThinkingMode;
  onChangeThinkingMode: (mode: ThinkingMode) => void;
  isStreaming: boolean;
  isWaitingFirstToken: boolean;
  onSendMessage: (text: string, attachments: AttachmentItem[]) => void;
  onStopStreaming: () => void;
  onRegenerateMessage: (assistantMessageId: string) => void;
  onEditMessage: (messageId: string, newContent: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onParseAttachment: (file: File) => Promise<AttachmentItem>;
  onOpenApiKeySettings: () => void;
  pendingAttachments: AttachmentItem[];
  onSetPendingAttachments: React.Dispatch<React.SetStateAction<AttachmentItem[]>>;
  draftText: string;
  onChangeDraftText: (val: string) => void;
}

const ScopeIcon: React.FC<{ className?: string }> = ({ className = 'w-[18px] h-[18px]' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="2.2" />
    <line x1="12" y1="2" x2="12" y2="6" />
    <line x1="12" y1="18" x2="12" y2="22" />
    <line x1="2" y1="12" x2="6" y2="12" />
    <line x1="18" y1="12" x2="22" y2="12" />
  </svg>
);

export const ChatView: React.FC<ChatViewProps> = ({
  t,
  language,
  messages,
  selectedModelId,
  onSelectModel,
  providerStatuses,
  activeToolId,
  onClearTool,
  webSearchMode,
  onChangeWebSearchMode,
  thinkingMode,
  onChangeThinkingMode,
  isStreaming,
  isWaitingFirstToken,
  onSendMessage,
  onStopStreaming,
  onRegenerateMessage,
  onEditMessage,
  onDeleteMessage,
  onParseAttachment,
  onOpenApiKeySettings,
  pendingAttachments,
  onSetPendingAttachments,
  draftText,
  onChangeDraftText,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [expandedThinkingIds, setExpandedThinkingIds] = useState<Record<string, boolean>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isWaitingFirstToken, isStreaming]);

  useEffect(() => {
    const handleClickOutside = (ev: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(ev.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeModel = getModelById(selectedModelId) || CHAT_MODELS[0];
  const activeTool = AI_TOOLS.find((tool) => tool.id === activeToolId);

  const isModelConnected = (modelId: string) => {
    const model = getModelById(modelId);
    if (!model) return false;
    const status = providerStatuses.find((s) => s.provider === model.provider);
    if (!model.requiresUserKey && status?.connected) return true;
    return status?.source === 'vault';
  };

  const currentConnected = isModelConnected(activeModel.id);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setAttachmentError(null);
    setUploadingFiles(true);
    try {
      const parsedItems: AttachmentItem[] = [];
      for (const file of files.slice(0, 5)) {
        const parsed = await onParseAttachment(file);
        parsedItems.push(parsed);
      }
      onSetPendingAttachments((prev) => [...prev, ...parsedItems].slice(0, 6));
    } catch (err) {
      setAttachmentError(err instanceof Error ? err.message : 'Could not attach file.');
    } finally {
      setUploadingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isStreaming || uploadingFiles) return;
    if (!draftText.trim() && pendingAttachments.length === 0) return;
    onSendMessage(draftText, pendingAttachments);
    onChangeDraftText('');
    onSetPendingAttachments([]);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const toggleWebSearch = () => {
    onChangeWebSearchMode(webSearchMode === 'off' ? 'on' : 'off');
  };

  const toggleThinking = () => {
    const currentlyActive =
      thinkingMode === 'on' || (thinkingMode === 'auto' && Boolean(activeModel.supportsThinking));
    onChangeThinkingMode(currentlyActive ? 'off' : 'on');
  };

  const isSearchActive = webSearchMode !== 'off';
  const isThinkingActive =
    thinkingMode === 'on' || (thinkingMode === 'auto' && Boolean(activeModel.supportsThinking));

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore
    }
  };

  const renderComposer = (centered: boolean) => (
    <form
      onSubmit={handleSubmit}
      className={`w-full ${centered ? 'max-w-3xl mx-auto' : 'max-w-4xl mx-auto'}`}
    >
      {!currentConnected && (
        <div className="mb-2.5 flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
          <span>
            {activeModel.name}: {t.modelRequiresKey}
          </span>
          <button
            type="button"
            onClick={onOpenApiKeySettings}
            className="font-medium underline underline-offset-2 hover:opacity-80 cursor-pointer shrink-0"
          >
            {t.configureKey}
          </button>
        </div>
      )}

      {attachmentError && (
        <div className="mb-2 flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
          <span>{attachmentError}</span>
          <button
            type="button"
            onClick={() => setAttachmentError(null)}
            aria-label="Dismiss attachment error"
            className="cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md shadow-xs focus-within:border-[#5D3FD3] dark:focus-within:border-violet-500 transition-colors">
        {/* Pending Attachments Preview */}
        {pendingAttachments.length > 0 && (
          <div className="flex flex-wrap gap-2 px-3.5 pt-3">
            {pendingAttachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-2 ps-2 pe-1.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs"
              >
                {att.previewUrl && att.mimeType.startsWith('image/') ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="w-6 h-6 rounded object-cover"
                  />
                ) : (
                  <FileText className="w-4 h-4 text-[#5D3FD3] dark:text-violet-400 shrink-0" />
                )}
                <span className="max-w-[140px] truncate text-zinc-800 dark:text-zinc-200">
                  {att.name}
                </span>
                <span className="text-zinc-400 tabular-nums">{formatFileSize(att.size)}</span>
                <button
                  type="button"
                  onClick={() =>
                    onSetPendingAttachments((prev) => prev.filter((x) => x.id !== att.id))
                  }
                  aria-label={`Remove ${att.name}`}
                  className="p-0.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-500 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          rows={centered ? 3 : 2}
          value={draftText}
          onChange={(e) => onChangeDraftText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t.composerPlaceholder}
          aria-label={t.composerPlaceholder}
          className="w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none max-h-48"
        />

        {/* Borderless Icon-Only Action Toolbar */}
        <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
          <div className="flex items-center gap-1">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.pdf,.docx,.txt,.md,.csv,.json,.ts,.tsx,.js,.jsx,.py,.html,.css"
              onChange={handleFileChange}
              className="hidden"
            />

            {/* Attach Files — Pure Borderless Shape Only */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingFiles}
              aria-label={t.attachFiles}
              title={t.attachFiles}
              className="p-2 rounded-full text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer"
            >
              <Paperclip className="w-[18px] h-[18px]" />
            </button>

            {/* Web Search — Pure Borderless Custom SVG Scope Only */}
            <button
              type="button"
              onClick={toggleWebSearch}
              aria-label={`${t.webSearch}: ${isSearchActive ? t.webSearchOn : t.webSearchOff}`}
              aria-pressed={isSearchActive}
              title={`${t.webSearch} (${isSearchActive ? t.webSearchOn : t.webSearchOff})`}
              className={`relative p-2 rounded-full transition-colors cursor-pointer ${
                isSearchActive
                  ? 'text-[#5D3FD3] dark:text-violet-400 hover:bg-[#5D3FD3]/10 dark:hover:bg-violet-500/15'
                  : 'text-zinc-400 dark:text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70'
              }`}
            >
              <ScopeIcon className="w-[18px] h-[18px]" />
              {isSearchActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 end-1.5 w-1.5 h-1.5 rounded-full bg-[#5D3FD3] dark:bg-violet-400"
                />
              )}
            </button>

            {/* Deep Thinking — Pure Borderless Icon Only */}
            <button
              type="button"
              onClick={toggleThinking}
              aria-label={`${t.thinkingToggleLabel}: ${isThinkingActive ? t.webSearchOn : t.webSearchOff}`}
              aria-pressed={isThinkingActive}
              title={`${t.thinkingToggleLabel} (${isThinkingActive ? t.webSearchOn : t.webSearchOff})`}
              className={`relative p-2 rounded-full transition-colors cursor-pointer ${
                isThinkingActive
                  ? 'text-[#5D3FD3] dark:text-violet-400 hover:bg-[#5D3FD3]/10 dark:hover:bg-violet-500/15'
                  : 'text-zinc-400 dark:text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70'
              }`}
            >
              <Brain className="w-[18px] h-[18px]" />
              {isThinkingActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 end-1.5 w-1.5 h-1.5 rounded-full bg-[#5D3FD3] dark:bg-violet-400"
                />
              )}
            </button>

            {/* Differentiated Model Popover Trigger */}
            <div className="relative" ref={modelMenuRef}>
              <button
                type="button"
                onClick={() => setModelMenuOpen((prev) => !prev)}
                aria-label="Select AI model"
                aria-expanded={modelMenuOpen}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    currentConnected ? 'bg-emerald-500' : 'bg-zinc-400'
                  }`}
                />
                <span className="truncate max-w-[140px] sm:max-w-[180px]">{activeModel.name}</span>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
              </button>

              {modelMenuOpen && (
                <div
                  role="listbox"
                  className={`absolute ${
                    centered ? 'top-full mt-2' : 'bottom-full mb-2'
                  } start-0 z-50 w-72 sm:w-80 max-h-80 overflow-y-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl p-1.5 space-y-1`}
                >
                  {CHAT_MODELS.map((m) => {
                    const selected = m.id === selectedModelId;
                    const connected = isModelConnected(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          onSelectModel(m.id);
                          setModelMenuOpen(false);
                        }}
                        className={`w-full text-start px-3 py-2.5 rounded-xl transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#5D3FD3]/10 dark:bg-violet-500/15'
                            : 'hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                connected ? 'bg-emerald-500' : 'bg-zinc-400'
                              }`}
                            />
                            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                              {m.name}
                            </span>
                          </div>
                          {m.badge && (
                            <span className="text-[10px] font-medium text-[#5D3FD3] dark:text-violet-300 shrink-0">
                              {m.badge[language]}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-2">
                          {m.description[language]}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isStreaming ? (
              <button
                type="button"
                onClick={onStopStreaming}
                aria-label={t.stop}
                title={t.stop}
                className="p-2 rounded-full bg-red-600 text-white hover:bg-red-700 transition-colors cursor-pointer"
              >
                <Square className="w-4 h-4 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={uploadingFiles || (!draftText.trim() && pendingAttachments.length === 0)}
                aria-label={t.send}
                title={t.send}
                className="p-2 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:opacity-90 disabled:opacity-35 transition-opacity cursor-pointer"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </form>
  );

  return (
    <div className="flex flex-col h-full">
      {/* Sub-header context bar when active tool */}
      {activeTool && (
        <div className="px-4 sm:px-8 py-2.5 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-zinc-900/50 flex items-center justify-between gap-3">
          <div className="text-xs text-zinc-600 dark:text-zinc-300 flex items-center gap-2">
            <span className="font-semibold text-[#5D3FD3] dark:text-violet-400">
              {t.activeToolLabel}:
            </span>
            <span>{activeTool.title[language]}</span>
          </div>
          <button
            type="button"
            onClick={onClearTool}
            className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 underline underline-offset-2 cursor-pointer"
          >
            {t.exitTool}
          </button>
        </div>
      )}

      {messages.length === 0 ? (
        /* Centered Empty State */
        <div className="flex-1 overflow-y-auto flex flex-col items-center justify-center px-4 sm:px-8 py-8">
          <div className="w-full max-w-3xl space-y-6">
            <div className="text-center space-y-2.5">
              <div className="inline-flex items-center justify-center mb-1">
                <BrandMark size={42} />
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-zinc-950 dark:text-white text-balance">
                {activeTool ? activeTool.title[language] : t.heroTitle}
              </h1>
              <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400 max-w-xl mx-auto">
                {activeTool ? activeTool.subtitle[language] : t.heroSubtitle}
              </p>
            </div>

            {renderComposer(true)}

            {/* Starter Prompt Suggestions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              {t.suggestions.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onChangeDraftText(item.prompt)}
                  className="text-start p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/60 hover:border-[#5D3FD3]/60 dark:hover:border-violet-500/60 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
                    {item.title}
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2">
                    {item.prompt}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Active Message Thread */
        <>
          <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
            <div className="max-w-4xl mx-auto space-y-6">
              {messages.map((msg, msgIndex) => {
                const isUser = msg.role === 'user';
                const isEditing = editingId === msg.id;
                const isLastAssistantStreaming =
                  !isUser && isStreaming && msgIndex === messages.length - 1;
                const isThinkingOpen =
                  expandedThinkingIds[msg.id] ?? (isLastAssistantStreaming && !msg.content);

                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="pt-1 shrink-0">
                        <BrandMark size={26} />
                      </div>
                    )}

                    <div
                      className={`min-w-0 ${
                        isUser
                          ? 'max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 bg-zinc-900 text-white dark:bg-zinc-800 dark:text-zinc-50'
                          : 'flex-1 max-w-full'
                      }`}
                    >
                      {/* Unboxed Metadata Header for Assistant */}
                      {!isUser && (
                        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 mb-1.5">
                          <span className="font-medium text-zinc-700 dark:text-zinc-300">
                            {getModelById(msg.modelId)?.name || msg.modelId}
                          </span>
                          {msg.webSearchUsed && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-[#5D3FD3] dark:text-violet-400">
                                <ScopeIcon className="w-3 h-3" />
                                <span>{t.webSearch}</span>
                              </span>
                            </>
                          )}
                          {msg.thinking && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-[#5D3FD3] dark:text-violet-400">
                                <Brain className="w-3 h-3" />
                                <span>{t.thinkingToggleLabel}</span>
                              </span>
                            </>
                          )}
                        </div>
                      )}

                      {/* Attached Files on User Message */}
                      {isUser && (msg.inlineAttachments?.length || msg.attachments.length) > 0 && (
                        <div className="flex flex-wrap gap-2 mb-2">
                          {(msg.inlineAttachments || msg.attachments).map((att: any) => (
                            <div
                              key={att.id}
                              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 text-xs"
                            >
                              {att.previewUrl && att.mimeType?.startsWith('image/') ? (
                                <img
                                  src={att.previewUrl}
                                  alt={att.name}
                                  className="w-8 h-8 rounded object-cover"
                                />
                              ) : (
                                <FileText className="w-3.5 h-3.5" />
                              )}
                              <span className="max-w-[160px] truncate">{att.name}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Thinking Process Block */}
                      {!isUser && msg.thinking && (
                        <div className="mb-3 rounded-xl border border-[#5D3FD3]/25 dark:border-violet-500/25 bg-[#5D3FD3]/5 dark:bg-violet-500/5 overflow-hidden">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedThinkingIds((prev) => ({
                                ...prev,
                                [msg.id]: !isThinkingOpen,
                              }))
                            }
                            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-[#5D3FD3] dark:text-violet-300 hover:bg-[#5D3FD3]/10 dark:hover:bg-violet-500/10 transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <Brain className="w-3.5 h-3.5" />
                              <span>{t.thinkingProcess}</span>
                            </span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform ${
                                isThinkingOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                          {isThinkingOpen && (
                            <div className="px-3 pb-3 pt-1 text-xs text-zinc-600 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed border-t border-[#5D3FD3]/15 dark:border-violet-500/15 max-h-64 overflow-y-auto">
                              {msg.thinking}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Message Content or Inline Editor */}
                      {isEditing ? (
                        <div className="space-y-2 min-w-[260px]">
                          <textarea
                            rows={3}
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            className="w-full p-2.5 rounded-xl bg-white/10 border border-white/20 text-sm text-white focus:outline-none"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2.5 py-1 rounded-lg text-xs text-zinc-300 hover:bg-white/10 cursor-pointer"
                            >
                              {t.cancel}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onEditMessage(msg.id, editingText);
                                setEditingId(null);
                              }}
                              className="px-3 py-1 rounded-lg text-xs bg-white text-zinc-950 font-medium hover:opacity-90 cursor-pointer"
                            >
                              {t.saveAndResend}
                            </button>
                          </div>
                        </div>
                      ) : isUser ? (
                        <div className="text-[15px] whitespace-pre-wrap leading-relaxed">
                          {msg.content}
                        </div>
                      ) : msg.isError ? (
                        <div className="p-3.5 rounded-xl border border-red-300 dark:border-red-800/80 bg-red-50/80 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
                          {msg.content}
                        </div>
                      ) : (
                        <>
                          {msg.content && (
                            <MarkdownRenderer
                              content={msg.content}
                              copyLabel={t.copy}
                              copiedLabel={t.copied}
                            />
                          )}
                          {/* Uiverse three-body loader shown both while waiting AND while streaming */}
                          {isLastAssistantStreaming && (
                            <div className={msg.content || msg.thinking ? 'mt-3' : ''}>
                              <ThreeBodyLoader
                                size={msg.content || msg.thinking ? 'sm' : 'md'}
                                label={
                                  isWaitingFirstToken && !msg.thinking
                                    ? t.thinkingLabel
                                    : t.streamingLabel
                                }
                              />
                            </div>
                          )}
                        </>
                      )}

                      {/* Web Search Sources */}
                      {!isUser && msg.sources && msg.sources.length > 0 && (
                        <div className="mt-4 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
                          <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 mb-2 flex items-center gap-1.5">
                            <ScopeIcon className="w-3.5 h-3.5 text-[#5D3FD3] dark:text-violet-400" />
                            <span>{t.sourcesTitle}</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {msg.sources.map((src, i) => {
                              const safeUrl = sanitizeHttpUrl(src.url);
                              if (!safeUrl) return null;
                              return (
                                <a
                                  key={`${src.url}-${i}`}
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-start justify-between gap-2 p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-[#5D3FD3]/60 dark:hover:border-violet-500/60 bg-white/60 dark:bg-zinc-900/50 transition-colors"
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                                      {src.title}
                                    </div>
                                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                                      <span className="truncate">{src.domain}</span>
                                      {src.publishedDate && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span>{src.publishedDate}</span>
                                        </>
                                      )}
                                      <span aria-hidden="true">·</span>
                                      <span
                                        className={
                                          src.verified
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : 'text-amber-600 dark:text-amber-400'
                                        }
                                      >
                                        {src.verified ? t.verifiedSource : t.unverifiedSource}
                                      </span>
                                    </div>
                                  </div>
                                  <ExternalLink className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
                                </a>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Message Action Row */}
                      {!isEditing && !isLastAssistantStreaming && (msg.content || msg.isError) && (
                        <div
                          className={`mt-2 flex items-center gap-2 text-xs ${
                            isUser
                              ? 'justify-end text-zinc-300'
                              : 'justify-start text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(msg.id, msg.content)}
                            aria-label={t.copy}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer"
                          >
                            {copiedId === msg.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedId === msg.id ? t.copied : t.copy}</span>
                          </button>

                          {isUser ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(msg.id);
                                setEditingText(msg.content);
                              }}
                              aria-label={t.edit}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-white/10 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>{t.edit}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onRegenerateMessage(msg.id)}
                              disabled={isStreaming}
                              aria-label={t.regenerate}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-zinc-200/70 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>{t.regenerate}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onDeleteMessage(msg.id)}
                            aria-label={t.deleteMessage}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:text-red-500 hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              <div ref={bottomRef} />
            </div>
          </div>

          <div className="px-4 sm:px-8 pb-4 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70 bg-white/60 dark:bg-zinc-950/60 backdrop-blur-md">
            {renderComposer(false)}
          </div>
        </>
      )}
    </div>
  );
};
