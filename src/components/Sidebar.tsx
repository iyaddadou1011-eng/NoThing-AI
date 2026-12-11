import React, { useMemo, useState } from 'react';
import {
  Image as ImageIcon,
  LogIn,
  LogOut,
  MessageSquarePlus,
  MessagesSquare,
  Pin,
  Search,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Translations } from '../i18n/translations';
import type { Conversation, WorkspaceView } from '../shared/types';
import { BrandMark } from './BrandMark';

interface SidebarProps {
  t: Translations;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onTogglePinConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  t,
  activeView,
  onSelectView,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onTogglePinConversation,
  onDeleteConversation,
  user,
  onSignIn,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.lastMessagePreview.toLowerCase().includes(q),
    );
  }, [conversations, searchQuery]);

  const pinned = filtered.filter((c) => c.pinned);
  const recent = filtered.filter((c) => !c.pinned);

  const navItems: { id: WorkspaceView; label: string; icon: React.ReactNode }[] = [
    { id: 'chat', label: t.navChat, icon: <MessagesSquare className="w-4 h-4" /> },
    { id: 'images', label: t.navImages, icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'tools', label: t.navTools, icon: <Sparkles className="w-4 h-4" /> },
    { id: 'settings', label: t.navSettings, icon: <Settings className="w-4 h-4" /> },
  ];

  const renderConvItem = (conv: Conversation) => {
    const isActive = activeView === 'chat' && conv.id === activeConversationId;
    return (
      <div
        key={conv.id}
        className={`group flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg text-sm transition-colors ${
          isActive
            ? 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 font-medium'
            : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/60'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            onSelectConversation(conv.id);
            onCloseMobile();
          }}
          className="flex-1 text-start truncate cursor-pointer py-0.5"
        >
          {conv.title}
        </button>
        <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity shrink-0">
          <button
            type="button"
            onClick={() => onTogglePinConversation(conv.id)}
            aria-label={`${t.pinConversation} ${conv.title}`}
            className={`p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer ${
              conv.pinned ? 'text-[#5D3FD3] dark:text-violet-400' : 'text-zinc-400'
            }`}
          >
            <Pin className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteConversation(conv.id)}
            aria-label={`${t.deleteConversation} ${conv.title}`}
            className="p-1 rounded text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  const sidebarContent = (
    <aside
      className="flex flex-col h-full w-[276px] bg-white/85 dark:bg-zinc-950/90 backdrop-blur-md border-e border-zinc-200 dark:border-zinc-800/90 select-none"
      aria-label="Sidebar navigation"
    >
      {/* Brand + New Chat */}
      <div className="p-4 flex items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandMark size={28} className="shrink-0" />
          <span className="font-display font-bold text-base tracking-tight text-zinc-950 dark:text-white whitespace-nowrap">
            NOTHING AI
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="md:hidden p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3 space-y-2.5">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
        >
          <MessageSquarePlus className="w-4 h-4 shrink-0" />
          <span className="whitespace-nowrap">{t.newChat}</span>
        </button>

        {/* Primary Sections */}
        <nav className="grid grid-cols-1 gap-1 pt-1">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectView(item.id);
                  onCloseMobile();
                }}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#5D3FD3]/10 text-[#5D3FD3] dark:bg-violet-500/15 dark:text-violet-300 font-medium'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-950 dark:hover:text-zinc-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* History Search */}
      <div className="px-3 pb-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchHistory}
            aria-label={t.searchHistory}
            className="w-full ps-8 pe-3 py-1.5 text-xs rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-[#5D3FD3]"
          />
        </div>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto px-3 py-1 space-y-4">
        {pinned.length > 0 && (
          <div>
            <div className="px-2 pb-1 text-[11px] font-medium text-zinc-400">
              {t.pinnedChats}
            </div>
            <div className="space-y-0.5">{pinned.map(renderConvItem)}</div>
          </div>
        )}

        <div>
          <div className="px-2 pb-1 text-[11px] font-medium text-zinc-400">
            {t.recentChats}
          </div>
          {recent.length === 0 && pinned.length === 0 ? (
            <p className="px-2 py-3 text-xs text-zinc-400">{t.noChatsYet}</p>
          ) : (
            <div className="space-y-0.5">{recent.map(renderConvItem)}</div>
          )}
        </div>
      </div>

      {/* Account Footer */}
      <div className="p-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
        {user ? (
          <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-zinc-100/70 dark:bg-zinc-900/70">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'User'}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full object-cover shrink-0"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-[#5D3FD3] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                  {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {user.displayName || 'NOTHING User'}
                </div>
                <div className="text-[11px] text-zinc-500 truncate">{user.email}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              aria-label={t.signOut}
              title={t.signOut}
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onSignIn}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{t.signInGoogle}</span>
            </button>
            <div className="text-center text-[11px] text-zinc-400">{t.guestMode}</div>
          </div>
        )}
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden md:block h-full shrink-0">{sidebarContent}</div>

      {/* Mobile slide-over */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
