import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { participantRequest, tokenStore } from "../../api/participant";
import type { Me } from "../../api/types";

export function useParticipantToken(): string | null {
  return useSyncExternalStore(tokenStore.subscribe, tokenStore.get);
}

export function useMe() {
  const token = useParticipantToken();
  return useQuery({
    queryKey: ["me", token],
    queryFn: () => participantRequest<Me>(token!, "/api/participants/me"),
    enabled: token !== null,
  });
}

export function useSetNotifyMinutes() {
  const token = useParticipantToken();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (minutes: number) =>
      participantRequest<Me>(token!, "/api/participants/me", {
        method: "PATCH",
        json: { notify_minutes_before: minutes },
      }),
    onSuccess: (me) => {
      queryClient.setQueryData(["me", token], me);
      void queryClient.invalidateQueries({ queryKey: ["upcoming"] });
    },
  });
}
