import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { adminBlob } from "../../api/admin";

/** Plan images of unpublished events need auth, which <img> cannot send. */
export function useAdminImage(planId: number, enabled: boolean) {
  const blob = useQuery({
    queryKey: ["admin", "image", planId],
    queryFn: () => adminBlob(`/floor-plans/${planId}/image`),
    enabled,
    staleTime: Infinity,
  });
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!blob.data) return;
    const objectUrl = URL.createObjectURL(blob.data);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob.data]);

  return { url, error: blob.error };
}
