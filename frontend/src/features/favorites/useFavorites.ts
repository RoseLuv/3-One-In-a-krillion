import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../api/client";
import { ensureParticipant, participantRequest } from "../../api/participant";
import type { Favorite } from "../../api/types";
import { useParticipantToken } from "./useParticipant";

export type FavoriteTarget = { session_id: number } | { room_id: number };

async function save(target: FavoriteTarget, on: boolean): Promise<void> {
  const send = async () => {
    const token = await ensureParticipant();
    if (on) {
      await participantRequest(token, "/api/participants/me/favorites", {
        method: "POST",
        json: target,
      });
    } else {
      const query = new URLSearchParams(
        Object.entries(target).map(([key, value]) => [key, String(value)]),
      );
      await participantRequest(token, `/api/participants/me/favorites?${query}`, {
        method: "DELETE",
      });
    }
  };
  try {
    await send();
  } catch (error) {
    // A stale token was just discarded; retry once with a new participant.
    if (!(error instanceof ApiError && error.status === 401)) throw error;
    await send();
  }
}

export function useFavorites() {
  const token = useParticipantToken();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["favorites", token],
    queryFn: () => participantRequest<Favorite[]>(token!, "/api/participants/me/favorites"),
    enabled: token !== null,
    refetchInterval: 60_000,
  });
  const favorites = token ? (query.data ?? []) : [];

  const toggle = useMutation({
    mutationFn: ({ target, on }: { target: FavoriteTarget; on: boolean }) => save(target, on),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["favorites"] }),
        queryClient.invalidateQueries({ queryKey: ["upcoming"] }),
      ]),
  });

  return {
    favorites,
    sessionIds: new Set(favorites.flatMap((f) => (f.session_id ? [f.session_id] : []))),
    roomIds: new Set(favorites.flatMap((f) => (f.room_id ? [f.room_id] : []))),
    toggle,
  };
}
