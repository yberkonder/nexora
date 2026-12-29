export type CapabilityState = 'supported' | 'unsupported' | 'unverified';

export interface StylusCapabilities {
  /** Standard Pointer Events API availability in browser */
  pointerEvents: CapabilityState;
  /** Verified when a real pointerType === 'pen' event has been received */
  penInput: CapabilityState;
  /** Verified when pen reports variable pressure (0 < p < 1 and p !== 0.5) */
  pressure: CapabilityState;
  /** Verified when pen reports non-zero tiltX or tiltY */
  tilt: CapabilityState;
  /** PointerEvent.prototype.getCoalescedEvents availability */
  coalescedEvents: CapabilityState;
  /** PointerEvent.prototype.getPredictedEvents availability */
  predictedEvents: CapabilityState;
  /** Verified only when a pen pointermove occurs with buttons === 0 */
  hover: CapabilityState;
  /** Verified only when a pen event reports non-zero twist (Barrel Roll) */
  barrelRoll: CapabilityState;
  /** Apple Pencil Pro Squeeze — unsupported on standard Safari Web */
  squeeze: CapabilityState;
  /** Native hardware haptic feedback — unsupported on iPad Safari Web */
  hapticFeedback: CapabilityState;
}

export interface StylusTelemetry {
  pointerType: string;
  pressure: number;
  tiltX: number;
  tiltY: number;
  twist: number;
  coalescedCount: number;
  activePointers: number;
  rejectedPalmEvents: number;
  fps: number;
  isHovering: boolean;
  lastEventTimestamp: number;
}

/**
 * Extension hooks for future Apple Pencil Pro / native bridge capabilities.
 * Adapters are strictly opt-in and only invoked when real hardware signals arrive.
 */
export interface StylusExtensionAdapters {
  onHover?: (x: number, y: number, tiltX: number, tiltY: number) => void;
  onSqueeze?: (phase: 'began' | 'changed' | 'ended') => void;
  onBarrelRoll?: (twistDegrees: number) => void;
  onHaptic?: (style: 'light' | 'medium' | 'selection') => void;
}
