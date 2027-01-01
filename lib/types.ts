import type { Track } from "./tracks";

/** "recorded" means the animal lives there but nobody has given us a chance of seeing it.
    "known" is the same, for a park that is famous for that animal. */
export type Chance = "high" | "medium" | "low" | "rare" | "known" | "recorded";

export interface Animal { name: string; scientific?: string | null; iucn?: string | null; sighting_chance?: Chance | null }
export interface Bird { name: string; scientific?: string | null; /** Only for a headline bird that is hard to see. */ sighting_chance?: Chance | null }
export interface Migrant extends Bird {
  kind?: string | null; months_present?: number[] | null; comes_from?: string | null; flyway?: string | null;
}
export interface Station { name?: string | null; code?: string | null; iata?: string | null; distance_km?: number | null }
export interface Gate {
  name: string; lat?: number | null; lng?: number | null; zones?: string[] | null;
  nearest_railway?: Station | null; major_railway?: Station | null; nearest_airport?: Station | null;
  highway?: string | null; nearest_town?: string | null;
}
export interface Slot {
  name?: string | null; time?: string | null; months?: string | null; note?: string | null;
  /** Month numbers, for parks whose times change with the season. */
  in_months?: number[];
}
export interface Booking { official_url?: string | null; authority?: string | null; note?: string | null; confirmed_official?: boolean; /** false when visits cannot be booked on that site */ online?: boolean }
export interface Price { item?: string | null; indian_inr?: number | string | null; foreigner_inr?: number | string | null; note?: string | null; as_of?: string | null }
export interface Stay { name: string; address?: string | null; phone?: string | null; website?: string | null; note?: string | null }

/** Months when the park is shut apart from one part of it. "what" finishes the sentence "Only … open".
    "until" (YYYY-MM-DD) is for an exception that ends; after that date the park counts as closed. */
export interface PartlyOpen { months: number[]; what: string; until?: string }

/** For places a visitor cannot simply turn up at. Left out when the public goes in on tickets or freely.
    "unclear" means we found nothing that says whether, or how, the public gets in. */
export interface Access { status: "permission" | "no_visits" | "unclear"; note: string }
/** An officially declared park or sanctuary that a guide stands for, by its name on the national list.
    "beyond" marks a real one that the environment ministry's February 2025 table does not count: newer, merged into a park, or left off. */
export interface Covered { kind: "national_park" | "wildlife_sanctuary"; name: string; beyond?: boolean }

export interface Park {
  slug: string; name: string; type: string; designations: string[]; state: string; districts: string[];
  center: { lat: number; lng: number }; area_sq_km?: number | null; established?: number | null; summary: string;
  forest_types: string[]; forest_notes?: string | null;
  flagship_species: string[]; mammals: Animal[]; reptiles_and_others: string[];
  birds: { species_count?: number | null; resident: Bird[]; migratory: Migrant[]; best_birding_months: number[]; sources: string[] };
  season: { open_months: number[]; closed_period?: string | null; best_months: number[]; no_official_closure?: boolean; partly_open?: PartlyOpen; weekly_closure?: string | null;
    /** Exact days shut every year, both ends included, as month and day: [["06-16", "10-15"]]. For parks whose closure starts or ends inside a month. */
    closed_dates?: [string, string][];
    sources: string[] };
  gates: Gate[];
  safari: {
    types: string[]; slots: Slot[]; prices: Price[]; extra_costs?: string | null; advance_booking_window?: string | null;
    /** The planner's first step, where the usual wording would be wrong for this park. */
    first_step?: string;
    booking: Booking;
    /** compared_on: some details were compared with an official page that day, but not all could be confirmed. */
    sources: string[]; last_verified?: string | null; compared_on?: string | null; collected_on?: string | null;
  };
  stays: { premium: Stay[]; budget: Stay[]; homestay_or_government: Stay[]; sources: string[] };
  rules: string[]; confidence_notes?: string | null;
  access?: Access; covers: Covered[];
  /** Something that could spoil the trip. Shown at the top of the guide and the plan. */
  alert?: string;
  /** The alert tells people not to go for now: a ban, an emergency, violence. The park then shows as "Do not go for now" and is never suggested. */
  alert_stop?: boolean;
  /** The day by which someone should see whether the warning still holds. Only check-data reads it. */
  alert_check_by?: string;
  /** How high visitors go or sleep, in metres. Only for places above about 3,000, where the thin air can make people ill. */
  high_m?: number;
  /** How you do the last stretch where no road goes, in one or two sentences: "The road ends at Pulna. You walk about 10 km to Ghangaria." */
  last_part?: string;
  /** What to pack for the water here, in place of the planner's usual sandals. */
  wet_kit?: string[];
}

export interface Photo {
  /** File name in public/photos, without the size or extension. */
  file: string; alt: string; credit: string; width: number; height: number;
  /** Missing for photos taken by the family; required for anyone else's. `title` is the name its maker gave it. */
  license?: string; license_url?: string; source?: string; title?: string;
  /** What to keep in view when the picture is cropped, as a CSS object-position such as "50% 20%". */
  focus?: string;
}

/** The slim record the map and filters use. Kept small: it is sent with the home page. */
export interface ParkIndex {
  slug: string; name: string; short: string; state: string; type: string; lat: number; lng: number; track: Track;
  forest_types: string[]; flagship: string[]; animals: Record<string, Chance>;
  open_months: number[]; best_months: number[]; no_official_closure?: boolean; partly_open?: PartlyOpen; photo: string | null; focus?: string; access?: Access["status"]; alert?: boolean; alert_stop?: boolean; closed_dates?: [string, string][];
}
