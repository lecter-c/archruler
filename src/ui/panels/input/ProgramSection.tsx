import type { Dispatch } from 'react';
import type { BuildingProgramInput, ZoningRulesInput } from '../../../engine';
import type { StudioAction } from '../../state/studio-reducer';
import Section from '../../components/Section';
import Row from '../../components/Row';
import NumberField from '../../components/NumberField';
import UnitsTable from './UnitsTable';

interface Props {
  program: BuildingProgramInput;
  dispatch: Dispatch<StudioAction>;
  /** İmar kullanımı; bölüm kullanımının varsayılanını türetmek için. */
  zoningUsage: ZoningRulesInput['usage'];
}

const POOL: [string, string][] = [
  ['commonStairsAndElevatorsM2', 'Ortak merdiven / asansör'],
  ['floorHallsM2', 'Kat holleri'],
  ['socialFacilityM2', 'Sosyal tesis'],
  ['otherPoolExemptM2', 'Diğer'],
];

const NON_POOL: [string, string][] = [
  ['fireEscapeAndVestibuleM2', 'Yangın merdiveni / antre'],
  ['basementParkingM2', 'Bodrum otopark'],
  ['civilDefenseShelterM2', 'Sığınak'],
  ['technicalRoomsAndShaftsM2', 'Teknik oda / şaft'],
];

function SubHead({ children }: { children: string }) {
  return (
    <div className="mb-0.5 mt-3 border-t border-hair pt-1.5 text-[10px] uppercase tracking-[0.14em] text-ink-2">
      {children}
    </div>
  );
}

function groupValue(group: object | undefined, key: string): number {
  const v = (group as Record<string, number | undefined> | undefined)?.[key];
  return v ?? 0;
}

export default function ProgramSection({ program, dispatch, zoningUsage }: Props) {
  const set = (patch: Partial<BuildingProgramInput>) => dispatch({ type: 'setProgram', patch });

  return (
    <Section code="04" title="Bina Programı">
      <Row label="Kat sayısı">
        <NumberField
          label="Kat sayısı"
          value={program.plannedFloors}
          emptyValue={undefined}
          onChange={(v) => set({ plannedFloors: v ?? Number.NaN })}
          unit="kat"
          width="w-[110px]"
        />
      </Row>
      <Row label="Planlanan yükseklik">
        <NumberField
          label="Planlanan yükseklik"
          value={program.plannedHeightM}
          emptyValue={undefined}
          onChange={(v) => set({ plannedHeightM: v ?? undefined })}
          unit="m"
          width="w-[110px]"
        />
      </Row>
      <Row label="Planlanan taban alanı">
        <NumberField
          label="Planlanan taban alanı"
          value={program.plannedFootprintM2}
          emptyValue={undefined}
          onChange={(v) => set({ plannedFootprintM2: v ?? Number.NaN })}
          unit="m²"
          width="w-[110px]"
        />
      </Row>

      {zoningUsage === 'turizm' && (
        <Row label="Yatak sayısı">
          <NumberField
            label="Yatak sayısı"
            value={program.bedCount}
            emptyValue={undefined}
            onChange={(v) => set({ bedCount: v ?? undefined })}
            unit="yatak"
            min={1}
            width="w-[110px]"
          />
        </Row>
      )}

      <SubHead>Bağımsız bölümler</SubHead>
      <UnitsTable
        units={program.units}
        dispatch={dispatch}
        defaultUsage={
          zoningUsage === 'turizm' || zoningUsage === 'sanayi' ? null : zoningUsage === 'ticaret' ? 'ticaret' : 'konut'
        }
        zoningLabel={zoningUsage === 'turizm' ? 'Turizm' : zoningUsage === 'sanayi' ? 'Sanayi' : undefined}
      />

      <SubHead>%30 Havuz (emsal harici)</SubHead>
      {POOL.map(([key, label]) => (
        <Row key={key} label={label}>
          <NumberField
            label={label}
            value={groupValue(program.poolExemptAreasM2, key)}
            emptyValue={undefined}
            onChange={(v) => dispatch({ type: 'setAreaGroup', group: 'pool', key, value: v ?? 0 })}
            unit="m²"
            min={0}
            width="w-[96px]"
          />
        </Row>
      ))}

      <SubHead>%30 Dışı zorunlu alanlar</SubHead>
      {NON_POOL.map(([key, label]) => (
        <Row key={key} label={label}>
          <NumberField
            label={label}
            value={groupValue(program.nonPoolExemptAreasM2, key)}
            emptyValue={undefined}
            onChange={(v) => dispatch({ type: 'setAreaGroup', group: 'nonPool', key, value: v ?? 0 })}
            unit="m²"
            min={0}
            width="w-[96px]"
          />
        </Row>
      ))}
    </Section>
  );
}
