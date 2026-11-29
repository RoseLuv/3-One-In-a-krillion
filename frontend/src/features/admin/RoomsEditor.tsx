import { useState } from "react";
import { adminRequest, useAdminRooms } from "../../api/admin";
import type { AdminRoom } from "../../api/types";
import { Badge, EmptyState, ErrorNote, Field, Loading } from "../../components/ui";
import { AdminRoomIcon, RoomIconPicker } from "../../components/roomIcons";
import { isHexColor } from "../map/geometry";
import { useAdminMutation } from "./useAdminMutation";

export const ROOM_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/;
// Browsers compile `pattern` with the "v" flag, which needs the hyphen escaped.
const ROOM_CODE_INPUT_PATTERN = "[A-Za-z0-9][A-Za-z0-9_.\\-]{0,39}";
export const ROOM_CODE_HINT = "Letters, digits, . _ - (for example HALL-A)";

function RoomForm({
  eventId,
  room,
  onDone,
}: {
  eventId: number;
  room: AdminRoom | null;
  onDone: () => void;
}) {
  const [code, setCode] = useState(room?.code ?? "");
  const [name, setName] = useState(room?.name ?? "");
  const [location, setLocation] = useState(room?.location_text ?? "");
  const [capacity, setCapacity] = useState(room?.capacity?.toString() ?? "");
  const [color, setColor] = useState(room?.color ?? "");
  const [icon, setIcon] = useState(room?.icon ?? "");

  const save = useAdminMutation(
    eventId,
    () =>
      adminRequest(room ? `/rooms/${room.id}` : `/events/${eventId}/rooms`, {
        method: room ? "PATCH" : "POST",
        json: {
          code: code.trim(),
          name,
          location_text: location,
          capacity: capacity ? Number(capacity) : null,
          color,
          icon,
        },
      }),
    onDone,
  );

  return (
    <form
      className="grid gap-2 rounded-lg border border-violet-line bg-violet-tint/50 p-3 sm:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <Field label="Room ID" hint={ROOM_CODE_HINT}>
        <input
          className="input"
          required
          pattern={ROOM_CODE_INPUT_PATTERN}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </Field>
      <Field label="Name">
        <input className="input" required value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Where is it?" hint="For example: 2nd floor, east wing">
        <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} />
      </Field>
      <Field label="Capacity (optional)">
        <input
          className="input"
          type="number"
          min={0}
          value={capacity}
          onChange={(e) => setCapacity(e.target.value)}
        />
      </Field>
      <Field label="Map colour (optional)" hint="Fills this room on the participant map.">
        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label="Pick a map colour"
            className="size-11 shrink-0 cursor-pointer rounded-control border border-line bg-white p-1"
            value={isHexColor(color) ? color : "#6d28d9"}
            onChange={(e) => setColor(e.target.value)}
          />
          <input
            className="input font-mono"
            placeholder="#6d28d9"
            spellCheck={false}
            maxLength={7}
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
          {color && (
            <button
              type="button"
              className="btn-outline size-11 shrink-0 px-0 text-[11px]"
              title="Clear this room's colour"
              aria-label="Clear this room's colour"
              onClick={() => setColor("")}
            >
              Clear
            </button>
          )}
        </div>
      </Field>
      <div className="sm:col-span-4">
        <Field label="Icon (optional)" hint="What the room is for. Shown on the map and in the room list.">
          <RoomIconPicker value={icon} onChange={setIcon} />
        </Field>
      </div>
      {room?.floor_plan_id && code !== room.code && (
        <p className="text-sm text-amber-800 sm:col-span-4">
          Changing the ID takes this floor's map offline until you rebuild it.
        </p>
      )}
      <div className="flex gap-2 sm:col-span-4">
        <button className="btn-primary" disabled={save.isPending}>
          {room ? "Save room" : "Add room"}
        </button>
        <button type="button" className="btn-secondary" onClick={onDone}>
          Cancel
        </button>
      </div>
      <div className="sm:col-span-4">
        <ErrorNote error={save.error} />
      </div>
    </form>
  );
}

export function RoomsEditor({ eventId }: { eventId: number }) {
  const rooms = useAdminRooms(eventId);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const remove = useAdminMutation(eventId, (id: number) =>
    adminRequest(`/rooms/${id}`, { method: "DELETE" }),
  );

  if (!rooms.data) return rooms.error ? <ErrorNote error={rooms.error} /> : <Loading />;

  return (
    <section className="card space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Rooms ({rooms.data.length})</h2>
          <p className="text-sm text-muted">
            Without a floor plan, participants see these as a list.
          </p>
        </div>
        <button className="btn-secondary" onClick={() => setEditing("new")}>
          + Add room
        </button>
      </div>
      {editing === "new" && (
        <RoomForm eventId={eventId} room={null} onDone={() => setEditing(null)} />
      )}
      <ErrorNote error={remove.error} />
      {rooms.data.length === 0 && <EmptyState>No rooms yet.</EmptyState>}
      <ul className="divide-y divide-line-soft">
        {rooms.data.map((room) =>
          editing === room.id ? (
            <li key={room.id} className="py-2">
              <RoomForm eventId={eventId} room={room} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={room.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <span
                className="size-3.5 shrink-0 rounded-full border border-line-soft"
                style={{ background: isHexColor(room.color) ? room.color : "#e9e2ef" }}
                aria-label={isHexColor(room.color) ? `Colour ${room.color}` : "No colour"}
              />
              <AdminRoomIcon icon={room.icon} className="size-4 text-muted" />
              <Badge>{room.code}</Badge>
              <div className="min-w-0 flex-1">
                <span className="font-medium">{room.name}</span>
                {room.location_text && (
                  <span className="text-muted"> · {room.location_text}</span>
                )}
              </div>
              {room.floor_plan_id !== null && <Badge tone="indigo">On a floor plan</Badge>}
              <button className="btn-secondary" onClick={() => setEditing(room.id)}>
                Edit
              </button>
              <button
                className="btn-danger"
                onClick={() => {
                  const message =
                    `Delete room ${room.code}? Its sessions become unassigned and ` +
                    "participants lose it from their favorites." +
                    (room.floor_plan_id ? " This floor's map goes offline until rebuilt." : "");
                  if (window.confirm(message)) remove.mutate(room.id);
                }}
              >
                Delete
              </button>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}
