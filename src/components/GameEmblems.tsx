import React from 'react';

interface EmblemProps {
  className?: string;
}

/** Detailed Fantasy RPG Servant Class Crest Emblems */
export const ClassEmblem: React.FC<{ servantClass: string } & EmblemProps> = ({
  servantClass,
  className = 'w-5 h-5',
}) => {
  switch (servantClass) {
    case 'saber':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M19.8 3.2L15.2 4.4L8.6 11L13 15.4L19.6 8.8L19.8 3.2Z"
            fill="currentColor"
            fillOpacity="0.3"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <path d="M18.4 4.6L11.2 11.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M6.2 10.6L13.4 17.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M4.2 19.8L9 15" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
          <circle cx="4" cy="20" r="1.4" fill="currentColor" />
        </svg>
      );
    case 'archer':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4.2 19.8C3.8 12.2 8.2 4.6 19.8 4.2"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <path d="M5.5 18.5L5.8 5.8L18.5 5.5" stroke="currentColor" strokeWidth="1.1" strokeDasharray="2 1.8" opacity="0.7" />
          <path d="M4 20L19.8 4.2" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          <polygon points="21,3 15.2,4.4 19.6,8.8" fill="currentColor" fillOpacity="0.45" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M5.5 16L8 18.5M3.5 18L6 20.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'lancer':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M3.2 20.8L15.8 8.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          <polygon
            points="21.4,2.6 13.2,6.4 15.6,8.4 17.6,10.8"
            fill="currentColor"
            fillOpacity="0.38"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M12.2 9.4L14.6 11.8M11 13.2L13.6 16.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'rider':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12.5" r="7.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="12" cy="12.5" r="2.3" fill="currentColor" fillOpacity="0.45" stroke="currentColor" strokeWidth="1.5" />
          <path d="M12 5V10.2M12 14.8V20M4.5 12.5H9.7M14.3 12.5H19.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M3 6.2L7.2 4.5M21 6.2L16.8 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'caster':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="13.2" r="7.2" stroke="currentColor" strokeWidth="1.3" strokeDasharray="3 2" opacity="0.7" />
          <polygon
            points="12,3 20,18.2 4,18.2"
            fill="currentColor"
            fillOpacity="0.24"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="13.4" r="2.8" fill="currentColor" fillOpacity="0.45" stroke="currentColor" strokeWidth="1.4" />
          <path d="M12 7V9.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'assassin':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4.2 19.5L8 15.7M19.8 19.5L16 15.7"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M7.8 16L17.8 4.2C18.6 7 17.8 10.2 14.8 13.2L10.4 17.6L7.8 16Z"
            fill="currentColor"
            fillOpacity="0.3"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M16.2 16L6.2 4.2C5.4 7 6.2 10.2 9.2 13.2L13.6 17.6L16.2 16Z"
            fill="currentColor"
            fillOpacity="0.24"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
    default: // berserker
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 3V21.2" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
          <path
            d="M12 5.4C8.4 4.2 4.8 5.8 3.6 9.6C4.2 11.4 5.8 12.2 8.2 12.2C10 12.2 11.2 11 12 9.8C12.8 11 14 12.2 15.8 12.2C18.2 12.2 19.8 11.4 20.4 9.6C19.2 5.8 15.6 4.2 12 5.4Z"
            fill="currentColor"
            fillOpacity="0.34"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
};

/** Detailed Fantasy RPG Elemental Medallion Emblems */
export const ElementEmblem: React.FC<{ element: string } & EmblemProps> = ({
  element,
  className = 'w-4 h-4',
}) => {
  switch (element) {
    case 'pyro':
    case 'fire':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2.2C12 2.2 6 7.8 6 13.5C6 17.4 8.7 20.8 12 21.6C15.3 20.8 18 17.4 18 13.5C18 7.8 12 2.2 12 2.2Z"
            fill="currentColor"
            fillOpacity="0.32"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <path
            d="M12 9.8C12 9.8 9.2 12.8 9.2 15.2C9.2 17 10.4 18.4 12 18.8C13.6 18.4 14.8 17 14.8 15.2C14.8 12.8 12 9.8 12 9.8Z"
            fill="currentColor"
          />
        </svg>
      );
    case 'hydro':
    case 'water':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2.5C12 2.5 5.4 10.2 5.4 14.8C5.4 18.6 8.4 21.5 12 21.5C15.6 21.5 18.6 18.6 18.6 14.8C18.6 10.2 12 2.5 12 2.5Z"
            fill="currentColor"
            fillOpacity="0.3"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M9.4 14.6C9.4 16.5 10.7 17.9 12.5 18.2"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="14.5" cy="14.2" r="1.2" fill="currentColor" />
        </svg>
      );
    case 'anemo':
    case 'wind':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M3.8 9.4H15.2C17 9.4 18.2 8.2 18.2 6.5C18.2 4.8 17 3.6 15.2 3.6C13.8 3.6 12.8 4.5 12.5 5.8"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M2.5 13.4H18.4C20.1 13.4 21.4 14.6 21.4 16.3C21.4 18 20.1 19.2 18.4 19.2C17 19.2 15.8 18.3 15.6 16.9"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path d="M5.2 17.6H11.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'electro':
    case 'lightning':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon
            points="13.8,2.2 4.8,13.2 11.4,13.2 9.8,21.8 19.2,10.5 12.6,10.5"
            fill="currentColor"
            fillOpacity="0.36"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'dendro':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 20.8C12 15 15 9.2 19.8 4.2C13.8 4.2 8 7.2 5 13C4 15.2 5.2 18.2 7.8 19.6C9.6 20.5 12 20.8 12 20.8Z"
            fill="currentColor"
            fillOpacity="0.32"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path d="M12 20.8C12 16 9 12.2 4.4 10.2M12 16.8L16.6 9.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'cryo':
    case 'ice':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 2.2V21.8M3.5 7.1L20.5 16.9M20.5 7.1L3.5 16.9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <polygon
            points="12,7.2 16.2,9.6 16.2,14.4 12,16.8 7.8,14.4 7.8,9.6"
            fill="currentColor"
            fillOpacity="0.32"
            stroke="currentColor"
            strokeWidth="1.4"
          />
        </svg>
      );
    default: // geo
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon
            points="12,2.5 20.5,12 12,21.5 3.5,12"
            fill="currentColor"
            fillOpacity="0.28"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <polygon
            points="12,6.8 16.2,12 12,17.2 7.8,12"
            fill="currentColor"
            fillOpacity="0.45"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
};
