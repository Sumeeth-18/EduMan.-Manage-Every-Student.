'use client';

import React from 'react';

interface EduManLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const EduManLogo: React.FC<EduManLogoProps> = ({ size = 'md', className = '' }) => {
  const dims =
    size === 'sm'
      ? 'h-9 w-9 p-1'
      : size === 'lg'
        ? 'h-20 w-20 p-2'
        : 'h-12 w-12 p-1.5';

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-white dark:border-neutral-700 ${dims} ${className}`}
    >
      <img
        src="/brand/EduMan-Official-Logo.png"
        alt="EduMan. — Manage Every Student official logo"
        referrerPolicy="no-referrer"
        className="h-full w-full object-contain"
      />
    </div>
  );
};
