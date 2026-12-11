export type Language = 'ar' | 'en' | 'fr';

export type ThemeMode = 'light' | 'dark' | 'system';

export type WorkspaceView = 'chat' | 'images' | 'tools' | 'settings';

export type ProviderId = 'gemini' | 'openai' | 'anthropic' | 'openrouter' | 'huggingface';

export type WebSearchMode = 'off' | 'auto' | 'on';

export type ThinkingMode = 'auto' | 'on' | 'off';

export type ToolId =
  | 'general'
  | 'writing'
  | 'coding'
  | 'translator'
  | 'summarizer'
  | 'tutor'
  | 'math'
  | 'brainstorming';

export interface ModelDefinition {
  id: string;
  name: string;
  provider: ProviderId;
  upstreamModelId?: string;
  thinkingTier?: 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';
  category: 'chat' | 'image';
  badge?: Record<Language, string>;
  description: Record<Language, string>;
  supportsVision: boolean;
  supportsFiles: boolean;
  supportsWebSearch: boolean;
  supportsThinking?: boolean;
  supportsImageGen: boolean;
  supportsMultiImage?: boolean;
  supportsImageToImage?: boolean;
  includedOnServer?: boolean;
  requiresUserKey: boolean;
}

export interface SearchSource {
  title: string;
  url: string;
  domain: string;
  publishedDate?: string;
  snippet?: string;
  verified: boolean;
}

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  base64Data?: string;
  extractedText?: string;
  previewUrl?: string;
}

export interface MessageAttachmentMeta {
  id: string;
  name: string;
  mimeType: string;
  size: number;
}

export interface ChatMessage {
  id: string;
  ownerId?: string;
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  modelId: string;
  provider: ProviderId;
  webSearchUsed: boolean;
  sources: SearchSource[];
  attachments: MessageAttachmentMeta[];
  inlineAttachments?: AttachmentItem[];
  isError?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Conversation {
  id: string;
  ownerId?: string;
  title: string;
  modelId: string;
  provider: ProviderId;
  toolId: ToolId;
  pinned: boolean;
  messageCount: number;
  lastMessagePreview: string;
  createdAt: number;
  updatedAt: number;
}

export type ImageStyle =
  | 'Photorealistic'
  | 'Anime'
  | 'Cinematic'
  | '3D Render'
  | 'Digital Art'
  | 'Illustration'
  | 'Fantasy';

export type ImageAspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:4';

export type ImageQuality = 'standard' | 'hd';

export interface GalleryImage {
  id: string;
  ownerId?: string;
  prompt: string;
  style: ImageStyle;
  aspectRatio: ImageAspectRatio;
  quality: ImageQuality;
  modelId: string;
  imageDataUrl: string;
  createdAt: number;
}

export interface ProviderConnectionStatus {
  provider: ProviderId;
  label: string;
  connected: boolean;
  source: 'server' | 'vault' | 'none';
  maskedKey?: string;
  lastTestedAt?: number;
  statusMessage?: string;
}

export interface UserPreferences {
  language: Language;
  theme: ThemeMode;
  defaultModel: string;
  defaultSearchEnabled: boolean;
  defaultImageStyle: ImageStyle;
  defaultImageRatio: ImageAspectRatio;
  saveHistory: boolean;
}

export interface UserProfile extends UserPreferences {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  createdAt: number;
  updatedAt: number;
}
