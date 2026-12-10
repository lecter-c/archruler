import type { Dispatch } from 'react';
import type { ParcelInput } from '../../../engine';
import type { StudioAction } from '../../state/studio-reducer';
import Section from '../../components/Section';
import Row from '../../components/Row';
import TextField from '../../components/TextField';
import NumberField from '../../components/NumberField';

interface Props {
  parcel: ParcelInput;
  dispatch: Dispatch<StudioAction>;
}

const fmtNet = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function ParcelSection({ parcel, dispatch }: Props) {
  const set = (patch: Partial<ParcelInput>) => dispatch({ type: 'setParcel', patch });
  const net = parcel.grossAreaM2 - (parcel.abandonmentAreaM2 ?? 0);
  const netValid = Number.isFinite(net);
  const bad = !netValid || net <= 0;

  return (
    <Section code="01" title="Parsel">
      <Row label="İl">
        <TextField label="İl" value={parcel.il} onChange={(v) => set({ il: v })} />
      </Row>
      <Row label="İlçe">
        <TextField label="İlçe" value={parcel.ilce} onChange={(v) => set({ ilce: v })} />
      </Row>
      <Row label="Mahalle">
        <TextField label="Mahalle" value={parcel.mahalle} onChange={(v) => set({ mahalle: v })} />
      </Row>
      <Row label="Ada / Parsel">
        <TextField label="Ada" value={parcel.ada} onChange={(v) => set({ ada: v })} width="w-[70px]" />
        <TextField label="Parsel" value={parcel.parsel} onChange={(v) => set({ parsel: v })} width="w-[70px]" />
      </Row>
      <Row label="Tapu alanı">
        <NumberField
          label="Tapu alanı"
          value={parcel.grossAreaM2}
          emptyValue={undefined}
          onChange={(v) => set({ grossAreaM2: v ?? Number.NaN })}
          unit="m²"
          min={0}
          width="w-[110px]"
        />
      </Row>
      <Row label="Yola terk">
        <NumberField
          label="Yola terk"
          value={parcel.abandonmentAreaM2}
          emptyValue={undefined}
          onChange={(v) => set({ abandonmentAreaM2: v ?? 0 })}
          unit="m²"
          min={0}
          width="w-[110px]"
        />
      </Row>
      <div className="mt-2 flex items-baseline justify-between border-t border-hair pt-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">Net parsel</span>
        <span
          className={`font-mono text-[20px] leading-none tabular-nums ${bad ? 'text-fail' : 'text-ink'}`}
          data-testid="net-parcel"
        >
          {netValid ? fmtNet(net) : '—'}
          <span className="ml-1 text-[11px] text-ink-2">m²</span>
        </span>
      </div>
    </Section>
  );
}
