'use client';

import React from 'react';

interface EduManLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const EduManLogo: React.FC<EduManLogoProps> = ({ size = 'md', className = '' }) => {
  const dims =
    size === 'sm'
      ? 'h-[2.25rem] w-[2.25rem] p-[0.22em]'
      : size === 'lg'
        ? 'h-[4.5rem] w-[4.5rem] p-[0.45em]'
        : 'h-[3rem] w-[3rem] p-[0.3em]';

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-white dark:border-neutral-700 ${dims} ${className}`}
    >
      <img
        src="/brand/EduMan-Official-Logo.png"
        alt="EduMan. symbol"
        referrerPolicy="no-referrer"
        className="h-full w-full object-contain"
      />
    </div>
  );
};
