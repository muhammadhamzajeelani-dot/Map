import React, { useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Car,
  Flame,
  Octagon,
  Volume2,
} from 'lucide-react';

interface TouchControlsProps {
  inVehicle: boolean;
  inBike: boolean;
  nearVehicle: boolean;
  nearIsBike: boolean;
  compactLandscape: boolean;
  onInput: (x: number, y: number, sprint: boolean, jump: boolean) => void;
  onEnterExit: () => void;
  onHorn: () => void;
}

type DriveBtnKey = 'left' | 'right' | 'gas' | 'brake' | 'boost' | 'drift';

/**
 * Multi-touch & pointer controller:
 * - On foot: virtual left joystick + Run / Jump / Ride Bike buttons.
 * - Driving (Bike / Car): dedicated tactile Left / Right steer buttons + Gas / Brake / Nitro / Drift buttons.
 * - Tracks touch identifiers independently AND supports mouse/pointer events so every button works on both
 *   mobile touchscreens and desktop previews with zero React re-renders during presses.
 */
export const TouchControls: React.FC<TouchControlsProps> = ({
  inVehicle,
  inBike,
  nearVehicle,
  nearIsBike,
  compactLandscape,
  onInput,
  onEnterExit,
  onHorn,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const sprintBtnRef = useRef<HTMLButtonElement | null>(null);
  const jumpBtnRef = useRef<HTMLButtonElement | null>(null);

  const leftBtnRef = useRef<HTMLButtonElement | null>(null);
  const rightBtnRef = useRef<HTMLButtonElement | null>(null);
  const gasBtnRef = useRef<HTMLButtonElement | null>(null);
  const brakeBtnRef = useRef<HTMLButtonElement | null>(null);
  const boostBtnRef = useRef<HTMLButtonElement | null>(null);
  const driftBtnRef = useRef<HTMLButtonElement | null>(null);

  const onInputRef = useRef(onInput);
  onInputRef.current = onInput;

  const footStateRef = useRef({ x: 0, y: 0, sprint: false, jump: false });
  const footIdsRef = useRef<{ pad: number | null; sprint: number | null; jump: number | null }>({
    pad: null,
    sprint: null,
    jump: null,
  });

  const driveStateRef = useRef<Record<DriveBtnKey, boolean>>({
    left: false,
    right: false,
    gas: false,
    brake: false,
    boost: false,
    drift: false,
  });

  const emitFoot = () => {
    const s = footStateRef.current;
    onInputRef.current(s.x, s.y, s.sprint, s.jump);
  };

  const emitDrive = () => {
    const s = driveStateRef.current;
    const x = (s.right ? 1 : 0) - (s.left ? 1 : 0);
    const y = (s.brake ? 1 : 0) - (s.gas ? 1 : 0);
    onInputRef.current(x, y, s.boost, s.drift);
  };

  // On-foot virtual joystick + Run/Jump multi-touch binding
  useEffect(() => {
    if (inVehicle) {
      footStateRef.current = { x: 0, y: 0, sprint: false, jump: false };
      footIdsRef.current = { pad: null, sprint: null, jump: null };
      return;
    }

    const pad = padRef.current;
    const sprintBtn = sprintBtnRef.current;
    const jumpBtn = jumpBtnRef.current;
    if (!pad || !sprintBtn || !jumpBtn) return;

    const maxR = compactLandscape ? 32 : 38;

    const updatePadFromTouch = (touch: Touch) => {
      const rect = pad.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = touch.clientX - cx;
      let dy = touch.clientY - cy;
      const len = Math.hypot(dx, dy);
      if (len > maxR) {
        dx = (dx / len) * maxR;
        dy = (dy / len) * maxR;
      }
      footStateRef.current.x = dx / maxR;
      footStateRef.current.y = dy / maxR;
      if (knobRef.current) {
        knobRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      }
      emitFoot();
    };

    const resetPad = () => {
      footIdsRef.current.pad = null;
      footStateRef.current.x = 0;
      footStateRef.current.y = 0;
      if (knobRef.current) {
        knobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
      }
      emitFoot();
    };

    const findTouch = (list: TouchList, id: number): Touch | null => {
      for (let i = 0; i < list.length; i++) {
        if (list[i].identifier === id) return list[i];
      }
      return null;
    };

    const onPadStart = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (footIdsRef.current.pad !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      footIdsRef.current.pad = t.identifier;
      updatePadFromTouch(t);
    };

    const onPadMove = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const id = footIdsRef.current.pad;
      if (id === null) return;
      const t = findTouch(e.touches, id);
      if (t) updatePadFromTouch(t);
    };

    const onPadEnd = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const id = footIdsRef.current.pad;
      if (id === null) return;
      if (findTouch(e.changedTouches, id)) resetPad();
    };

    const onHoldMove = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const onSprintStart = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (footIdsRef.current.sprint !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      footIdsRef.current.sprint = t.identifier;
      footStateRef.current.sprint = true;
      sprintBtn.style.opacity = '0.78';
      emitFoot();
    };

    const onSprintEnd = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const id = footIdsRef.current.sprint;
      if (id !== null && findTouch(e.changedTouches, id)) {
        footIdsRef.current.sprint = null;
        footStateRef.current.sprint = false;
        sprintBtn.style.opacity = '1';
        emitFoot();
      }
    };

    const onJumpStart = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (footIdsRef.current.jump !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      footIdsRef.current.jump = t.identifier;
      footStateRef.current.jump = true;
      jumpBtn.style.opacity = '0.78';
      emitFoot();
    };

    const onJumpEnd = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const id = footIdsRef.current.jump;
      if (id !== null && findTouch(e.changedTouches, id)) {
        footIdsRef.current.jump = null;
        footStateRef.current.jump = false;
        jumpBtn.style.opacity = '1';
        emitFoot();
      }
    };

    const opts: AddEventListenerOptions = { passive: false };
    pad.addEventListener('touchstart', onPadStart, opts);
    pad.addEventListener('touchmove', onPadMove, opts);
    pad.addEventListener('touchend', onPadEnd, opts);
    pad.addEventListener('touchcancel', onPadEnd, opts);

    sprintBtn.addEventListener('touchstart', onSprintStart, opts);
    sprintBtn.addEventListener('touchmove', onHoldMove, opts);
    sprintBtn.addEventListener('touchend', onSprintEnd, opts);
    sprintBtn.addEventListener('touchcancel', onSprintEnd, opts);

    jumpBtn.addEventListener('touchstart', onJumpStart, opts);
    jumpBtn.addEventListener('touchmove', onHoldMove, opts);
    jumpBtn.addEventListener('touchend', onJumpEnd, opts);
    jumpBtn.addEventListener('touchcancel', onJumpEnd, opts);

    return () => {
      pad.removeEventListener('touchstart', onPadStart);
      pad.removeEventListener('touchmove', onPadMove);
      pad.removeEventListener('touchend', onPadEnd);
      pad.removeEventListener('touchcancel', onPadEnd);

      sprintBtn.removeEventListener('touchstart', onSprintStart);
      sprintBtn.removeEventListener('touchmove', onHoldMove);
      sprintBtn.removeEventListener('touchend', onSprintEnd);
      sprintBtn.removeEventListener('touchcancel', onSprintEnd);

      jumpBtn.removeEventListener('touchstart', onJumpStart);
      jumpBtn.removeEventListener('touchmove', onHoldMove);
      jumpBtn.removeEventListener('touchend', onJumpEnd);
      jumpBtn.removeEventListener('touchcancel', onJumpEnd);

      footStateRef.current = { x: 0, y: 0, sprint: false, jump: false };
      emitFoot();
    };
  }, [inVehicle, compactLandscape]);

  // Dedicated driving buttons (multi-touch + mouse/pointer)
  useEffect(() => {
    if (!inVehicle) {
      driveStateRef.current = {
        left: false,
        right: false,
        gas: false,
        brake: false,
        boost: false,
        drift: false,
      };
      return;
    }

    const refs: Array<[DriveBtnKey, HTMLButtonElement | null]> = [
      ['left', leftBtnRef.current],
      ['right', rightBtnRef.current],
      ['gas', gasBtnRef.current],
      ['brake', brakeBtnRef.current],
      ['boost', boostBtnRef.current],
      ['drift', driftBtnRef.current],
    ];

    const cleanups: Array<() => void> = [];

    for (const [key, el] of refs) {
      if (!el) continue;

      const activePointers = new Set<number>();
      const activeTouches = new Set<number>();

      const syncVisual = () => {
        const active = activePointers.size > 0 || activeTouches.size > 0;
        driveStateRef.current[key] = active;
        el.style.transform = active ? 'scale(0.93)' : 'scale(1)';
        el.style.filter = active ? 'brightness(1.22)' : 'none';
        emitDrive();
      };

      const onTouchStart = (e: TouchEvent) => {
        e.preventDefault();
        e.stopPropagation();
        for (let i = 0; i < e.changedTouches.length; i++) {
          activeTouches.add(e.changedTouches[i].identifier);
        }
        syncVisual();
      };
      const onTouchMove = (e: TouchEvent) => {
        e.preventDefault();
        e.stopPropagation();
      };
      const onTouchEnd = (e: TouchEvent) => {
        e.preventDefault();
        e.stopPropagation();
        for (let i = 0; i < e.changedTouches.length; i++) {
          activeTouches.delete(e.changedTouches[i].identifier);
        }
        syncVisual();
      };

      const onPointerDown = (e: PointerEvent) => {
        if (e.pointerType === 'touch') return; // already handled with multi-touch above
        e.preventDefault();
        e.stopPropagation();
        activePointers.add(e.pointerId);
        syncVisual();
      };
      const onPointerUp = (e: PointerEvent) => {
        if (e.pointerType === 'touch') return;
        activePointers.delete(e.pointerId);
        syncVisual();
      };

      const opts: AddEventListenerOptions = { passive: false };
      el.addEventListener('touchstart', onTouchStart, opts);
      el.addEventListener('touchmove', onTouchMove, opts);
      el.addEventListener('touchend', onTouchEnd, opts);
      el.addEventListener('touchcancel', onTouchEnd, opts);
      el.addEventListener('pointerdown', onPointerDown);
      el.addEventListener('pointerup', onPointerUp);
      el.addEventListener('pointerleave', onPointerUp);
      el.addEventListener('pointercancel', onPointerUp);

      cleanups.push(() => {
        el.removeEventListener('touchstart', onTouchStart);
        el.removeEventListener('touchmove', onTouchMove);
        el.removeEventListener('touchend', onTouchEnd);
        el.removeEventListener('touchcancel', onTouchEnd);
        el.removeEventListener('pointerdown', onPointerDown);
        el.removeEventListener('pointerup', onPointerUp);
        el.removeEventListener('pointerleave', onPointerUp);
        el.removeEventListener('pointercancel', onPointerUp);
      });
    }

    return () => {
      cleanups.forEach((fn) => fn());
      driveStateRef.current = {
        left: false,
        right: false,
        gas: false,
        brake: false,
        boost: false,
        drift: false,
      };
      emitDrive();
    };
  }, [inVehicle]);

  const padSize = compactLandscape ? 'h-24 w-24' : 'h-28 w-28';
  const knobSize = compactLandscape ? 'h-10 w-10' : 'h-12 w-12';
  const actSize = compactLandscape ? 'h-12 w-12 text-[11px]' : 'h-14 w-14 text-xs';

  const steerSize = compactLandscape ? 'h-14 w-16' : 'h-16 w-20';
  const pedalSize = compactLandscape ? 'h-14 w-16 text-xs' : 'h-20 w-20 text-xs';
  const auxSize = compactLandscape ? 'h-11 px-3 text-[11px]' : 'h-12 px-3.5 text-xs';

  const actionLabel = inVehicle ? (inBike ? 'Exit Bike' : 'Exit') : nearIsBike ? 'Ride Bike' : 'Drive';
  const ActionIcon = (inVehicle ? inBike : nearIsBike) ? Bike : Car;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-20 flex items-end justify-between"
      style={{
        bottom: 'max(14px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(14px, env(safe-area-inset-left))',
        paddingRight: 'max(14px, env(safe-area-inset-right))',
        touchAction: 'none',
      }}
    >
      {/* Left Thumb Zone */}
      {inVehicle ? (
        <div className="pointer-events-auto flex items-center gap-2.5" style={{ touchAction: 'none' }}>
          <button
            ref={leftBtnRef}
            type="button"
            aria-label="Steer Left"
            style={{ touchAction: 'none' }}
            className={`flex ${steerSize} items-center justify-center rounded-xl bg-[#14161c]/88 text-cyan-200 border-2 border-cyan-400/45 shadow-lg select-none transition-transform`}
          >
            <ArrowLeft className="h-7 w-7" />
          </button>
          <button
            ref={rightBtnRef}
            type="button"
            aria-label="Steer Right"
            style={{ touchAction: 'none' }}
            className={`flex ${steerSize} items-center justify-center rounded-xl bg-[#14161c]/88 text-cyan-200 border-2 border-cyan-400/45 shadow-lg select-none transition-transform`}
          >
            <ArrowRight className="h-7 w-7" />
          </button>
        </div>
      ) : (
        <div
          ref={padRef}
          style={{ touchAction: 'none' }}
          className={`pointer-events-auto relative flex ${padSize} items-center justify-center rounded-full bg-black/45 border-2 border-white/25`}
        >
          <div
            ref={knobRef}
            style={{ transform: 'translate3d(0px, 0px, 0)', willChange: 'transform' }}
            className={`${knobSize} rounded-full bg-white/80 shadow-md pointer-events-none`}
          />
        </div>
      )}

      {/* Right Thumb Zone */}
      <div className="pointer-events-auto flex flex-col items-end gap-2" style={{ touchAction: 'none' }}>
        {/* Utility Action Strip (Horn + Ride/Exit Bike) */}
        <div className="flex items-center gap-2">
          {inVehicle && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onHorn();
              }}
              aria-label="Horn"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#18161a]/90 text-amber-300 border border-white/25 active:scale-95"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          )}
          {(inVehicle || nearVehicle) && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onEnterExit();
              }}
              className={`flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white border border-white/25 active:scale-95 whitespace-nowrap shadow-md ${
                inVehicle
                  ? 'bg-rose-700/95'
                  : nearIsBike
                  ? 'bg-cyan-600/95'
                  : 'bg-emerald-700/95'
              }`}
            >
              <ActionIcon className="h-4 w-4" />
              {actionLabel}
            </button>
          )}
        </div>

        {/* Driving Pedals vs On-Foot Actions */}
        {inVehicle ? (
          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              <button
                ref={boostBtnRef}
                type="button"
                aria-label="Nitro Boost"
                style={{ touchAction: 'none' }}
                className={`flex ${auxSize} items-center gap-1 rounded-xl bg-amber-500/95 font-bold text-stone-950 border-2 border-amber-200/70 shadow-lg select-none`}
              >
                <Flame className="h-4 w-4" />
                Nitro
              </button>
              <button
                ref={driftBtnRef}
                type="button"
                aria-label="Drift"
                style={{ touchAction: 'none' }}
                className={`flex ${auxSize} items-center justify-center rounded-xl bg-fuchsia-700/92 font-bold text-white border-2 border-fuchsia-300/55 shadow-lg select-none`}
              >
                Drift
              </button>
            </div>
            <div className="flex items-end gap-2.5">
              <button
                ref={brakeBtnRef}
                type="button"
                aria-label="Brake or Reverse"
                style={{ touchAction: 'none' }}
                className={`flex ${pedalSize} flex-col items-center justify-center gap-1 rounded-2xl bg-rose-700/90 font-bold tracking-wide text-white border-2 border-rose-300/55 shadow-lg select-none`}
              >
                <Octagon className="h-5 w-5" />
                <span>Brake</span>
              </button>
              <button
                ref={gasBtnRef}
                type="button"
                aria-label="Accelerate"
                style={{ touchAction: 'none' }}
                className={`flex ${pedalSize} flex-col items-center justify-center gap-1 rounded-2xl bg-emerald-600/95 font-bold tracking-wide text-white border-2 border-emerald-200/65 shadow-lg select-none`}
              >
                <span className="text-lg leading-none">▲</span>
                <span>Gas</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            <button
              ref={sprintBtnRef}
              type="button"
              onPointerDown={(e) => {
                if (e.pointerType === 'touch') return;
                e.preventDefault();
                footStateRef.current.sprint = true;
                emitFoot();
              }}
              onPointerUp={(e) => {
                if (e.pointerType === 'touch') return;
                footStateRef.current.sprint = false;
                emitFoot();
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'touch') return;
                footStateRef.current.sprint = false;
                emitFoot();
              }}
              style={{ touchAction: 'none' }}
              className={`flex ${actSize} items-center justify-center rounded-full bg-amber-500 font-bold text-stone-950 border-2 border-white/25 shadow-lg`}
            >
              Run
            </button>
            <button
              ref={jumpBtnRef}
              type="button"
              onPointerDown={(e) => {
                if (e.pointerType === 'touch') return;
                e.preventDefault();
                footStateRef.current.jump = true;
                emitFoot();
              }}
              onPointerUp={(e) => {
                if (e.pointerType === 'touch') return;
                footStateRef.current.jump = false;
                emitFoot();
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'touch') return;
                footStateRef.current.jump = false;
                emitFoot();
              }}
              style={{ touchAction: 'none' }}
              className={`flex ${actSize} items-center justify-center rounded-full bg-[#18161a]/92 font-bold text-white border-2 border-white/30 shadow-lg`}
            >
              Jump
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
