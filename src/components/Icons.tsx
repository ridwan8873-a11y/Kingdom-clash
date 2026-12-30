import React from 'react';
import { TroopType } from '../game/types';

export function GoldIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#7c2d12" />
      <circle cx="12" cy="12" r="8.2" fill="#f59e0b" />
      <circle cx="12" cy="12" r="5.6" fill="#fde047" />
      <path d="M12 7.5L13.5 10.6L16.8 11.1L14.4 13.4L15 16.7L12 15.1L9 16.7L9.6 13.4L7.2 11.1L10.5 10.6Z" fill="#b45309" />
    </svg>
  );
}

export function ElixirIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 2.5C12 2.5 5 10.2 5 15C5 18.87 8.13 22 12 22C15.87 22 19 18.87 19 15C19 10.2 12 2.5 12 2.5Z" fill="#581c87" />
      <path d="M12 5C12 5 6.8 11 6.8 15C6.8 17.87 9.13 20.2 12 20.2C14.87 20.2 17.2 17.87 17.2 15C17.2 11 12 5 12 5Z" fill="#d946ef" />
      <path d="M9.6 13.2C9.2 14.3 9.3 16.1 10.6 17.1" stroke="#fae8ff" strokeWidth="1.8" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function TrophyIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M6 4H18V9C18 12.3 15.3 15 12 15C8.7 15 6 12.3 6 9V4Z" fill="#f59e0b" stroke="#78350f" strokeWidth="1.5" />
      <path d="M6 6H3.5C3.5 9.2 4.8 11 6.5 11" fill="none" stroke="#fde047" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M18 6H20.5C20.5 9.2 19.2 11 17.5 11" fill="none" stroke="#fde047" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="10.5" y="14.5" width="3" height="4" fill="#d97706" />
      <rect x="7" y="18.2" width="10" height="2.8" rx="1" fill="#78350f" />
    </svg>
  );
}

export function BuilderIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="10.5" y="9" width="3.2" height="12" rx="1" fill="#92400e" stroke="#451a03" strokeWidth="1" />
      <path d="M5 5.5H17.5L19.5 8.5L17.5 10.5H5V5.5Z" fill="#cbd5e1" stroke="#334155" strokeWidth="1.3" />
      <rect x="6" y="6.8" width="10" height="1.4" fill="#f8fafc" />
    </svg>
  );
}

export function CastleIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M4 20V8L7 8V10H9V7H11V10H13V7H15V10H17V8H20V20H4Z" fill="#d97706" stroke="#451a03" strokeWidth="1.4" />
      <path d="M10 20V14.5C10 13.4 10.9 12.5 12 12.5C13.1 12.5 14 13.4 14 14.5V20" fill="#451a03" />
      <polygon points="12,2.5 15.5,6.5 8.5,6.5" fill="#dc2626" />
    </svg>
  );
}

export function StarIcon({ filled, className = 'w-6 h-6' }: { filled: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 2.2L15.1 8.5L22 9.5L17 14.3L18.2 21.2L12 17.9L5.8 21.2L7 14.3L2 9.5L8.9 8.5Z"
        fill={filled ? '#facc15' : '#3a322c'}
        stroke={filled ? '#78350f' : '#65594f'}
        strokeWidth="1.5"
      />
      {filled && <path d="M12 4.8L13.9 8.8L18.1 9.4L15 12.2" fill="#fef08a" opacity="0.55" />}
    </svg>
  );
}

export function TroopAvatar({ type, className = 'w-8 h-8' }: { type: TroopType; className?: string }) {
  switch (type) {
    case 'barbarian':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="17" r="10" fill="#fdba74" stroke="#78350f" strokeWidth="1.8" />
          <path d="M6 15C6 8 10 5 16 5C22 5 26 8 26 15C22 12 10 12 6 15Z" fill="#facc15" stroke="#854d0e" strokeWidth="1.5" />
          <path d="M10 21C13 19 19 19 22 21" stroke="#a16207" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          <circle cx="12.5" cy="16" r="1.4" fill="#1c1917" />
          <circle cx="19.5" cy="16" r="1.4" fill="#1c1917" />
        </svg>
      );
    case 'archer':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="17" r="9.5" fill="#fed7aa" stroke="#831843" strokeWidth="1.8" />
          <path d="M6.5 16C7 8 11.5 5.5 16 5.5C20.5 5.5 25 8 25.5 16L22 12L10 12Z" fill="#ec4899" stroke="#831843" strokeWidth="1.4" />
          <circle cx="13" cy="17" r="1.3" fill="#1c1917" />
          <circle cx="19" cy="17" r="1.3" fill="#1c1917" />
          <path d="M12.5 21.5Q16 23.5 19.5 21.5" stroke="#9d174d" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'giant':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <rect x="6" y="7" width="20" height="19" rx="7" fill="#fdba74" stroke="#78350f" strokeWidth="2" />
          <path d="M7 18C10 24 22 24 25 18L24 25H8Z" fill="#d97706" />
          <circle cx="12" cy="14" r="1.6" fill="#1c1917" />
          <circle cx="20" cy="14" r="1.6" fill="#1c1917" />
          <path d="M10 11L14.5 12M22 11L17.5 12" stroke="#78350f" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'goblin':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <polygon points="4,13 11,11 10,18" fill="#22c55e" stroke="#14532d" strokeWidth="1.4" />
          <polygon points="28,13 21,11 22,18" fill="#22c55e" stroke="#14532d" strokeWidth="1.4" />
          <circle cx="16" cy="16" r="9" fill="#4ade80" stroke="#14532d" strokeWidth="1.8" />
          <circle cx="12.5" cy="15" r="1.8" fill="#facc15" />
          <circle cx="19.5" cy="15" r="1.8" fill="#facc15" />
          <path d="M12 20L20 20" stroke="#14532d" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'wizard':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path d="M5 17C5 8 10 4 16 4C22 4 27 8 27 17L24 26H8Z" fill="#2563eb" stroke="#1e3a8a" strokeWidth="1.8" />
          <circle cx="16" cy="17" r="6.8" fill="#fed7aa" />
          <path d="M10 20Q16 25 22 20" fill="#1e293b" />
          <circle cx="13.5" cy="16" r="1.3" fill="#f97316" />
          <circle cx="18.5" cy="16" r="1.3" fill="#f97316" />
        </svg>
      );
    case 'healer':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <ellipse cx="16" cy="7" rx="7" ry="2.2" fill="none" stroke="#facc15" strokeWidth="2.2" />
          <path d="M4 18C7 12 10 14 11 19L4 21Z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1" />
          <path d="M28 18C25 12 22 14 21 19L28 21Z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1" />
          <circle cx="16" cy="18" r="8" fill="#fef08a" stroke="#ca8a04" strokeWidth="1.6" />
          <circle cx="13.2" cy="17.5" r="1.2" fill="#422006" />
          <circle cx="18.8" cy="17.5" r="1.2" fill="#422006" />
        </svg>
      );
    case 'balloon':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="13" r="9.5" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1.8" />
          <path d="M7 13H25" stroke="#1f2937" strokeWidth="2.2" />
          <rect x="12" y="23.5" width="8" height="5" rx="1" fill="#92400e" stroke="#451a03" strokeWidth="1.2" />
          <path d="M13 21.5V23.5M19 21.5V23.5" stroke="#451a03" strokeWidth="1.2" />
        </svg>
      );
    case 'dragon':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <polygon points="8,7 13,12 7,13" fill="#7c2d12" />
          <polygon points="24,7 19,12 25,13" fill="#7c2d12" />
          <rect x="7" y="10" width="18" height="15" rx="6" fill="#f97316" stroke="#7c2d12" strokeWidth="1.8" />
          <circle cx="12.5" cy="16" r="1.6" fill="#fef08a" />
          <circle cx="19.5" cy="16" r="1.6" fill="#fef08a" />
          <path d="M11 21L16 23L21 21" stroke="#fef08a" strokeWidth="2" strokeLinecap="round" fill="none" />
        </svg>
      );
  }
}
