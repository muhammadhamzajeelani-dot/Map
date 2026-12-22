import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bike,
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  Gamepad2,
  Home,
  Moon,
  Shirt,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GroveCityEngine } from './game/engine';
import { DEFAULT_STYLE, type CharacterStyle, type HudSnapshot, type TimeOfDay } from './game/types';
import { Minimap } from './components/Minimap';
import { StylePanel } from './components/StylePanel';
import { TouchControls } from './components/TouchControls';

const INITIAL_HUD: HudSnapshot = {
  started: false,
  cash: 350,
  respect: 5,
  health: 100,
  stamina: 100,
  speedKmh: 0,
  inVehicle: false,
  inBike: false,
  vehicleName: '',
  nearVehicle: false,
  nearIsBike: false,
  nearVehicleName: '',
  nearSpray: false,
  district: 'Grove Cul-de-Sac',
  missionsCompleted: 0,
  missionTitle: 'Welcome Home Run',
  missionSubtitle: 'Head west to the Downtown Plaza fountain',
  missionDistance: 140,
  tokensCollected: 0,
  tokensTotal: 12,
  bestJump: 0,
  toastText: '',
  toastSub: '',
  timeOfDay: 'golden',
  cameraMode: 'follow',
  muted: false,
  playerX: 122,
  playerZ: 20,
  playerYaw: -Math.PI / 2,
  missionX: -15,
  missionZ: 2,
  radarEntities: [],
};

function detectLayout() {
  const isTouch =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
  const h = typeof window !== 'undefined' ? window.innerHeight : 800;
  const w = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const isLandscape = w > h;
  const compactLandscape = isLandscape && h < 520;
  return { isTouch, compactLandscape };
}

export default function App() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GroveCityEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [roadData, setRoadData] = useState<{
    roads: Array<{ x1: number; z1: number; x2: number; z2: number; width: number }>;
    cul: { x: number; z: number; radius: number };
  }>({ roads: [], cul: { x: 132, z: 20, radius: 19 } });
  const [styleOpen, setStyleOpen] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [touchPref, setTouchPref] = useState<boolean | null>(null);
  const [charStyle, setCharStyle] = useState<CharacterStyle>(DEFAULT_STYLE);
  const [layout, setLayout] = useState(detectLayout);

  useEffect(() => {
    const update = () => setLayout(detectLayout());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);

  // Global pinch-to-zoom & Safari gesture blocker so Joystick + Run multi-touch NEVER zooms or freezes the screen
  useEffect(() => {
    const preventZoom = (e: Event) => {
      e.preventDefault();
    };
    const preventMultiTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    };
    const opts: AddEventListenerOptions = { passive: false };
    document.addEventListener('gesturestart', preventZoom, opts);
    document.addEventListener('gesturechange', preventZoom, opts);
    document.addEventListener('gestureend', preventZoom, opts);
    document.addEventListener('touchmove', preventMultiTouchMove, opts);
    return () => {
      document.removeEventListener('gesturestart', preventZoom);
      document.removeEventListener('gesturechange', preventZoom);
      document.removeEventListener('gestureend', preventZoom);
      document.removeEventListener('touchmove', preventMultiTouchMove);
    };
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new GroveCityEngine(el, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onRoadData: (roads, cul) => setRoadData({ roads, cul }),
    });
    engineRef.current = engine;
    setCharStyle(engine.getSavedStyle());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') setStyleOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, []);

  const handleStyleChange = (next: CharacterStyle) => {
    setCharStyle(next);
    engineRef.current?.updateStyle(next);
  };

  const handleTouchInput = useCallback((x: number, y: number, sprint: boolean, jump: boolean) => {
    engineRef.current?.setTouchInput(x, y, sprint, jump);
  }, []);

  const handleEnterExit = useCallback(() => {
    engineRef.current?.triggerEnterExitCar();
  }, []);

  const handleHorn = useCallback(() => {
    engineRef.current?.triggerHorn();
  }, []);

  const cycleTimeOfDay = () => {
    const next: TimeOfDay = hud.timeOfDay === 'morning' ? 'golden' : hud.timeOfDay === 'golden' ? 'night' : 'morning';
    engineRef.current?.setTimeOfDay(next);
  };

  const timeOptions: Array<{ id: TimeOfDay; label: string; icon: React.ReactNode }> = [
    { id: 'morning', label: 'Morning', icon: <Sun className="h-3.5 w-3.5" /> },
    { id: 'golden', label: 'Golden', icon: <Sunset className="h-3.5 w-3.5" /> },
    { id: 'night', label: 'Night', icon: <Moon className="h-3.5 w-3.5" /> },
  ];

  // Always show on touch devices; auto-show dedicated driving touch buttons when riding/driving
  const showTouch = touchPref !== null ? touchPref : layout.isTouch || hud.inVehicle;
  const isCompact = layout.compactLandscape || layout.isTouch;
  const CurrentTimeIcon =
    hud.timeOfDay === 'morning' ? Sun : hud.timeOfDay === 'golden' ? Sunset : Moon;

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 h-[100dvh] w-full overflow-hidden bg-[#161418] text-stone-100"
      style={{ touchAction: 'none' }}
    >
      {/* Dedicated WebGL canvas mount — never torn down by HUD state updates */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Title Screen Overlay over Live Orbiting Grove City */}
      {!hud.started && (
        <div
          className={`pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-between px-6 bg-gradient-to-t from-black/75 via-black/15 to-black/35 ${
            layout.compactLandscape ? 'py-5' : 'py-12'
          }`}
        >
          <div className="text-center">
            <h1
              className={`font-display font-bold tracking-tight text-white drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)] ${
                layout.compactLandscape ? 'text-4xl sm:text-5xl' : 'text-6xl sm:text-7xl'
              }`}
            >
              Grove City Streets
            </h1>
            <p className="mt-1.5 text-xs font-medium text-amber-200 drop-shadow sm:text-sm">
              Open-World City · Cyberpunk Bike · Touch Controls
            </p>
          </div>

          <div className="pointer-events-auto flex flex-col items-center gap-3">
            <button
              onClick={() => engineRef.current?.startGame()}
              className={`rounded-lg bg-emerald-600 font-display font-bold tracking-wide text-white shadow-xl transition-transform hover:scale-[1.03] hover:bg-emerald-500 active:scale-[0.98] whitespace-nowrap ${
                layout.compactLandscape ? 'px-8 py-2.5 text-xl' : 'px-10 py-3.5 text-2xl'
              }`}
            >
              Play Now
            </button>
            {!showTouch && (
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-stone-200 drop-shadow">
                <span>WASD Move / Drive</span>
                <span aria-hidden="true">·</span>
                <span>F Enter Car</span>
                <span aria-hidden="true">·</span>
                <span>Space Jump / Drift</span>
                <span aria-hidden="true">·</span>
                <span>Shift Sprint / Boost</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Active Gameplay HUD */}
      {hud.started && (
        <>
          {/* Top-Left HUD — ultra-compact single strip on mobile/landscape so screen stays wide open! */}
          <div
            className="pointer-events-none fixed z-20 flex flex-col gap-1.5"
            style={{
              top: 'max(8px, env(safe-area-inset-top))',
              left: 'max(10px, env(safe-area-inset-left))',
            }}
          >
            {isCompact ? (
              <div className="flex items-center gap-2.5 rounded-lg bg-[#141416]/82 px-2.5 py-1.5 border border-white/12 shadow">
                <span className="font-mono text-sm font-bold tabular-nums text-emerald-400">
                  ${hud.cash.toLocaleString()}
                </span>
                <span aria-hidden="true" className="text-stone-500 text-xs">·</span>
                <div className="flex w-16 flex-col gap-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div className="h-full bg-rose-500" style={{ width: `${hud.health}%` }} />
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
                    <div className="h-full bg-sky-400" style={{ width: `${hud.stamina}%` }} />
                  </div>
                </div>
                <span aria-hidden="true" className="text-stone-500 text-xs">·</span>
                <span className="text-[11px] font-medium text-amber-300 max-w-[110px] truncate">
                  {hud.inVehicle ? `${hud.speedKmh} km/h` : hud.district}
                </span>
                <span aria-hidden="true" className="text-stone-500 text-xs">·</span>
                <span className="font-mono text-[11px] tabular-nums text-amber-200">{hud.missionDistance}m</span>
              </div>
            ) : (
              <>
                <div className="rounded-lg bg-[#141416]/85 px-3.5 py-2.5 border border-white/12 shadow-lg">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-2xl font-bold tabular-nums text-emerald-400">
                      ${hud.cash.toLocaleString()}
                    </span>
                    <span className="text-xs font-medium text-stone-400">Respect {hud.respect}%</span>
                  </div>
                  <div className="mt-2 flex w-48 flex-col gap-1.5">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                      <div className="h-full bg-rose-500 transition-all duration-150" style={{ width: `${hud.health}%` }} />
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
                      <div className="h-full bg-sky-400 transition-all duration-100" style={{ width: `${hud.stamina}%` }} />
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-[11px] text-stone-300">
                    <span className="font-medium text-amber-300">{hud.district}</span>
                    <span aria-hidden="true" className="text-stone-500">·</span>
                    <span className="font-mono tabular-nums">{hud.tokensCollected}/{hud.tokensTotal} Tokens</span>
                  </div>
                </div>

                <div className="max-w-[260px] rounded-lg bg-[#141416]/82 px-3 py-2 border border-amber-400/30">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-amber-300 truncate">{hud.missionTitle}</span>
                    <span className="font-mono text-[11px] tabular-nums text-stone-200 shrink-0">{hud.missionDistance}m</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-stone-300 leading-snug">{hud.missionSubtitle}</p>
                </div>
              </>
            )}
          </div>

          {/* Top-Right Utility Row (+ compact radar below it on mobile/landscape so buttons never collide!) */}
          <div
            className="pointer-events-auto fixed z-20 flex flex-col items-end gap-2"
            style={{
              top: 'max(8px, env(safe-area-inset-top))',
              right: 'max(10px, env(safe-area-inset-right))',
            }}
          >
            <div className="flex items-center gap-1.5">
              {isCompact && (
                <>
                  <button
                    onClick={cycleTimeOfDay}
                    aria-label="Change time of day"
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#141416]/82 text-amber-300 border border-white/12"
                  >
                    <CurrentTimeIcon className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => engineRef.current?.cycleCameraMode()}
                    aria-label="Switch camera view"
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#141416]/82 text-sky-300 border border-white/12"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                </>
              )}
              {!layout.isTouch && (
                <button
                  onClick={() => setTouchPref((v) => !(v !== null ? v : hud.inVehicle))}
                  title={showTouch ? 'Hide touch buttons' : 'Show touch buttons'}
                  aria-label={showTouch ? 'Hide touch buttons' : 'Show touch buttons'}
                  className={`flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium border transition-colors whitespace-nowrap ${
                    showTouch
                      ? 'bg-cyan-700/90 text-white border-cyan-400/60'
                      : 'bg-[#141416]/82 text-stone-200 border-white/12 hover:bg-[#1f1f24]'
                  }`}
                >
                  <Gamepad2 className="h-3.5 w-3.5" />
                  {!layout.compactLandscape && 'Touch'}
                </button>
              )}
              <button
                onClick={() => setStyleOpen((v) => !v)}
                className={`flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium border transition-colors whitespace-nowrap ${
                  styleOpen
                    ? 'bg-emerald-700 text-white border-emerald-500'
                    : 'bg-[#141416]/82 text-stone-200 border-white/12 hover:bg-[#1f1f24]'
                }`}
              >
                <Shirt className="h-3.5 w-3.5" />
                {!layout.compactLandscape && 'Style'}
              </button>
              <button
                onClick={() => engineRef.current?.respawnAtGrove()}
                title="Return to Grove St."
                aria-label="Return to Grove Street"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#141416]/82 text-stone-200 border border-white/12 hover:bg-[#1f1f24] transition-colors"
              >
                <Home className="h-4 w-4" />
              </button>
              <button
                onClick={() => engineRef.current?.toggleMute()}
                title={hud.muted ? 'Unmute' : 'Mute'}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#141416]/82 text-stone-200 border border-white/12 hover:bg-[#1f1f24] transition-colors"
              >
                {hud.muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>

            {/* Mobile/Landscape compact radar pinned safely under top-right buttons */}
            {isCompact && !styleOpen && (
              <div className="pointer-events-none mt-0.5">
                <Minimap
                  size={layout.compactLandscape ? 82 : 96}
                  roads={roadData.roads}
                  culDeSac={roadData.cul}
                  playerX={hud.playerX}
                  playerZ={hud.playerZ}
                  playerYaw={hud.playerYaw}
                  missionX={hud.missionX}
                  missionZ={hud.missionZ}
                  missionDistance={hud.missionDistance}
                  entities={hud.radarEntities}
                />
              </div>
            )}

            {/* CJ Wardrobe Drawer (scrollable on short landscape screens) */}
            {styleOpen && (
              <div className="max-h-[75dvh] overflow-y-auto rounded-xl">
                <StylePanel
                  style={charStyle}
                  onChange={handleStyleChange}
                  onClose={() => setStyleOpen(false)}
                />
              </div>
            )}
          </div>

          {/* Center-Top Event Toast */}
          {hud.toastText && (
            <div
              className="pointer-events-none fixed left-1/2 z-30 -translate-x-1/2 text-center"
              style={{ top: layout.compactLandscape ? 'max(48px, env(safe-area-inset-top))' : '20px' }}
            >
              <div className="rounded-lg bg-[#141416]/90 px-4 py-1.5 border border-amber-400/40 shadow-xl">
                <p className={`font-display font-bold tracking-wide text-amber-300 whitespace-nowrap ${layout.compactLandscape ? 'text-lg' : 'text-2xl'}`}>
                  {hud.toastText}
                </p>
                {hud.toastSub && (
                  <p className="text-[11px] font-medium text-stone-200 whitespace-nowrap">{hud.toastSub}</p>
                )}
              </div>
            </div>
          )}

          {/* Contextual Vehicle Entry Prompt (Desktop Only) */}
          {!showTouch && hud.nearVehicle && !hud.inVehicle && (
            <div className="pointer-events-auto fixed bottom-24 left-1/2 z-20 -translate-x-1/2">
              <button
                onClick={() => engineRef.current?.triggerEnterExitCar()}
                className={`flex items-center gap-2 rounded-lg bg-[#141416]/92 px-4 py-2 text-xs font-semibold text-white border shadow-lg transition-colors whitespace-nowrap ${
                  hud.nearIsBike
                    ? 'border-cyan-400/70 hover:bg-cyan-800'
                    : 'border-emerald-400/50 hover:bg-emerald-800'
                }`}
              >
                {hud.nearIsBike ? (
                  <Bike className="h-4 w-4 text-cyan-300" />
                ) : (
                  <Car className="h-4 w-4 text-emerald-400" />
                )}
                Press F to {hud.nearIsBike ? 'ride' : 'drive'} {hud.nearVehicleName}
              </button>
            </div>
          )}

          {/* Desktop Bottom-Left Full Radar Minimap (lifts clear of Left/Right touch buttons when driving) */}
          {!isCompact && (
            <div
              className={`fixed left-4 z-20 transition-all ${
                showTouch ? 'bottom-32' : 'bottom-4'
              }`}
            >
              <Minimap
                size={148}
                roads={roadData.roads}
                culDeSac={roadData.cul}
                playerX={hud.playerX}
                playerZ={hud.playerZ}
                playerYaw={hud.playerYaw}
                missionX={hud.missionX}
                missionZ={hud.missionZ}
                missionDistance={hud.missionDistance}
                entities={hud.radarEntities}
              />
            </div>
          )}

          {/* Desktop Bottom-Right Vehicle Speedometer (lifts clear of Gas/Brake touch buttons) */}
          {!isCompact && hud.inVehicle && (
            <div
              className={`pointer-events-none fixed right-4 z-20 transition-all ${
                showTouch ? 'bottom-56' : 'bottom-4'
              }`}
            >
              <div
                className={`rounded-lg bg-[#141416]/88 px-4 py-2.5 text-right border shadow-lg ${
                  hud.inBike ? 'border-cyan-400/45' : 'border-white/12'
                }`}
              >
                <div className="flex items-baseline justify-end gap-1.5">
                  <span className={`font-mono text-3xl font-bold tabular-nums ${hud.inBike ? 'text-cyan-300' : 'text-white'}`}>
                    {hud.speedKmh}
                  </span>
                  <span className="text-[11px] font-medium text-stone-400">km/h</span>
                </div>
                <p className={`text-xs font-medium ${hud.inBike ? 'text-cyan-200' : 'text-amber-300'}`}>
                  {hud.vehicleName}
                </p>
              </div>
            </div>
          )}

          {/* Desktop Bottom-Center Collapsible Control Dock (kept clear of touch controls!) */}
          {!isCompact && !showTouch && (
            <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center">
              <button
                onClick={() => setDockOpen((v) => !v)}
                className="pointer-events-auto mb-1 flex items-center gap-1 rounded-t-md bg-[#141416]/85 px-2.5 py-1 text-[10px] font-medium text-stone-300 border border-b-0 border-white/12 hover:text-white transition-colors"
              >
                {dockOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
                {dockOpen ? 'Hide Controls' : 'Show Controls'}
              </button>

              {dockOpen && (
                <div className="pointer-events-auto flex items-center gap-3 rounded-xl bg-[#141416]/88 px-3.5 py-2 border border-white/12 shadow-xl">
                  <div className="flex items-center gap-1 rounded-lg bg-white/5 p-0.5">
                    {timeOptions.map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => engineRef.current?.setTimeOfDay(opt.id)}
                        className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          hud.timeOfDay === opt.id
                            ? 'bg-amber-500 text-stone-950'
                            : 'text-stone-300 hover:text-white'
                        }`}
                      >
                        {opt.icon}
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="h-5 w-px bg-white/12" aria-hidden="true" />

                  <button
                    onClick={() => engineRef.current?.cycleCameraMode()}
                    className="flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-medium text-stone-200 hover:bg-white/12 transition-colors whitespace-nowrap"
                  >
                    <Camera className="h-3.5 w-3.5 text-sky-400" />
                    Cam: {hud.cameraMode === 'follow' ? 'Follow' : hud.cameraMode === 'wide' ? 'Wide' : 'Low'}
                  </button>

                  {hud.inVehicle && (
                    <>
                      <div className="h-5 w-px bg-white/12" aria-hidden="true" />
                      <button
                        onClick={() => engineRef.current?.triggerHorn()}
                        className="flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-white/12 transition-colors whitespace-nowrap"
                      >
                        Horn (H)
                      </button>
                      <button
                        onClick={() => engineRef.current?.triggerEnterExitCar()}
                        className="flex items-center gap-1.5 rounded-lg bg-rose-700/90 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-600 transition-colors whitespace-nowrap"
                      >
                        Exit Car (F)
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Multi-Touch & Pointer Controls (always on touch devices + auto-shown driving buttons) */}
          {showTouch && (
            <TouchControls
              inVehicle={hud.inVehicle}
              inBike={hud.inBike}
              nearVehicle={hud.nearVehicle}
              nearIsBike={hud.nearIsBike}
              compactLandscape={layout.compactLandscape}
              onInput={handleTouchInput}
              onEnterExit={handleEnterExit}
              onHorn={handleHorn}
            />
          )}
        </>
      )}
    </div>
  );
}
