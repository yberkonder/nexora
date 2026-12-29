import { describe, expect, it } from 'vitest';
import { StylusCapabilityDetector } from '../detector';

describe('StylusCapabilityDetector', () => {
  it('never spoofs squeeze or hapticFeedback as supported', () => {
    const detector = new StylusCapabilityDetector();
    const caps = detector.getCapabilities();
    expect(caps.squeeze).toBe('unsupported');
    expect(caps.hapticFeedback).toBe('unsupported');
    expect(caps.barrelRoll).not.toBe('supported');
    expect(caps.hover).not.toBe('supported');
  });

  it('promotes penInput, pressure, and tilt only after genuine pen evidence', () => {
    const detector = new StylusCapabilityDetector({
      pointerEvents: 'supported',
      penInput: 'unverified',
      pressure: 'unverified',
      tilt: 'unverified',
      coalescedEvents: 'supported',
      predictedEvents: 'unsupported',
      hover: 'unverified',
      barrelRoll: 'unverified',
      squeeze: 'unsupported',
      hapticFeedback: 'unsupported',
    });

    // Mouse event should NOT verify pen capabilities
    detector.observePointerEvent({
      pointerType: 'mouse',
      pressure: 0.5,
      tiltX: 0,
      tiltY: 0,
      buttons: 1,
      eventType: 'pointerdown',
    });
    expect(detector.getCapabilities().penInput).toBe('unverified');
    expect(detector.getCapabilities().pressure).toBe('unverified');

    // Pen event with default pressure 0.5 and zero tilt verifies penInput only
    detector.observePointerEvent({
      pointerType: 'pen',
      pressure: 0.5,
      tiltX: 0,
      tiltY: 0,
      buttons: 1,
      eventType: 'pointerdown',
    });
    expect(detector.getCapabilities().penInput).toBe('supported');
    expect(detector.getCapabilities().pressure).toBe('unverified');
    expect(detector.getCapabilities().tilt).toBe('unverified');

    // Genuine variable pressure + tilt verifies both
    detector.observePointerEvent({
      pointerType: 'pen',
      pressure: 0.72,
      tiltX: 18,
      tiltY: -6,
      buttons: 1,
      eventType: 'pointermove',
      coalescedCount: 4,
    });
    const caps = detector.getCapabilities();
    expect(caps.pressure).toBe('supported');
    expect(caps.tilt).toBe('supported');
    expect(caps.hover).toBe('unverified');
    expect(caps.barrelRoll).toBe('unverified');
    expect(caps.squeeze).toBe('unsupported');
    expect(caps.hapticFeedback).toBe('unsupported');

    const telemetry = detector.getTelemetry();
    expect(telemetry.pointerType).toBe('pen');
    expect(telemetry.pressure).toBeCloseTo(0.72);
    expect(telemetry.coalescedCount).toBe(4);
  });

  it('tracks hover and barrel roll only when real signals arrive', () => {
    const detector = new StylusCapabilityDetector({
      pointerEvents: 'supported',
      penInput: 'unverified',
      pressure: 'unverified',
      tilt: 'unverified',
      coalescedEvents: 'supported',
      predictedEvents: 'unsupported',
      hover: 'unverified',
      barrelRoll: 'unverified',
      squeeze: 'unsupported',
      hapticFeedback: 'unsupported',
    });

    detector.observePointerEvent({
      pointerType: 'pen',
      pressure: 0,
      tiltX: 5,
      tiltY: 2,
      twist: 45,
      buttons: 0,
      eventType: 'pointermove',
    });

    expect(detector.getCapabilities().hover).toBe('supported');
    expect(detector.getCapabilities().barrelRoll).toBe('supported');
    expect(detector.getTelemetry().isHovering).toBe(true);
    expect(detector.getTelemetry().twist).toBe(45);
  });

  it('counts rejected palm events', () => {
    const detector = new StylusCapabilityDetector();
    detector.incrementRejectedPalm();
    detector.incrementRejectedPalm();
    expect(detector.getTelemetry().rejectedPalmEvents).toBe(2);
  });
});
