import { useMedia } from "@/hooks/use-preferences";

const transition = { duration: 480, easing: "cubic-bezier(0.22, 0.82, 0.26, 1)" };

export function useMotion() {
  return useMedia("(prefers-reduced-motion: no-preference)") ? transition : null;
}
