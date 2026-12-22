export type TimeOfDay = 'morning' | 'golden' | 'night';
export type CameraMode = 'follow' | 'wide' | 'low';

export type OutfitTop = 'tank_white' | 'hoodie_grove' | 'tee_black' | 'jacket_varsity';
export type OutfitPants = 'jeans_blue' | 'cargo_khaki' | 'jeans_black' | 'shorts_grove';
export type Headwear = 'none' | 'shades' | 'cap_green' | 'bandana';
export type BuildType = 'lean' | 'athletic' | 'muscular';

export interface CharacterStyle {
  top: OutfitTop;
  pants: OutfitPants;
  headwear: Headwear;
  build: BuildType;
  skinTone: string;
}

export interface MissionDef {
  id: number;
  title: string;
  subtitle: string;
  reward: number;
  respect: number;
  targetX: number;
  targetZ: number;
  vehicleRecommended?: boolean;
}

export interface RadarEntity {
  x: number;
  z: number;
  kind: 'car' | 'bike' | 'token' | 'spray' | 'mission' | 'player' | 'traffic';
  color?: string;
}

export interface HudSnapshot {
  started: boolean;
  cash: number;
  respect: number;
  health: number;
  stamina: number;
  speedKmh: number;
  inVehicle: boolean;
  inBike: boolean;
  vehicleName: string;
  nearVehicle: boolean;
  nearIsBike: boolean;
  nearVehicleName: string;
  nearSpray: boolean;
  district: string;
  missionsCompleted: number;
  missionTitle: string;
  missionSubtitle: string;
  missionDistance: number;
  tokensCollected: number;
  tokensTotal: number;
  bestJump: number;
  toastText: string;
  toastSub: string;
  timeOfDay: TimeOfDay;
  cameraMode: CameraMode;
  muted: boolean;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  missionX: number;
  missionZ: number;
  radarEntities: RadarEntity[];
}

export interface SavedProgress {
  cash: number;
  respect: number;
  missionsCompleted: number;
  bestJump: number;
  style: CharacterStyle;
}

export const DEFAULT_STYLE: CharacterStyle = {
  top: 'tank_white',
  pants: 'jeans_blue',
  headwear: 'none',
  build: 'athletic',
  skinTone: '#6d4428',
};

export const SKIN_TONES = [
  { id: 'classic', label: 'Classic', hex: '#6d4428' },
  { id: 'warm', label: 'Warm', hex: '#8b5a36' },
  { id: 'deep', label: 'Deep', hex: '#4f2f1a' },
  { id: 'bronze', label: 'Bronze', hex: '#a36e44' },
];
