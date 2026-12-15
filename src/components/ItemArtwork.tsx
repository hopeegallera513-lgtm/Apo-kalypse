import React, { useState } from 'react';
import {
  CombatSwordsIcon,
  FlameEssenceIcon,
  ForgeHammerIcon,
  FountainChaliceIcon,
  RelicAwardIcon,
  SparkleStarIcon,
} from './FantasyIcons';
import apoShardImg from '../assets/images/apo_shard_crystal_1796676837668.jpg';
import artifactRelicImg from '../assets/images/artifact_relic_medallion_1796676833444.jpg';
import forgeMaterialsImg from '../assets/images/forge_materials_satchel_1796676835989.jpg';
import skillRunesImg from '../assets/images/skill_rune_tablets_1796676833362.jpg';
import arcaneArsenalImg from '../assets/images/weapon_arcane_arsenal_1796676836506.jpg';
import meleeRelicImg from '../assets/images/weapon_melee_relic_1796676832853.jpg';

export type ArtworkKind = 'weapon' | 'artifact' | 'rune' | 'shard' | 'material';

interface ItemArtworkProps {
  kind: ArtworkKind;
  itemId?: string;
  alt: string;
  sizeClass?: string;
  rarity?: number;
  accentColor?: string;
  className?: string;
}

const ARCANE_WEAPONS = new Set(['w_bow', 'w_tome', 'w_daggers']);

function resolveArtSrc(kind: ArtworkKind, itemId?: string): string {
  switch (kind) {
    case 'weapon':
      return itemId && ARCANE_WEAPONS.has(itemId) ? arcaneArsenalImg : meleeRelicImg;
    case 'artifact':
      return artifactRelicImg;
    case 'rune':
      return skillRunesImg;
    case 'shard':
      return apoShardImg;
    case 'material':
      return itemId === 'awakeningShard' ? apoShardImg : forgeMaterialsImg;
  }
}

function rarityBorderClass(rarity?: number): string {
  if (!rarity || rarity < 3) return 'border-stone-700';
  if (rarity >= 5) return 'border-amber-400/75';
  if (rarity === 4) return 'border-purple-400/65';
  return 'border-sky-400/60';
}

export const ItemArtwork: React.FC<ItemArtworkProps> = ({
  kind,
  itemId,
  alt,
  sizeClass = 'h-10 w-10',
  rarity,
  accentColor,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const src = resolveArtSrc(kind, itemId);

  const renderFallback = () => {
    const iconCls = 'h-5 w-5';
    if (kind === 'weapon') return <CombatSwordsIcon className={`${iconCls} text-amber-300`} />;
    if (kind === 'artifact') return <RelicAwardIcon className={`${iconCls} text-purple-300`} />;
    if (kind === 'rune') return <FlameEssenceIcon className={`${iconCls} text-sky-300`} />;
    if (kind === 'shard') return <FountainChaliceIcon className={`${iconCls} text-cyan-300`} />;
    return <ForgeHammerIcon className={`${iconCls} text-amber-200`} />;
  };

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-lg border bg-stone-950 ${rarityBorderClass(rarity)} ${sizeClass} ${className}`}
      style={accentColor ? { borderColor: accentColor } : undefined}
    >
      {!failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-stone-900">
          {renderFallback() ?? <SparkleStarIcon className="h-4 w-4 text-stone-300" />}
        </div>
      )}
    </div>
  );
};
