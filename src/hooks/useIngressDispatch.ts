import { useQuery } from "@tanstack/react-query";
import { fetchIngressDispatch } from "@/api/consoleApi";

export const INGRESS_DISPATCH_QUERY_KEY = ["ingress-dispatch"] as const;
export const INGRESS_POLL_MS = 15_000;

export function useIngressDispatch() {
  return useQuery({
    queryKey: INGRESS_DISPATCH_QUERY_KEY,
    queryFn: fetchIngressDispatch,
    refetchInterval: INGRESS_POLL_MS,
    refetchIntervalInBackground: false,
    staleTime: INGRESS_POLL_MS,
  });
}
