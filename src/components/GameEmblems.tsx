import React from 'react';

interface EmblemProps {
  className?: string;
}

export const ClassEmblem: React.FC<{ servantClass: string } & EmblemProps> = ({
  servantClass,
  className = 'w-5 h-5',
}) => {
  switch (servantClass) {
    case 'saber':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M19.5 4.5L9.5 14.5" />
          <path d="M16 3H21V8L11 18L6 13L16 3Z" />
          <path d="M5 14L10 19" />
          <path d="M3.5 20.5L6.5 17.5" />
        </svg>
      );
    case 'archer':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M4 20C4 11.163 11.163 4 20 4" />
          <path d="M4 20L20 4" />
          <path d="M14 4H20V10" />
          <path d="M7 17L10 20" />
        </svg>
      );
    case 'lancer':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M3 21L17 7" />
          <polygon points="21,3 14,6 18,10" fill="currentColor" fillOpacity="0.25" />
          <path d="M11 13L13 17" />
        </svg>
      );
    case 'rider':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M12 3.5V9.5M12 14.5V20.5M3.5 12H9.5M14.5 12H20.5" />
        </svg>
      );
    case 'caster':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <polygon points="12,2.5 20.5,18.5 3.5,18.5" />
          <circle cx="12" cy="13.5" r="3" fill="currentColor" fillOpacity="0.3" />
          <path d="M12 7V9" />
        </svg>
      );
    case 'assassin':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M4 20L15 9L19 5L15 7L4 18Z" />
          <path d="M20 20L9 9L5 5L9 7L20 18Z" />
        </svg>
      );
    default: // berserker
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M12 3V21" />
          <path d="M12 5C8 4 5 6 4 10C7 11 10 11 12 9C14 11 17 11 20 10C19 6 16 4 12 5Z" fill="currentColor" fillOpacity="0.22" />
        </svg>
      );
  }
};

export const ElementEmblem: React.FC<{ element: string } & EmblemProps> = ({
  element,
  className = 'w-4 h-4',
}) => {
  switch (element) {
    case 'pyro':
    case 'fire':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2C12 2 6.5 7.5 6.5 13.2C6.5 16.8 9 19.8 12 21.5C15 19.8 17.5 16.8 17.5 13.2C17.5 7.5 12 2 12 2ZM12 18.2C10.4 18.2 9.3 16.7 9.3 14.9C9.3 13 12 9.8 12 9.8C12 9.8 14.7 13 14.7 14.9C14.7 16.7 13.6 18.2 12 18.2Z" />
        </svg>
      );
    case 'hydro':
    case 'water':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2.5C12 2.5 5.5 10.2 5.5 15C5.5 18.6 8.4 21.5 12 21.5C15.6 21.5 18.5 18.6 18.5 15C18.5 10.2 12 2.5 12 2.5ZM9.5 15.5C9.5 14 10.5 12.2 11.2 11.2C10.9 13.2 11.5 15.2 13.5 16.5C12.8 17.4 11.7 17.8 10.7 17.4C9.9 17.1 9.5 16.3 9.5 15.5Z" />
        </svg>
      );
    case 'anemo':
    case 'wind':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className={className} aria-hidden="true">
          <path d="M4 9.5H15.5C17.2 9.5 18.5 8.2 18.5 6.5C18.5 4.8 17.2 3.5 15.5 3.5C14.1 3.5 13 4.4 12.7 5.7" />
          <path d="M2 13.5H18.5C20.2 13.5 21.5 14.8 21.5 16.5C21.5 18.2 20.2 19.5 18.5 19.5C17 19.5 15.8 18.5 15.6 17" />
          <path d="M5 17.5H11.5" />
        </svg>
      );
    case 'electro':
    case 'lightning':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M13.5 2L4.5 13.5H11.5L10 22L19.5 10.5H12.5L13.5 2Z" />
        </svg>
      );
    case 'dendro':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M12 21C12 15 15 9 20 4C14 4 8 7 5 13C4 15 5 18 7.5 19.5C9.5 20.5 12 21 12 21Z" fill="currentColor" fillOpacity="0.25" />
          <path d="M12 21C12 16 9 12 4 10" />
          <path d="M12 17L17 9" />
        </svg>
      );
    case 'cryo':
    case 'ice':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={className} aria-hidden="true">
          <path d="M12 2V22M3.3 7L20.7 17M20.7 7L3.3 17" />
          <polygon points="12,7.5 15.9,9.8 15.9,14.2 12,16.5 8.1,14.2 8.1,9.8" fill="currentColor" fillOpacity="0.2" />
        </svg>
      );
    default: // geo
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" className={className} aria-hidden="true">
          <polygon points="12,2.5 20.5,12 12,21.5 3.5,12" fill="currentColor" fillOpacity="0.22" />
          <polygon points="12,6.5 16.5,12 12,17.5 7.5,12" />
        </svg>
      );
  }
};
