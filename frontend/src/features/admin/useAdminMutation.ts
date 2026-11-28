import { useMutation, useQueryClient } from "@tanstack/react-query";
import { adminKeys } from "../../api/admin";

/**
 * A mutation that refreshes this event's cached data afterwards. Changes ripple:
 * saving a room can relink sessions or take a map offline.
 */
export function useAdminMutation<TInput = void, TResult = unknown>(
  eventId: number,
  mutationFn: (input: TInput) => Promise<TResult>,
  onSuccess?: (result: TResult) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess,
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminKeys.event(eventId) }),
  });
}
