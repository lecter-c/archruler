import type { EvaluateInput } from '../rules/evaluator';
import { programOf, rectParcel, zoningOf } from './builders';

export interface ScenarioPreset {
  id: string;
  label: string;
  description: string;
  input: EvaluateInput;
}

const floorUnits = (
  floors: number,
  netAreaM2: number,
  grossEmsalAreaM2: number,
  openCantileverBalconyM2 = 0,
) =>
  Array.from({ length: floors }, (_, i) => ({
    unitId: `U${i + 1}`,
    floorNumber: i + 1,
    netAreaM2,
    grossEmsalAreaM2,
    openCantileverBalconyM2,
  }));

export const SCENARIO_PRESETS: readonly ScenarioPreset[] = [
  {
    id: 'standard-4',
    label: 'Standart 4 Kat',
    description: '20×30 m ayrık nizam parsel, TAKS 0.40 / KAKS 1.60, 4 katlı konut.',
    input: {
      parcel: rectParcel({ w: 20, d: 30 }),
      zoning: zoningOf({ taks: 0.4, kaks: 1.6, maxFloors: 4 }),
      program: programOf({
        plannedFloors: 4,
        plannedFootprintM2: 240,
        units: floorUnits(4, 100, 200, 10),
        poolExemptAreasM2: { commonStairsAndElevatorsM2: 20, floorHallsM2: 20 },
        nonPoolExemptAreasM2: {
          fireEscapeAndVestibuleM2: 30,
          basementParkingM2: 160,
          civilDefenseShelterM2: 20,
          technicalRoomsAndShaftsM2: 10,
        },
      }),
    },
  },
  {
    id: 'eight-floor',
    label: '8 Katlı +2m Çekme',
    description: '30×40 m parsel, 8 kat: 4 katı aşan her kat için yan/arka çekmeye ek mesafe.',
    input: {
      parcel: rectParcel({ w: 30, d: 40 }),
      zoning: zoningOf({ taks: 0.6, kaks: 2.0, maxFloors: 8 }),
      program: programOf({
        plannedFloors: 8,
        plannedFootprintM2: 500,
        units: floorUnits(8, 150, 250),
        poolExemptAreasM2: { commonStairsAndElevatorsM2: 100, floorHallsM2: 100 },
        nonPoolExemptAreasM2: { basementParkingM2: 320, civilDefenseShelterM2: 40 },
      }),
    },
  },
  {
    id: 'corner',
    label: 'Köşe Parsel',
    description: '20×25 m köşe parsel, iki ön kenar: yapılaşma zarfı TAKS alanından küçük kalır.',
    input: {
      parcel: rectParcel({ w: 20, d: 25, roles: ['front_road', 'front_road', 'rear_neighbor', 'side_neighbor'] }),
      zoning: zoningOf({ taks: 0.5, kaks: 1.5, maxFloors: 4 }),
      program: programOf({
        plannedFloors: 3,
        plannedFootprintM2: 200,
        units: floorUnits(3, 100, 180, 8),
        poolExemptAreasM2: { commonStairsAndElevatorsM2: 15, floorHallsM2: 15 },
        nonPoolExemptAreasM2: { fireEscapeAndVestibuleM2: 20, basementParkingM2: 120 },
      }),
    },
  },
  {
    id: 'abandonment',
    label: 'Yola Terkli',
    description: '1000 m² tapu alanından 150 m² yola terk: net parsel 850 m².',
    input: {
      parcel: rectParcel({ w: 25, d: 40, grossAreaM2: 1000, abandonmentAreaM2: 150 }),
      zoning: zoningOf({ taks: 0.4, kaks: 1.2, maxFloors: 4 }),
      program: programOf({
        plannedFloors: 3,
        plannedFootprintM2: 300,
        units: [
          { unitId: 'U1', floorNumber: 1, netAreaM2: 150, grossEmsalAreaM2: 300 },
          { unitId: 'U2', floorNumber: 2, netAreaM2: 150, grossEmsalAreaM2: 300 },
          { unitId: 'U3', floorNumber: 3, netAreaM2: 150, grossEmsalAreaM2: 300 },
        ],
        poolExemptAreasM2: { commonStairsAndElevatorsM2: 30, floorHallsM2: 30 },
        nonPoolExemptAreasM2: { basementParkingM2: 120, civilDefenseShelterM2: 30 },
      }),
    },
  },
  {
    id: 'attached',
    label: 'Bitişik Nizam',
    description: '15×30 m bitişik nizam parsel: yan kenarlar komşu duvara bitişik (çekme 0).',
    input: {
      parcel: rectParcel({
        w: 15,
        d: 30,
        roles: ['front_road', 'adjacent_wall', 'rear_neighbor', 'adjacent_wall'],
      }),
      zoning: zoningOf({ buildingOrder: 'bitisik', taks: 0.6, kaks: 2.0, maxFloors: 4 }),
      program: programOf({
        plannedFloors: 4,
        plannedFootprintM2: 250,
        units: floorUnits(4, 110, 190, 6),
        poolExemptAreasM2: { commonStairsAndElevatorsM2: 25, floorHallsM2: 20 },
        nonPoolExemptAreasM2: { fireEscapeAndVestibuleM2: 20, basementParkingM2: 160 },
      }),
    },
  },
  {
    id: 'plan-note-20',
    label: 'Plan Notu %20 Override',
    description: 'Plan notu: emsal harici havuz oranı %20, ön çekme 7 m (varsayılanlar geçersiz).',
    input: {
      parcel: rectParcel({ w: 20, d: 30 }),
      zoning: zoningOf({
        taks: 0.4,
        kaks: 1.6,
        maxFloors: 4,
        overrides: {
          maxExemptionRatio: 0.2,
          defaultFrontSetbackM: 7,
          sourceNote: 'Plan notu: emsal harici alan oranı %20, ön bahçe mesafesi 7 m',
        },
      }),
      program: programOf({
        plannedFloors: 4,
        plannedFootprintM2: 200,
        units: floorUnits(4, 100, 200, 5),
        poolExemptAreasM2: { commonStairsAndElevatorsM2: 10, floorHallsM2: 10 },
        nonPoolExemptAreasM2: { basementParkingM2: 160, civilDefenseShelterM2: 20 },
      }),
    },
  },
];
