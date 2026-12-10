import type { Dispatch } from 'react';
import type { MunicipalityPreset } from '../../engine';
import type { StudioAction, StudioState } from '../state/studio-reducer';
import ParcelSection from './input/ParcelSection';
import ZoningSection from './input/ZoningSection';
import OverrideSection from './input/OverrideSection';
import ProgramSection from './input/ProgramSection';

interface InputPanelProps {
  state: StudioState;
  dispatch: Dispatch<StudioAction>;
  customPresets: MunicipalityPreset[];
  onSaveCustomPreset: (preset: MunicipalityPreset) => void;
}

export default function InputPanel({ state, dispatch, customPresets, onSaveCustomPreset }: InputPanelProps) {
  return (
    <aside className="min-h-0 overflow-y-auto overflow-x-hidden border-r border-ink bg-paper">
      <ParcelSection parcel={state.parcel} dispatch={dispatch} />
      <ZoningSection zoning={state.zoning} dispatch={dispatch} />
      <OverrideSection
        zoning={state.zoning}
        parcel={state.parcel}
        appliedPresetId={state.appliedPresetId}
        customPresets={customPresets}
        onSaveCustomPreset={onSaveCustomPreset}
        dispatch={dispatch}
      />
      <ProgramSection program={state.program} dispatch={dispatch} zoningUsage={state.zoning.usage} />
    </aside>
  );
}
