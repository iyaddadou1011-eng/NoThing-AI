import React from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ size = 28, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="32"
        height="32"
        rx="9"
        className="stroke-zinc-900 dark:stroke-zinc-100"
        strokeWidth="2"
      />
      <circle
        cx="18"
        cy="18"
        r="8.5"
        className="stroke-zinc-900 dark:stroke-zinc-100"
        strokeWidth="2"
        strokeDasharray="40 14"
        strokeLinecap="round"
      />
      <circle cx="18" cy="18" r="2.75" fill="#5D3FD3" />
    </svg>
  );
};
