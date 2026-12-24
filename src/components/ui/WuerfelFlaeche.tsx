import React from 'react';
import DiceIcon from './DiceIcon';

/*
 * Gemeinsame Würfeldarstellung der Wurf-Modale (Probe, Initiative):
 * - WuerfelFlaeche: gefallener Würfel mit Augenzahl
 * - WuerfelRollen: Animation während des Wurfs (CSS-Klasse dice-roll)
 * - WURF_DAUER_MS: Dauer der Animation, bevor das Ergebnis erscheint
 */
export const WURF_DAUER_MS = 560;

const DICE_VIEWBOX_WIDTH = 130.97302;
const DICE_VIEWBOX_HEIGHT = 115.3993;

export const WuerfelFlaeche: React.FC<{ value: number; dimmed?: boolean }> = ({ value, dimmed = false }) => {
  const iconSize = 54;
  const iconHeight = Math.round(iconSize * (DICE_VIEWBOX_HEIGHT / DICE_VIEWBOX_WIDTH));
  return (
    <div
      className={`relative inline-flex items-center justify-center drop-shadow-md${dimmed ? ' opacity-40' : ''}`}
      style={{ width: iconSize, height: iconHeight }}
    >
      <DiceIcon size={iconSize} />
      <span
        className="absolute inset-0 flex items-center justify-center font-bold"
        style={{ fontFamily: 'var(--font-titel)', fontSize: 18, color: 'var(--color-schrift)' }}
      >
        {value}
      </span>
    </div>
  );
};

export const WuerfelRollen: React.FC<{ anzahl: number; className?: string }> = ({ anzahl, className = 'flex flex-wrap justify-center gap-4 mb-4' }) => (
  <div className={className} data-testid="wuerfel-rollen">
    {Array.from({ length: anzahl }).map((_, i) => (
      <div key={i} className="dice-roll">
        <DiceIcon size={48} />
      </div>
    ))}
  </div>
);
