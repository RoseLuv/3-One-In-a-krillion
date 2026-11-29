// Mirrors backend/app/schemas.

export interface EventSummary {
  slug: string;
  name: string;
  description: string;
  timezone: string;
  starts_on: string | null;
  ends_on: string | null;
  venue_name: string;
  venue_address: string;
}

export interface EventDetail extends EventSummary {
  id: number;
  has_map: boolean;
  tracks: string[];
}

export interface Room {
  id: number;
  code: string;
  name: string;
  location_text: string;
  capacity: number | null;
  layout: RoomLayout | null;
  /** Manager-chosen "#rrggbb" for the map, or null for the default colour. */
  color: string | null;
  /** What the room is for (food, wc, lecture…), shown as an icon; null for none. */
  icon: string | null;
}

// Room interiors, in metres inside the room's frame (see backend app/schemas/layout.py)

export type ItemKind =
  | "stage"
  | "screen"
  | "lectern"
  | "table_round"
  | "table_rect"
  | "bar"
  | "booth"
  | "sofa"
  | "plant"
  | "seating";

export type SeatingStyle = "theater" | "classroom" | "banquet";

export interface LayoutItem {
  id: string;
  kind: ItemKind;
  x: number;
  y: number;
  w: number;
  d: number;
  rot: number;
  label: string | null;
  style: SeatingStyle | null;
  aisle_every: number | null;
  removed: number[];
}

export interface RoomLayout {
  width_m: number;
  items: LayoutItem[];
  source: "manual" | "ai";
}

export interface LayoutSuggestion {
  layout: RoomLayout;
  seats: number;
  summary: string;
  warnings: string[];
  job_id: number;
}

export interface Session {
  id: number;
  room_id: number | null;
  room_code: string | null;
  room_name: string | null;
  room_label_raw: string;
  title: string;
  description: string;
  speakers: string[];
  track: string;
  starts_at: string;
  ends_at: string | null;
}

export type Point = [number, number];

/** The organiser's own drawing of a floor. Coordinates are 0..1 of the plan image. */
export type WallKind = "outer" | "inner" | "detail";

export interface Drawing {
  walls: { kind: WallKind; points: Point[] }[];
  columns: Point[];
  labels: { at: Point; text: string }[];
}

export interface MapRoom {
  code: string;
  polygon: Point[];
  label_anchor: Point;
  ceiling_height_m: number | null;
}

export interface MapGeometry {
  rooms: MapRoom[];
  walls: { points: Point[]; thickness: number }[];
  doors: { position: Point; width: number; room_codes: string[] }[];
}

export interface FloorPlan {
  id: number;
  level: number;
  label: string;
  /** Shown instead of the uploaded plan, which only the organiser can open. */
  drawing: Drawing | null;
  image_w: number;
  image_h: number;
  meters_per_px: number | null;
  geometry: MapGeometry;
}

// Participants

export interface Favorite {
  id: number;
  event_id: number;
  session_id: number | null;
  room_id: number | null;
}

export interface Me {
  participant_id: string;
  notify_minutes_before: number;
}

export interface UpcomingSession extends Session {
  event_slug: string;
  event_name: string;
  timezone: string;
  location_text: string;
}

export interface Upcoming {
  server_now: string;
  notify_minutes_before: number;
  sessions: UpcomingSession[];
}

// Managers

export interface AdminEvent {
  id: number;
  slug: string;
  name: string;
  description: string;
  timezone: string;
  starts_on: string | null;
  ends_on: string | null;
  venue_name: string;
  venue_address: string;
  is_published: boolean;
  has_details_pdf: boolean;
}

export interface AdminRoom extends Room {
  floor_plan_id: number | null;
  outline: Point[] | null;
}

export interface AdminSession extends Session {
  starts_at_local: string;
  ends_at_local: string | null;
  link_confidence: number | null;
  link_confirmed: boolean;
}

export type JobStatus = "queued" | "running" | "succeeded" | "failed";

export interface AIJob {
  id: number;
  event_id: number;
  floor_plan_id: number | null;
  task: "extract_event_details" | "build_venue_model";
  prompt_version: string;
  status: JobStatus;
  output: unknown;
  error_code: string | null;
  error_detail: string | null;
  provider: string | null;
  model: string | null;
  created_at: string;
  finished_at: string | null;
}

export interface ExtractOutput {
  event: {
    name: string;
    description: string | null;
    timezone: string | null;
    starts_on: string | null;
    ends_on: string | null;
    venue_name: string | null;
    venue_address: string | null;
  };
  rooms_mentioned: { label: string; location_text: string | null }[];
  sessions: {
    title: string;
    description: string | null;
    speakers: string[];
    track: string | null;
    room_label: string | null;
    starts_at_local: string;
    ends_at_local: string | null;
  }[];
  warnings: string[];
}

export type PlanStatus = "uploaded" | "tagging" | "building" | "ready" | "failed";

export interface AdminFloorPlan {
  id: number;
  level: number;
  label: string;
  status: PlanStatus;
  image_w: number;
  image_h: number;
  /** Started as an empty canvas, so there is no uploaded plan to show or read. */
  is_blank: boolean;
  geometry: (MapGeometry & { warnings?: string[] }) | null;
  drawing: Drawing | null;
  latest_job: AIJob | null;
}

export interface UploadedFloorPlan extends AdminFloorPlan {
  page_count: number;
}

// Materials and speaker profiles (see backend app/schemas/materials.py)

export const MATERIAL_KINDS = ["presentation", "photos", "recording", "document", "link"] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];

export interface Material {
  id: number;
  /** NULL for material that belongs to the whole event. */
  session_id: number | null;
  kind: MaterialKind;
  title: string;
  url: string;
}

export interface Speaker {
  id: number;
  name: string;
  headline: string;
  bio: string;
  photo_url: string;
  link_url: string;
}
