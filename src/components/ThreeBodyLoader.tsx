import React from 'react';

interface ThreeBodyLoaderProps {
  label?: string;
  size?: 'sm' | 'md';
}

export const ThreeBodyLoader: React.FC<ThreeBodyLoaderProps> = ({ label, size = 'md' }) => {
  return (
    <div className="flex items-center gap-3 py-1" role="status" aria-live="polite">
      {/* From Uiverse.io by dovatgabriel */}
      <div
        className={`three-body ${size === 'sm' ? 'three-body--sm' : ''}`}
        aria-hidden="true"
      >
        <div className="three-body__dot" />
        <div className="three-body__dot" />
        <div className="three-body__dot" />
      </div>
      {label && (
        <span className="text-sm text-zinc-500 dark:text-zinc-400">{label}</span>
      )}
    </div>
  );
};
