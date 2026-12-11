import React, { useRef, useState } from 'react';
import {
  Download,
  Image as ImageIcon,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Translations } from '../i18n/translations';
import { IMAGE_MODELS, IMAGE_STYLES, getModelById } from '../shared/models';
import type {
  GalleryImage,
  ImageAspectRatio,
  ImageQuality,
  ImageStyle,
  ProviderConnectionStatus,
} from '../shared/types';
import { ThreeBodyLoader } from './ThreeBodyLoader';

interface ImageStudioViewProps {
  t: Translations;
  gallery: GalleryImage[];
  providerStatuses: ProviderConnectionStatus[];
  defaultStyle: ImageStyle;
  defaultRatio: ImageAspectRatio;
  onEnhancePrompt: (params: {
    prompt: string;
    style: ImageStyle;
    aspectRatio: ImageAspectRatio;
  }) => Promise<string>;
  onGenerateImages: (params: {
    prompt: string;
    style: ImageStyle;
    aspectRatio: ImageAspectRatio;
    quality: ImageQuality;
    count: number;
    modelId: string;
    referenceImageBase64?: string;
    referenceImageMimeType?: string;
  }) => Promise<void>;
  onDeleteImage: (id: string) => void;
  onDiscussImageInChat: (img: GalleryImage) => void;
  onOpenApiKeySettings: () => void;
}

const ASPECT_RATIOS: ImageAspectRatio[] = ['1:1', '16:9', '9:16', '4:3', '3:4'];

export const ImageStudioView: React.FC<ImageStudioViewProps> = ({
  t,
  gallery,
  providerStatuses,
  defaultStyle,
  defaultRatio,
  onEnhancePrompt,
  onGenerateImages,
  onDeleteImage,
  onDiscussImageInChat,
  onOpenApiKeySettings,
}) => {
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState<ImageStyle>(defaultStyle);
  const [aspectRatio, setAspectRatio] = useState<ImageAspectRatio>(defaultRatio);
  const [quality, setQuality] = useState<ImageQuality>('standard');
  const [count, setCount] = useState<number>(1);
  const [modelId, setModelId] = useState<string>(IMAGE_MODELS[0].id);
  const [refImage, setRefImage] = useState<{ base64: string; mimeType: string; preview: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refInput = useRef<HTMLInputElement>(null);

  const selectedModel = getModelById(modelId) || IMAGE_MODELS[0];
  const isSelectedModelReady = (() => {
    const status = providerStatuses.find((p) => p.provider === selectedModel.provider);
    if (!selectedModel.requiresUserKey && status?.connected) return true;
    return status?.source === 'vault';
  })();

  const handleRefUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      setRefImage({ base64, mimeType: file.type || 'image/png', preview: dataUrl });
    };
    reader.readAsDataURL(file);
  };

  const handleEnhance = async () => {
    if (!prompt.trim() || enhancing || loading) return;
    setError(null);
    setEnhancing(true);
    try {
      const enhanced = await onEnhancePrompt({ prompt, style, aspectRatio });
      if (enhanced) setPrompt(enhanced);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prompt enhancement failed.');
    } finally {
      setEnhancing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    setError(null);
    setLoading(true);
    try {
      await onGenerateImages({
        prompt,
        style,
        aspectRatio,
        quality,
        count: selectedModel.supportsMultiImage ? count : 1,
        modelId,
        referenceImageBase64: refImage?.base64,
        referenceImageMimeType: refImage?.mimeType,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image generation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = (img: GalleryImage) => {
    const isSvg = img.imageDataUrl.startsWith('data:image/svg+xml');
    const a = document.createElement('a');
    a.href = img.imageDataUrl;
    a.download = `nothing-ai-${img.id}.${isSvg ? 'svg' : 'png'}`;
    a.click();
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-6xl mx-auto space-y-8">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-950 dark:text-white">
            {t.imageStudioTitle}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {t.imageStudioSubtitle}
          </p>
        </div>

        {selectedModel.requiresUserKey && !isSelectedModelReady ? (
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 text-sm text-amber-900 dark:text-amber-200">
            <span>{t.imageKeyNotice}</span>
            <button
              type="button"
              onClick={onOpenApiKeySettings}
              className="px-4 py-2 rounded-xl bg-amber-900 text-white dark:bg-amber-400 dark:text-zinc-950 text-xs font-medium hover:opacity-90 cursor-pointer whitespace-nowrap"
            >
              {t.configureKey}
            </button>
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl border border-[#5D3FD3]/25 bg-[#5D3FD3]/5 dark:bg-violet-500/10 text-xs text-zinc-700 dark:text-zinc-300">
            {t.vectorBuiltInNotice}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/70 backdrop-blur-md space-y-5"
        >
          <div className="space-y-2">
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={t.imagePromptPlaceholder}
              aria-label={t.imagePromptPlaceholder}
              className="w-full p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-[#5D3FD3]"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleEnhance}
                disabled={!prompt.trim() || enhancing || loading}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5D3FD3] dark:text-violet-400 hover:opacity-80 disabled:opacity-40 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{enhancing ? t.enhancingPrompt : t.enhancePromptBtn}</span>
              </button>
            </div>
          </div>

          {/* Artistic Style Buttons */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              {t.imageStyleLabel}
            </label>
            <div className="flex flex-wrap gap-2">
              {IMAGE_STYLES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStyle(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    style === st
                      ? 'bg-[#5D3FD3] text-white border-[#5D3FD3]'
                      : 'bg-zinc-50 dark:bg-zinc-800/70 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-zinc-400'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Model, Aspect Ratio, Quality, Count, Reference */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                {t.imageModelLabel}
              </label>
              <select
                value={modelId}
                onChange={(e) => setModelId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100"
              >
                {IMAGE_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                {t.imageRatioLabel}
              </label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as ImageAspectRatio)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100"
              >
                {ASPECT_RATIOS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                {t.imageQualityLabel}
              </label>
              <select
                value={quality}
                onChange={(e) => setQuality(e.target.value as ImageQuality)}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100"
              >
                <option value="standard">Standard</option>
                <option value="hd">HD / High</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                {t.imageCountLabel}
              </label>
              <select
                value={selectedModel.supportsMultiImage ? count : 1}
                disabled={!selectedModel.supportsMultiImage}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100 disabled:opacity-50"
              >
                <option value={1}>1</option>
                <option value={2}>2</option>
                <option value={3}>3</option>
                <option value={4}>4</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex items-center gap-3">
              {selectedModel.supportsImageToImage && (
                <>
                  <input
                    ref={refInput}
                    type="file"
                    accept="image/*"
                    onChange={handleRefUpload}
                    className="hidden"
                  />
                  {refImage ? (
                    <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs">
                      <img
                        src={refImage.preview}
                        alt="Reference"
                        className="w-6 h-6 rounded object-cover"
                      />
                      <span className="text-zinc-700 dark:text-zinc-300">{t.referenceImageLabel}</span>
                      <button
                        type="button"
                        onClick={() => setRefImage(null)}
                        aria-label={t.clearReference}
                        className="p-0.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => refInput.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{t.uploadReferenceImage}</span>
                    </button>
                  )}
                </>
              )}
            </div>

            <button
              type="submit"
              disabled={!prompt.trim() || loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-sm font-medium hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="w-4 h-4" />
              <span>{t.generateImageBtn}</span>
            </button>
          </div>

          {loading && <ThreeBodyLoader label={t.generatingImages} />}

          {error && (
            <div className="p-3 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
        </form>

        {/* Gallery */}
        <section className="space-y-4">
          <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-white">
            {t.galleryTitle}
          </h2>

          {gallery.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 text-center text-sm text-zinc-500 dark:text-zinc-400">
              {t.galleryEmpty}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {gallery.map((img) => (
                <article
                  key={img.id}
                  className="rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col"
                >
                  <div className="aspect-square bg-zinc-100 dark:bg-zinc-950 overflow-hidden flex items-center justify-center">
                    <img
                      src={img.imageDataUrl}
                      alt={img.prompt}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 mb-1.5">
                        <span>{img.style}</span>
                        <span aria-hidden="true">·</span>
                        <span>{img.aspectRatio}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getModelById(img.modelId)?.name || img.modelId}</span>
                      </div>
                      <p className="text-xs text-zinc-800 dark:text-zinc-200 line-clamp-2">
                        {img.prompt}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => handleDownload(img)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{t.downloadImage}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPrompt(img.prompt);
                          setStyle(img.style);
                          setAspectRatio(img.aspectRatio);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{t.reusePrompt}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDiscussImageInChat(img)}
                        aria-label={t.sendToChat}
                        className="p-1.5 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        title={t.sendToChat}
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteImage(img.id)}
                        aria-label={`${t.deleteImage} ${img.prompt}`}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-red-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer ms-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
