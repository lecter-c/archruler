import { z } from 'zod';

export const UnitProgramSchema = z.object({
  unitId: z.string(),
  floorNumber: z.number().int(),
  netAreaM2: z.number().gt(0),
  grossEmsalAreaM2: z.number().min(0),
  openCantileverBalconyM2: z.number().min(0).default(0),
  recessedBalconyM2: z.number().min(0).default(0),
  roomCount: z.number().int().min(1).optional(),
  usage: z.enum(['konut', 'ticaret']).optional(),
});
export type UnitProgram = z.infer<typeof UnitProgramSchema>;

const Area = z.number().min(0).default(0);

export const BuildingProgramSchema = z.object({
  plannedFloors: z.number().int().min(1),
  plannedFootprintM2: z.number().min(0),
  plannedHeightM: z.number().positive().optional(),
  units: z.array(UnitProgramSchema),
  /** Konaklama toplam yatak sayısı (sığınak). */
  bedCount: z.number().int().min(1).optional(),
  poolExemptAreasM2: z
    .object({
      commonStairsAndElevatorsM2: Area,
      floorHallsM2: Area,
      socialFacilityM2: Area,
      otherPoolExemptM2: Area,
    })
    .prefault({}),
  nonPoolExemptAreasM2: z
    .object({
      fireEscapeAndVestibuleM2: Area,
      basementParkingM2: Area,
      civilDefenseShelterM2: Area,
      technicalRoomsAndShaftsM2: Area,
    })
    .prefault({}),
});
export type BuildingProgram = z.infer<typeof BuildingProgramSchema>;
export type BuildingProgramInput = z.input<typeof BuildingProgramSchema>;
