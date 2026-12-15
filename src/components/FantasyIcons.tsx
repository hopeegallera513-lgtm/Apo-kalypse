import React from 'react';

export interface FantasyIconProps {
  className?: string;
  style?: React.CSSProperties;
}

const baseSvgProps = (className = 'w-4 h-4', style?: React.CSSProperties) => ({
  viewBox: '0 0 24 24',
  fill: 'none',
  xmlns: 'http://www.w3.org/2000/svg',
  className,
  style,
  'aria-hidden': true as const,
});

/** Winged sprint greave with trailing wind gusts — unmistakably Dash / Evade */
export const DashBootIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M3 7.5H9.5M2 11.5H7.5M4 15.5H8"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      opacity="0.7"
    />
    <path
      d="M11 5.5L15.5 4L14.5 9.5L19.8 11.2C21.2 11.7 21.8 13.1 21.2 14.5L20 17.2C19.5 18.4 18.3 19 17 19H8.5L10.2 13L8.2 9.5L11 5.5Z"
      fill="currentColor"
      fillOpacity="0.24"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path
      d="M14.5 4.5C17 3.2 19.6 3.5 21 5.2C19.3 6.2 18.1 7.2 17.2 8.4"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <path d="M9 17.2H19.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.85" />
  </svg>
);

/** Channeled runestone blade with arcane crescent arc — unmistakably Class Skill */
export const SkillRuneIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M5.2 14.2A7.5 7.5 0 0 1 14.2 5.2"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      opacity="0.75"
    />
    <path
      d="M19.2 9.5A7.5 7.5 0 0 1 9.5 19.2"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      opacity="0.55"
    />
    <path
      d="M18.8 3.6L16.5 9.4L10.4 15.5L8.5 13.6L14.6 7.5L18.8 3.6Z"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path d="M6.8 12.2L11.8 17.2M5 19L8.6 15.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="18.2" cy="5.4" r="1.3" fill="currentColor" />
  </svg>
);

/** Imperial sunburst halo framing a faceted relic crystal — unmistakably Ultimate / Burst */
export const UltimateSunburstIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M12 1.8V4.6M12 19.4V22.2M1.8 12H4.6M19.4 12H22.2M4.8 4.8L7 7M17 17L19.2 19.2M19.2 4.8L17 7M7 17L4.8 19.2"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
    <circle cx="12" cy="12" r="6.4" stroke="currentColor" strokeWidth="1.3" strokeOpacity="0.65" />
    <polygon
      points="12,5.6 16.8,12 12,18.4 7.2,12"
      fill="currentColor"
      fillOpacity="0.32"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <polygon points="12,8.8 14.3,12 12,15.2 9.7,12" fill="currentColor" />
  </svg>
);

/** Astrolabe crosshair reticle with bracket teeth — unmistakably Target Lock-On */
export const LockOnReticleIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <circle cx="12" cy="12" r="6.8" stroke="currentColor" strokeWidth="1.7" />
    <path
      d="M12 2.2V6.2M12 17.8V21.8M2.2 12H6.2M17.8 12H21.8"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path
      d="M4.5 7.5V4.5H7.5M16.5 4.5H19.5V7.5M19.5 16.5V19.5H16.5M7.5 19.5H4.5V16.5"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity="0.7"
    />
    <polygon points="12,9.4 14.6,12 12,14.6 9.4,12" fill="currentColor" />
  </svg>
);

/** Tactile palm silhouette over glowing resonance ring — unmistakably Interact */
export const InteractShrineIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <circle cx="12" cy="6.2" r="3.6" stroke="currentColor" strokeWidth="1.3" strokeDasharray="2.5 2" opacity="0.75" />
    <path
      d="M9.5 12V6.6A1.1 1.1 0 0 1 11.7 6.6V10.5M11.7 10.5V5.2A1.1 1.1 0 0 1 13.9 5.2V10.6M13.9 10.6V6.7A1.1 1.1 0 0 1 16.1 6.7V11.6M16.1 11.2V9.1A1.1 1.1 0 0 1 18.2 9.1V14.8C18.2 18.3 15.8 20.8 12.2 20.8C9.3 20.8 7.5 19 6.5 16.2L5.5 13.4A1.2 1.2 0 0 1 7.6 12.2L9.5 14.3V12Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  </svg>
);

/** Over-shoulder figure with forward view cone — unmistakably 3rd-Person Back Camera */
export const CameraThirdPersonIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M7.5 5.5L12 3.2L16.5 5.5"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity="0.7"
    />
    <path
      d="M5 9.2L12 5.4L19 9.2"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity="0.85"
    />
    <circle
      cx="12"
      cy="11.2"
      r="2.7"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <path
      d="M6.4 20.2C6.8 16.8 9.1 15 12 15C14.9 15 17.2 16.8 17.6 20.2H6.4Z"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
  </svg>
);

/** Elevated diamond isometric grid cube — unmistakably Isometric View */
export const CameraIsometricIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <polygon
      points="12,3 20.5,7.8 12,12.6 3.5,7.8"
      fill="currentColor"
      fillOpacity="0.32"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <polygon
      points="3.5,7.8 12,12.6 12,21 3.5,16.2"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <polygon
      points="20.5,7.8 12,12.6 12,21 20.5,16.2"
      fill="currentColor"
      fillOpacity="0.08"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  </svg>
);

/** Buckled expedition war-pack — unmistakably Gear & Inventory */
export const GearPackIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M9 6.5V4.8C9 3.8 9.8 3 10.8 3H13.2C14.2 3 15 3.8 15 4.8V6.5" stroke="currentColor" strokeWidth="1.7" />
    <rect
      x="4.5"
      y="6.5"
      width="15"
      height="14"
      rx="3.2"
      fill="currentColor"
      fillOpacity="0.2"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <path
      d="M4.5 11.2C7.8 12.6 16.2 12.6 19.5 11.2"
      stroke="currentColor"
      strokeWidth="1.6"
    />
    <rect x="10.2" y="10.2" width="3.6" height="3.2" rx="0.8" fill="currentColor" />
    <path d="M8 16.5H16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.75" />
  </svg>
);

/** Brass cardinal windrose compass — unmistakably Bounties / Quests / Navigation */
export const BountyCompassIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <circle
      cx="12"
      cy="12"
      r="9"
      fill="currentColor"
      fillOpacity="0.15"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <polygon
      points="12,5 14.2,10.2 19,12 14.2,13.8 12,19 9.8,13.8 5,12 9.8,10.2"
      fill="currentColor"
      fillOpacity="0.34"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" />
  </svg>
);

/** Carved stone sanctuary gate archway — unmistakably Return to Park / Portal */
export const SanctuaryPortalIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M4.5 20.5V10.5C4.5 6.4 7.8 3 12 3C16.2 3 19.5 6.4 19.5 10.5V20.5"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
    <path
      d="M8.5 20.5V11.2C8.5 9.2 10.1 7.6 12 7.6C13.9 7.6 15.5 9.2 15.5 11.2V20.5"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <path d="M2.8 20.5H21.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="12" cy="13.5" r="1.4" fill="currentColor" />
  </svg>
);

/** Crossed forged swords over diamond crest — unmistakably Combat / Attack / Duel */
export const CombatSwordsIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M4.5 19.5L8.2 15.8M6.5 13.8L10.2 17.5M9 15L19.5 4.5V8L11.5 16"
      fill="currentColor"
      fillOpacity="0.24"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M19.5 19.5L15.8 15.8M17.5 13.8L13.8 17.5M15 15L4.5 4.5V8L12.5 16"
      fill="currentColor"
      fillOpacity="0.24"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** Heraldic bastion shield with inner cross-star — unmistakably Safe Zone / Defense */
export const SafeZoneCrestIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M12 2.8L19.5 5.6V11.4C19.5 16.2 16.3 19.8 12 21.4C7.7 19.8 4.5 16.2 4.5 11.4V5.6L12 2.8Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path
      d="M9.2 12.2L11.2 14.2L15.2 9.8"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** Armored Bastion Shield — unmistakably Defense / Armor / Party Invite */
export const ShieldCrestIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M12 2.8L19.2 5.6V11.2C19.2 16.1 16.1 19.8 12 21.3C7.9 19.8 4.8 16.1 4.8 11.2V5.6L12 2.8Z"
      fill="currentColor"
      fillOpacity="0.24"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M12 6.2V17.5M8 10.5H16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
  </svg>
);

/** Fanged danger skull crest — unmistakably Combat Zone Danger / Boss Threat */
export const DangerSkullIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M12 3C7.6 3 4.5 6.1 4.5 10.2C4.5 12.6 5.6 14.6 7.4 15.8V18.8C7.4 19.7 8.1 20.4 9 20.4H15C15.9 20.4 16.6 19.7 16.6 18.8V15.8C18.4 14.6 19.5 12.6 19.5 10.2C19.5 6.1 16.4 3 12 3Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <circle cx="9.2" cy="10.8" r="1.4" fill="currentColor" />
    <circle cx="14.8" cy="10.8" r="1.4" fill="currentColor" />
    <path d="M10.2 17.5V20M13.8 17.5V20" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

/** Twin carved rune pillars — unmistakably Pause */
export const PauseSigilIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <rect
      x="6"
      y="4.5"
      width="4.2"
      height="15"
      rx="1.2"
      fill="currentColor"
      fillOpacity="0.3"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <rect
      x="13.8"
      y="4.5"
      width="4.2"
      height="15"
      rx="1.2"
      fill="currentColor"
      fillOpacity="0.3"
      stroke="currentColor"
      strokeWidth="1.7"
    />
  </svg>
);

/** Beveled golden heraldic spearhead — unmistakably Play / Resume */
export const ResumePlayIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <polygon
      points="6.5,4 19.5,12 6.5,20 9,12"
      fill="currentColor"
      fillOpacity="0.34"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  </svg>
);

/** Brass astrolabe cogwheel — unmistakably Settings */
export const SettingsCogIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M12 2.5L13.7 4.6L16.4 4.1L17.1 6.7L19.6 7.8L18.9 10.4L20.8 12L18.9 13.6L19.6 16.2L17.1 17.3L16.4 19.9L13.7 19.4L12 21.5L10.3 19.4L7.6 19.9L6.9 17.3L4.4 16.2L5.1 13.6L3.2 12L5.1 10.4L4.4 7.8L6.9 6.7L7.6 4.1L10.3 4.6L12 2.5Z"
      fill="currentColor"
      fillOpacity="0.2"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="12" r="3.2" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

/** Twin armored companions — unmistakably Heroes / Party / Roster */
export const HeroesBannerIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <circle cx="9.2" cy="7.5" r="3" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.6" />
    <path
      d="M3.8 19.5C4.2 16 6.4 14 9.2 14C12 14 14.2 16 14.6 19.5H3.8Z"
      fill="currentColor"
      fillOpacity="0.25"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <circle cx="16.2" cy="8.5" r="2.3" stroke="currentColor" strokeWidth="1.5" />
    <path
      d="M15.8 14.4C18 14.7 19.8 16.4 20.2 19.5H16.5"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

/** Brass resonance horn with sound arcs — unmistakably Sound Unmuted */
export const VolumeOnIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M4 9.5H7.6L12.8 5V19L7.6 14.5H4V9.5Z"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M16 8.8C17.4 10.4 17.4 13.6 16 15.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M18.6 6.2C21 9.2 21 14.8 18.6 17.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
  </svg>
);

/** Brass resonance horn crossed by mute bar — unmistakably Sound Muted */
export const VolumeMutedIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M4 9.5H7.6L12.8 5V19L7.6 14.5H4V9.5Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M16 9.5L20.5 14.5M20.5 9.5L16 14.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/** Twin minstrel musical notes — unmistakably Music */
export const MusicHarpIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M9.5 17.5V6.2L19 4.5V15.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M9.5 9.5L19 7.8" stroke="currentColor" strokeWidth="1.4" opacity="0.75" />
    <circle cx="7" cy="17.5" r="2.5" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.7" />
    <circle cx="16.5" cy="15.5" r="2.5" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.7" />
  </svg>
);

/** Brass spyglass lens with reticle — unmistakably Camera Zoom */
export const ZoomLensIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <circle cx="10.5" cy="10.5" r="6.5" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.7" />
    <path d="M10.5 7.8V13.2M7.8 10.5H13.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M15.4 15.4L20.5 20.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

/** Four-way cardinal pointer — unmistakably Wayfinder / Direction */
export const CompassWayfinderIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <polygon
      points="12,2.5 18.8,19.5 12,15.8 5.2,19.5"
      fill="currentColor"
      fillOpacity="0.26"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M12 2.5V15.8" stroke="currentColor" strokeWidth="1.4" opacity="0.7" />
  </svg>
);

/** Spring-water crystal droplet with ripple ring — unmistakably Apo Shards & Fountain */
export const FountainChaliceIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M12 2.5C12 2.5 6.2 9.4 6.2 14.2C6.2 17.5 8.8 20.2 12 20.2C15.2 20.2 17.8 17.5 17.8 14.2C17.8 9.4 12 2.5 12 2.5Z"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M9.4 14.4C9.4 16 10.6 17.2 12.2 17.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

/** Wreath medallion — unmistakably Mastery / Achievement / Artifact */
export const RelicAwardIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <circle cx="12" cy="9" r="5.5" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.7" />
    <polygon points="12,5.8 13.1,8 15.5,8.3 13.7,9.9 14.2,12.2 12,11 9.8,12.2 10.3,9.9 8.5,8.3 10.9,8" fill="currentColor" />
    <path d="M9 13.8L7.5 21L12 18.8L16.5 21L15 13.8" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
);

/** Unrolled parchment scroll — unmistakably Quests & Commissions */
export const ScrollQuestsIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M6.5 4H17.5C18.9 4 20 5.1 20 6.5V8.5H17.5V18.5C17.5 19.9 16.4 21 15 21H5.5C4.1 21 3 19.9 3 18.5V16.5H6.5V4Z"
      fill="currentColor"
      fillOpacity="0.2"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path d="M9.5 8.5H14.5M9.5 12H14.5M9.5 15.5H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

/** Ironbound chest — unmistakably Rewards & Daily Chest */
export const TreasureChestIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <rect
      x="3.5"
      y="7.5"
      width="17"
      height="12.5"
      rx="2.5"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <path d="M3.5 12H20.5M8.5 7.5V20M15.5 7.5V20" stroke="currentColor" strokeWidth="1.4" opacity="0.7" />
    <rect x="10.4" y="10.5" width="3.2" height="3.2" rx="0.7" fill="currentColor" />
    <path d="M6.5 7.5C7 5.2 9.2 4 12 4C14.8 4 17 5.2 17.5 7.5" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

/** Royal spiked diadem — unmistakably Crown / Streak / Champion */
export const CrownMonarchIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M3.5 17.5L5.2 7.5L9.5 11.8L12 5.5L14.5 11.8L18.8 7.5L20.5 17.5H3.5Z"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M4.5 20H19.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/** Forging war-hammer — unmistakably Upgrade / Reforge */
export const ForgeHammerIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M14.5 4.2L19.8 9.5L16.2 13.1L10.9 7.8L14.5 4.2Z"
      fill="currentColor"
      fillOpacity="0.3"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M13.4 10.4L4.5 19.3M3.8 18.6L5.4 20.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/** Four-point arcane resonance star — unmistakably Blessings / Enchant / Magic */
export const SparkleStarIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M12 2.5L14.1 8.9L20.5 11L14.1 13.1L12 19.5L9.9 13.1L3.5 11L9.9 8.9L12 2.5Z"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <circle cx="18.5" cy="5.5" r="1.2" fill="currentColor" />
    <circle cx="6" cy="18" r="1" fill="currentColor" />
  </svg>
);

/** Faceted crimson vitality heart — unmistakably HP / Healing */
export const VitalityHeartIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M12 20.2C12 20.2 4 15 4 9.2C4 6.5 6.1 4.4 8.7 4.4C10.3 4.4 11.4 5.2 12 6.3C12.6 5.2 13.7 4.4 15.3 4.4C17.9 4.4 20 6.5 20 9.2C20 15 12 20.2 12 20.2Z"
      fill="currentColor"
      fillOpacity="0.3"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
  </svg>
);

/** Roaring ember flame — unmistakably Offense / Fire / Mastery */
export const FlameEssenceIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M12.2 2.5C12.2 2.5 6.4 7.8 6.4 13.4C6.4 17 9 20.2 12 21C15.2 20.2 17.6 17 17.6 13.4C17.6 10 15.8 7.6 14.5 6.2C14.3 8.2 13.4 9.2 12.6 9.8C13 7.6 12.2 2.5 12.2 2.5Z"
      fill="currentColor"
      fillOpacity="0.3"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
  </svg>
);

/** Curling zephyr wind — unmistakably Mobility / Anemo */
export const GaleWindIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M3.5 9.2H15C16.8 9.2 18 8 18 6.4C18 4.8 16.8 3.6 15.2 3.6C13.9 3.6 13 4.4 12.7 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M2.5 13.5H18C19.8 13.5 21 14.7 21 16.3C21 17.9 19.8 19.1 18.2 19.1C16.9 19.1 15.9 18.3 15.7 17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M5 17.6H11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/** Jagged storm bolt — unmistakably Elemental / Energy / Surge */
export const LightningSurgeIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <polygon
      points="13.5,2.5 5,13 11.4,13 10.2,21.5 19,10.8 12.6,10.8"
      fill="currentColor"
      fillOpacity="0.3"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
  </svg>
);

/** Twin runic cycle arrows — unmistakably Reroll / Refresh */
export const RefreshCycleIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M19.5 8.5A8 8 0 0 0 6.2 6.5M4.5 15.5A8 8 0 0 0 17.8 17.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <polyline points="19.8,4.2 19.8,8.8 15.2,8.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <polyline points="4.2,19.8 4.2,15.2 8.8,15.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Crossed fate arrows — unmistakably Randomize */
export const ShuffleDiceIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M4 7H8.5L15.5 17H20M20 7H15.5L13.5 9.8M4 17H8.5L10.5 14.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <polyline points="17.5,4.8 20,7 17.5,9.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <polyline points="17.5,14.8 20,17 17.5,19.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Sunlit cloud crest — unmistakably Cloud Save */
export const CloudSaveIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M7.2 18.5H17.2C19.4 18.5 21 16.9 21 14.8C21 12.9 19.6 11.4 17.8 11.1C17.1 7.9 14.3 5.5 11 5.5C7.4 5.5 4.6 8.3 4.5 11.8C3.1 12.5 2.5 13.8 2.5 15.2C2.5 17.1 4.1 18.5 7.2 18.5Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
  </svg>
);

/** Inward sanctuary door arrow — unmistakably Sign In / Join */
export const SignInGateIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M13.5 4.5H18.5C19.3 4.5 20 5.2 20 6V18C20 18.8 19.3 19.5 18.5 19.5H13.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M4 12H15M11.5 8.5L15 12L11.5 15.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Outward sanctuary door arrow — unmistakably Sign Out / Leave */
export const SignOutGateIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M10.5 4.5H5.5C4.7 4.5 4 5.2 4 6V18C4 18.8 4.7 19.5 5.5 19.5H10.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M10 12H20M16.5 8.5L20 12L16.5 15.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Wax-sealed archive crystal — unmistakably Save Preset */
export const SaveQuillIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M5 4H16.5L19.5 7V19C19.5 19.8 18.8 20.5 18 20.5H5C4.2 20.5 3.5 19.8 3.5 19V5.5C3.5 4.7 4.2 4 5 4Z"
      fill="currentColor"
      fillOpacity="0.2"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path d="M7.5 4V9H14.5V4M7.5 20.5V14H15.5V20.5" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

/** Iron discard brazier — unmistakably Delete / Trash */
export const TrashBinIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M4.5 7H19.5M9.5 4H14.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <path
      d="M6.5 7L7.5 19.5H16.5L17.5 7"
      fill="currentColor"
      fillOpacity="0.2"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M10 10.5V16M14 10.5V16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

/** Crisp double-bevel close cross — unmistakably Close / Dismiss */
export const CloseRuneIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M6 6L18 18M18 6L6 18" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

/** Checkmark crest — unmistakably Confirmed / Done */
export const CheckSealIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M5 12.5L9.5 17L19 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Circular embossed check medallion — unmistakably Verified / Complete */
export const CheckMedallionIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.7" />
    <path d="M8.2 12.3L10.8 14.9L15.8 9.4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Locked iron shackle — unmistakably Locked */
export const PadlockLockedIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M8 10.5V7.5C8 5.3 9.8 3.5 12 3.5C14.2 3.5 16 5.3 16 7.5V10.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <rect
      x="5.5"
      y="10.5"
      width="13"
      height="10"
      rx="2.2"
      fill="currentColor"
      fillOpacity="0.25"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <circle cx="12" cy="15.2" r="1.4" fill="currentColor" />
  </svg>
);

/** Sprung iron shackle — unmistakably Unlocked */
export const PadlockUnlockedIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M8 10.5V7.5C8 5.3 9.8 3.5 12 3.5C13.8 3.5 15.3 4.7 15.8 6.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <rect
      x="5.5"
      y="10.5"
      width="13"
      height="10"
      rx="2.2"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <circle cx="12" cy="15.2" r="1.4" fill="currentColor" />
  </svg>
);

/** Champion goblet — unmistakably Trophy / PvP Rank */
export const TrophyGobletIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M7.5 4.5H16.5V10C16.5 12.6 14.5 14.5 12 14.5C9.5 14.5 7.5 12.6 7.5 10V4.5Z"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M7.5 6.5H4.5C4.5 9.2 5.7 10.8 7.5 11.2M16.5 6.5H19.5C19.5 9.2 18.3 10.8 16.5 11.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M12 14.5V19M8.5 19.5H15.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/** Brass hourglass — unmistakably Timer / Countdown */
export const ClockSandIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <circle cx="12" cy="12" r="8.8" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.7" />
    <path d="M12 7.2V12.2L15.4 14.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Notched shield warning — unmistakably PvP Penalty / Caution */
export const WarningShieldIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M12 2.8L19.2 5.6V11.2C19.2 16.1 16.1 19.8 12 21.3C7.9 19.8 4.8 16.1 4.8 11.2V5.6L12 2.8Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M12 8.2V12.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <circle cx="12" cy="15.8" r="1.1" fill="currentColor" />
  </svg>
);

/** Hazard spire triangle — unmistakably Alert / Warning */
export const AlertTriangleIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <polygon
      points="12,3.2 21,19.2 3,19.2"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M12 9.2V13.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    <circle cx="12" cy="16.5" r="1" fill="currentColor" />
  </svg>
);

/** Ribbon speech scroll — unmistakably Chat */
export const ChatScrollIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path
      d="M4.5 5.5H19.5C20.3 5.5 21 6.2 21 7V15.5C21 16.3 20.3 17 19.5 17H9L4.5 20.5V7C4.5 6.2 5.2 5.5 4.5 5.5Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path d="M8.5 10H16.5M8.5 13.2H13.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

/** Joyful emote badge — unmistakably Emotes */
export const EmoteMaskIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <circle cx="12" cy="12" r="8.8" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.7" />
    <circle cx="9.2" cy="10" r="1.1" fill="currentColor" />
    <circle cx="14.8" cy="10" r="1.1" fill="currentColor" />
    <path d="M8.5 14.2C9.5 15.8 14.5 15.8 15.5 14.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

/** Pennant lance flag — unmistakably Report / Flag */
export const FlagBannerIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M5.5 20.5V4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path
      d="M5.5 4.5H18.5L15.8 8.8L18.5 13H5.5V4.5Z"
      fill="currentColor"
      fillOpacity="0.26"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  </svg>
);

/** Heraldic Friend Add / Remove / Check */
export const FriendAddIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <circle cx="9.5" cy="8" r="3" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="1.6" />
    <path d="M4 19.5C4.4 16 6.7 14 9.5 14C12.3 14 14.6 16 15 19.5H4Z" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M18.5 8.5V13.5M16 11H21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const FriendRemoveIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <circle cx="9.5" cy="8" r="3" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="1.6" />
    <path d="M4 19.5C4.4 16 6.7 14 9.5 14C12.3 14 14.6 16 15 19.5H4Z" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M16 11H21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const FriendAcceptIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <circle cx="9.5" cy="8" r="3" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="1.6" />
    <path d="M4 19.5C4.4 16 6.7 14 9.5 14C12.3 14 14.6 16 15 19.5H4Z" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M15.8 11.2L17.6 13L21 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Arcane signal beacon — Online / Offline */
export const SignalOnIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M4.2 9.5C8.5 5.5 15.5 5.5 19.8 9.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M7.2 13C9.8 10.6 14.2 10.6 16.8 13" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <circle cx="12" cy="17.5" r="1.6" fill="currentColor" />
  </svg>
);

export const SignalOffIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M4.2 9.5C6.5 7.4 9.3 6.5 12 6.6M16.5 7.5C17.8 8 18.8 8.7 19.8 9.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" opacity="0.65" />
    <circle cx="12" cy="17.5" r="1.6" fill="currentColor" />
    <path d="M4.5 4.5L19.5 19.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/** Directional chevrons */
export const ChevronUpIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M6.5 14.8L12 9.2L17.5 14.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ChevronDownIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M6.5 9.2L12 14.8L17.5 9.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ChevronLeftIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M14.8 6.5L9.2 12L14.8 17.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ChevronRightIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M9.2 6.5L14.8 12L9.2 17.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ExternalArrowIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M7 17L17 7M9 7H17V15" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Offline Save & Recovery archival icons */
export const DownloadScrollIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M12 4V14.5M8 11L12 15L16 11" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M4.5 16.5V19C4.5 19.8 5.2 20.5 6 20.5H18C18.8 20.5 19.5 19.8 19.5 19V16.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const UploadScrollIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M12 15V4.5M8 8L12 4L16 8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M4.5 16.5V19C4.5 19.8 5.2 20.5 6 20.5H18C18.8 20.5 19.5 19.8 19.5 19V16.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const CopyTabletsIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.7" />
    <path d="M6 15.5H5C4.2 15.5 3.5 14.8 3.5 14V5C3.5 4.2 4.2 3.5 5 3.5H14C14.8 3.5 15.5 4.2 15.5 5V6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

export const HardDriveVaultIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.7" />
    <path d="M3.5 13.5H20.5" stroke="currentColor" strokeWidth="1.6" />
    <circle cx="16.5" cy="16" r="1" fill="currentColor" />
  </svg>
);

export const FileLedgerIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M6 3.5H14L18.5 8V19.5C18.5 20.1 18 20.5 17.5 20.5H6C5.4 20.5 5 20.1 5 19.5V4.5C5 3.9 5.4 3.5 6 3.5Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    <path d="M8.5 12H15M8.5 15.5H13.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const DeviceSlateIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <rect x="6.5" y="3" width="11" height="18" rx="2.2" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.7" />
    <circle cx="12" cy="17.8" r="1" fill="currentColor" />
  </svg>
);

/** Skill Tree node emblems */
export const SkillOrbitIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <ellipse cx="12" cy="12" rx="9" ry="4.2" transform="rotate(-30 12 12)" stroke="currentColor" strokeWidth="1.6" />
    <ellipse cx="12" cy="12" rx="9" ry="4.2" transform="rotate(30 12 12)" stroke="currentColor" strokeWidth="1.6" opacity="0.7" />
    <circle cx="12" cy="12" r="2.2" fill="currentColor" />
  </svg>
);

export const SkillEyeIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M2.5 12C5 7.5 8.5 5.5 12 5.5C15.5 5.5 19 7.5 21.5 12C19 16.5 15.5 18.5 12 18.5C8.5 18.5 5 16.5 2.5 12Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    <circle cx="12" cy="12" r="2.6" fill="currentColor" />
  </svg>
);

export const SkillTargetIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" />
    <circle cx="12" cy="12" r="4.8" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" />
  </svg>
);

export const SkillPulseIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M3 12H7L9.5 6.5L13.5 17.5L16.5 12H21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const SkillRotateIcon: React.FC<FantasyIconProps> = ({ className, style }) => (
  <svg {...baseSvgProps(className, style)}>
    <path d="M19.5 12A7.5 7.5 0 1 1 17.2 6.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <polyline points="19.5,3.8 19.5,8.2 15,8.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
