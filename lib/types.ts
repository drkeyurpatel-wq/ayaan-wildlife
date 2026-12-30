export type Chance = "high" | "medium" | "low" | "rare";

export interface Animal { name: string; scientific?: string | null; iucn?: string | null; sighting_chance?: Chance | null }
export interface Bird { name: string; scientific?: string | null }
export interface Migrant extends Bird {
  kind?: string | null; months_present?: number[] | null; comes_from?: string | null; flyway?: string | null;
}
export interface Station { name?: string | null; code?: string | null; iata?: string | null; distance_km?: number | null }
export interface Gate {
  name: string; lat?: number | null; lng?: number | null; zones?: string[] | null;
  nearest_railway?: Station | null; major_railway?: Station | null; nearest_airport?: Station | null;
  highway?: string | null; nearest_town?: string | null;
}
export interface Slot { name?: string | null; time?: string | null; months?: string | null; note?: string | null }
export interface Price { item?: string | null; indian_inr?: number | string | null; foreigner_inr?: number | string | null; note?: string | null; as_of?: string | null }
export interface Stay { name: string; address?: string | null; phone?: string | null; website?: string | null; note?: string | null }

export interface Park {
  slug: string; name: string; type: string; designations: string[]; state: string; districts: string[];
  center: { lat: number; lng: number }; area_sq_km?: number | null; established?: number | null; summary: string;
  forest_types: string[]; forest_notes?: string | null;
  flagship_species: string[]; mammals: Animal[]; reptiles_and_others: string[];
  birds: { species_count?: number | null; resident: Bird[]; migratory: Migrant[]; best_birding_months: number[]; sources: string[] };
  season: { open_months: number[]; closed_period?: string | null; best_months: number[]; weekly_closure?: string | null; sources: string[] };
  gates: Gate[];
  safari: {
    types: string[]; slots: Slot[]; prices: Price[]; extra_costs?: string | null; advance_booking_window?: string | null;
    booking: { official_url?: string | null; authority?: string | null; note?: string | null; confirmed_official?: boolean };
    sources: string[]; last_verified?: string | null; collected_on?: string | null;
  };
  stays: { premium: Stay[]; budget: Stay[]; homestay_or_government: Stay[]; sources: string[] };
  rules: string[]; confidence_notes?: string | null;
}

/** The slim record the map and filters use. */
export interface ParkIndex {
  slug: string; name: string; state: string; type: string; lat: number; lng: number;
  forest_types: string[]; flagship: string[]; animals: Record<string, Chance>;
  species: string[]; open_months: number[]; best_months: number[]; birding_months: number[];
  migrants: number; bird_count: number | null; summary: string;
}
