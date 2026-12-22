import React from 'react';
import { X } from 'lucide-react';
import {
  SKIN_TONES,
  type BuildType,
  type CharacterStyle,
  type Headwear,
  type OutfitPants,
  type OutfitTop,
} from '../game/types';

interface StylePanelProps {
  style: CharacterStyle;
  onChange: (next: CharacterStyle) => void;
  onClose: () => void;
}

const TOPS: Array<{ id: OutfitTop; label: string }> = [
  { id: 'tank_white', label: 'White Tank' },
  { id: 'hoodie_grove', label: 'Grove Hoodie' },
  { id: 'tee_black', label: 'Black Tee' },
  { id: 'jacket_varsity', label: 'Varsity' },
];

const PANTS: Array<{ id: OutfitPants; label: string }> = [
  { id: 'jeans_blue', label: 'Blue Jeans' },
  { id: 'cargo_khaki', label: 'Khaki Cargo' },
  { id: 'jeans_black', label: 'Black Jeans' },
  { id: 'shorts_grove', label: 'Grove Shorts' },
];

const HEADWEAR: Array<{ id: Headwear; label: string }> = [
  { id: 'none', label: 'Classic Fade' },
  { id: 'shades', label: 'Shades' },
  { id: 'cap_green', label: 'Grove Cap' },
  { id: 'bandana', label: 'Bandana' },
];

const BUILDS: Array<{ id: BuildType; label: string }> = [
  { id: 'lean', label: 'Lean' },
  { id: 'athletic', label: 'Athletic' },
  { id: 'muscular', label: 'Muscular' },
];

export const StylePanel: React.FC<StylePanelProps> = ({ style, onChange, onClose }) => {
  return (
    <div className="pointer-events-auto w-[310px] rounded-xl bg-[#151518]/95 p-4 text-stone-100 border border-white/15 shadow-2xl">
      <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
        <h2 className="font-display text-lg font-semibold tracking-wide text-amber-300">
          Character Wardrobe
        </h2>
        <button
          onClick={onClose}
          aria-label="Close wardrobe"
          className="rounded-lg p-1.5 text-stone-400 hover:bg-white/10 hover:text-white transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-3.5 text-xs">
        <div>
          <p className="mb-1.5 font-medium text-stone-400">Top</p>
          <div className="grid grid-cols-2 gap-1.5">
            {TOPS.map((item) => (
              <button
                key={item.id}
                onClick={() => onChange({ ...style, top: item.id })}
                className={`rounded-lg px-2.5 py-2 text-left font-medium transition-colors whitespace-nowrap ${
                  style.top === item.id
                    ? 'bg-emerald-700 text-white'
                    : 'bg-white/5 text-stone-300 hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1.5 font-medium text-stone-400">Bottom</p>
          <div className="grid grid-cols-2 gap-1.5">
            {PANTS.map((item) => (
              <button
                key={item.id}
                onClick={() => onChange({ ...style, pants: item.id })}
                className={`rounded-lg px-2.5 py-2 text-left font-medium transition-colors whitespace-nowrap ${
                  style.pants === item.id
                    ? 'bg-emerald-700 text-white'
                    : 'bg-white/5 text-stone-300 hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1.5 font-medium text-stone-400">Style</p>
          <div className="grid grid-cols-2 gap-1.5">
            {HEADWEAR.map((item) => (
              <button
                key={item.id}
                onClick={() => onChange({ ...style, headwear: item.id })}
                className={`rounded-lg px-2.5 py-2 text-left font-medium transition-colors whitespace-nowrap ${
                  style.headwear === item.id
                    ? 'bg-emerald-700 text-white'
                    : 'bg-white/5 text-stone-300 hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1.5 font-medium text-stone-400">Build</p>
          <div className="grid grid-cols-3 gap-1.5">
            {BUILDS.map((item) => (
              <button
                key={item.id}
                onClick={() => onChange({ ...style, build: item.id })}
                className={`rounded-lg px-2 py-2 text-center font-medium transition-colors whitespace-nowrap ${
                  style.build === item.id
                    ? 'bg-amber-500 text-stone-950'
                    : 'bg-white/5 text-stone-300 hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1.5 font-medium text-stone-400">Skin Tone</p>
          <div className="flex items-center gap-2">
            {SKIN_TONES.map((tone) => (
              <button
                key={tone.id}
                aria-label={tone.label}
                onClick={() => onChange({ ...style, skinTone: tone.hex })}
                className={`h-8 w-8 rounded-full border-2 transition-transform ${
                  style.skinTone === tone.hex ? 'border-amber-400 scale-110' : 'border-white/20'
                }`}
                style={{ backgroundColor: tone.hex }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
