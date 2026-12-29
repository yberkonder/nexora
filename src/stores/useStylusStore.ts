import { create } from 'zustand';
import {
  createInitialTelemetry,
  detectInitialCapabilities,
} from '../features/stylus/capabilities/detector';
import type { StylusCapabilities, StylusTelemetry } from '../features/stylus/capabilities/types';
import {
  DEFAULT_TOOL_CONFIG,
  type InputMode,
  type StrokeTool,
} from '../features/stylus/engine/types';

interface StylusState {
  tool: StrokeTool;
  color: string;
  width: number;
  opacity: number;
  eraserRadius: number;
  inputMode: InputMode;
  palmRejection: boolean;
  showDiagnostics: boolean;
  canUndo: boolean;
  canRedo: boolean;
  strokeCount: number;
  capabilities: StylusCapabilities;
  telemetry: StylusTelemetry;
  setTool: (tool: StrokeTool) => void;
  setColor: (color: string) => void;
  setWidth: (width: number) => void;
  setOpacity: (opacity: number) => void;
  setInputMode: (mode: InputMode) => void;
  setPalmRejection: (enabled: boolean) => void;
  setShowDiagnostics: (show: boolean) => void;
  setHistoryStatus: (canUndo: boolean, canRedo: boolean, strokeCount: number) => void;
  setCapabilities: (capabilities: StylusCapabilities) => void;
  setTelemetry: (telemetry: StylusTelemetry) => void;
}

export const useStylusStore = create<StylusState>((set) => ({
  tool: 'fountain',
  color: '#0F1B2D',
  width: DEFAULT_TOOL_CONFIG.fountain.width,
  opacity: DEFAULT_TOOL_CONFIG.fountain.opacity,
  eraserRadius: 16,
  inputMode: 'pencil-only',
  palmRejection: true,
  showDiagnostics: false,
  canUndo: false,
  canRedo: false,
  strokeCount: 0,
  capabilities: detectInitialCapabilities(),
  telemetry: createInitialTelemetry(),

  setTool: (tool) =>
    set((state) => {
      if (tool === 'eraser' || tool === 'lasso') {
        return { tool };
      }
      const preset = DEFAULT_TOOL_CONFIG[tool];
      const nextColor =
        tool === 'highlighter' && state.color === '#0F1B2D' ? '#FACC15' : state.color;
      return {
        tool,
        color:
          state.tool === 'highlighter' && tool !== 'highlighter' && state.color === '#FACC15'
            ? '#0F1B2D'
            : nextColor,
        width: preset.width,
        opacity: preset.opacity,
      };
    }),
  setColor: (color) => set({ color }),
  setWidth: (width) => set({ width }),
  setOpacity: (opacity) => set({ opacity }),
  setInputMode: (inputMode) => set({ inputMode }),
  setPalmRejection: (palmRejection) => set({ palmRejection }),
  setShowDiagnostics: (showDiagnostics) => set({ showDiagnostics }),
  setHistoryStatus: (canUndo, canRedo, strokeCount) => set({ canUndo, canRedo, strokeCount }),
  setCapabilities: (capabilities) => set({ capabilities }),
  setTelemetry: (telemetry) => set({ telemetry }),
}));
