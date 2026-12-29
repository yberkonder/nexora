import type { StylusCapabilities, StylusTelemetry } from './types';

export interface PointerObservation {
  pointerType: string;
  pressure: number;
  tiltX: number;
  tiltY: number;
  twist?: number;
  buttons: number;
  eventType: string;
  coalescedCount?: number;
  timeStamp?: number;
}

export function detectInitialCapabilities(): StylusCapabilities {
  const hasPointerEvent = typeof window !== 'undefined' && 'PointerEvent' in window;
  const proto = hasPointerEvent ? window.PointerEvent.prototype : undefined;
  const hasCoalesced = Boolean(proto && 'getCoalescedEvents' in proto);
  const hasPredicted = Boolean(proto && 'getPredictedEvents' in proto);

  return {
    pointerEvents: hasPointerEvent ? 'supported' : 'unsupported',
    penInput: hasPointerEvent ? 'unverified' : 'unsupported',
    pressure: hasPointerEvent ? 'unverified' : 'unsupported',
    tilt: hasPointerEvent ? 'unverified' : 'unsupported',
    coalescedEvents: hasCoalesced ? 'supported' : 'unsupported',
    predictedEvents: hasPredicted ? 'supported' : 'unsupported',
    hover: hasPointerEvent ? 'unverified' : 'unsupported',
    barrelRoll: hasPointerEvent ? 'unverified' : 'unsupported',
    // Strictly never spoofed on iPad Safari Web
    squeeze: 'unsupported',
    hapticFeedback: 'unsupported',
  };
}

export function createInitialTelemetry(): StylusTelemetry {
  return {
    pointerType: 'none',
    pressure: 0,
    tiltX: 0,
    tiltY: 0,
    twist: 0,
    coalescedCount: 0,
    activePointers: 0,
    rejectedPalmEvents: 0,
    fps: 0,
    isHovering: false,
    lastEventTimestamp: 0,
  };
}

/**
 * Observes real runtime pointer events to promote 'unverified' capabilities
 * to 'supported' strictly when hardware/browser evidence arrives.
 */
export class StylusCapabilityDetector {
  private capabilities: StylusCapabilities;
  private telemetry: StylusTelemetry;

  constructor(initialCapabilities?: StylusCapabilities) {
    this.capabilities = initialCapabilities
      ? { ...initialCapabilities }
      : detectInitialCapabilities();
    this.telemetry = createInitialTelemetry();
  }

  public getCapabilities(): StylusCapabilities {
    return { ...this.capabilities };
  }

  public getTelemetry(): StylusTelemetry {
    return { ...this.telemetry };
  }

  public observePointerEvent(obs: PointerObservation): {
    capabilitiesChanged: boolean;
    capabilities: StylusCapabilities;
    telemetry: StylusTelemetry;
  } {
    let changed = false;

    const promote = (key: keyof StylusCapabilities) => {
      if (this.capabilities[key] === 'unverified') {
        this.capabilities[key] = 'supported';
        changed = true;
      }
    };

    const twist = obs.twist ?? 0;

    if (obs.pointerType === 'pen') {
      promote('penInput');

      // Default synthetic mouse/non-pressure values are typically 0 or 0.5
      if (obs.pressure > 0 && obs.pressure < 1 && obs.pressure !== 0.5) {
        promote('pressure');
      }

      if (obs.tiltX !== 0 || obs.tiltY !== 0) {
        promote('tilt');
      }

      if (twist !== 0) {
        promote('barrelRoll');
      }

      if (obs.eventType === 'pointermove' && obs.buttons === 0) {
        promote('hover');
        this.telemetry.isHovering = true;
      } else {
        this.telemetry.isHovering = false;
      }
    } else {
      this.telemetry.isHovering = false;
    }

    this.telemetry.pointerType = obs.pointerType;
    this.telemetry.pressure = obs.pressure;
    this.telemetry.tiltX = obs.tiltX;
    this.telemetry.tiltY = obs.tiltY;
    this.telemetry.twist = twist;
    if (obs.coalescedCount !== undefined) {
      this.telemetry.coalescedCount = obs.coalescedCount;
    }
    this.telemetry.lastEventTimestamp = obs.timeStamp ?? Date.now();

    return {
      capabilitiesChanged: changed,
      capabilities: this.getCapabilities(),
      telemetry: this.getTelemetry(),
    };
  }

  public setActivePointers(count: number): void {
    this.telemetry.activePointers = Math.max(0, count);
  }

  public incrementRejectedPalm(): void {
    this.telemetry.rejectedPalmEvents += 1;
  }

  public setFps(fps: number): void {
    this.telemetry.fps = fps;
  }

  public reset(): void {
    this.capabilities = detectInitialCapabilities();
    this.telemetry = createInitialTelemetry();
  }
}
