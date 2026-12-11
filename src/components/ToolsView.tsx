import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  Code2,
  FileSearch,
  Languages,
  Lightbulb,
  PenTool,
} from 'lucide-react';
import type { Translations } from '../i18n/translations';
import { AI_TOOLS } from '../shared/models';
import type { Language, ToolId } from '../shared/types';

interface ToolsViewProps {
  t: Translations;
  language: Language;
  onLaunchTool: (toolId: ToolId, starterPrompt: string) => void;
}

const TOOL_ICONS: Record<ToolId, React.ReactNode> = {
  general: <Lightbulb className="w-5 h-5" />,
  writing: <PenTool className="w-5 h-5" />,
  coding: <Code2 className="w-5 h-5" />,
  translator: <Languages className="w-5 h-5" />,
  summarizer: <FileSearch className="w-5 h-5" />,
  tutor: <BookOpen className="w-5 h-5" />,
  math: <Calculator className="w-5 h-5" />,
  brainstorming: <Lightbulb className="w-5 h-5" />,
};

export const ToolsView: React.FC<ToolsViewProps> = ({ t, language, onLaunchTool }) => {
  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-950 dark:text-white">
            {t.toolsTitle}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {t.toolsSubtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {AI_TOOLS.map((tool) => (
            <div
              key={tool.id}
              className="p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/70 backdrop-blur-md flex flex-col justify-between gap-4 hover:border-[#5D3FD3]/60 dark:hover:border-violet-500/60 transition-colors"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-xl bg-[#5D3FD3]/10 dark:bg-violet-500/15 text-[#5D3FD3] dark:text-violet-400 flex items-center justify-center">
                  {TOOL_ICONS[tool.id]}
                </div>
                <div>
                  <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-white">
                    {tool.title[language]}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                    {tool.subtitle[language]}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onLaunchTool(tool.id, tool.starterPrompt[language])}
                className="inline-flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-950 hover:text-white dark:hover:bg-white dark:hover:text-zinc-950 text-xs font-medium text-zinc-900 dark:text-zinc-100 transition-colors cursor-pointer"
              >
                <span>{t.launchTool}</span>
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
