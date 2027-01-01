import { useCallback, useEffect, useState } from "react";
import { useLocation, useRouter } from "@tanstack/react-router";
import {
  executeBackNavigation,
  FALLBACK_BACK_PATH,
  getBackLabelForPath,
  getCurrentBackTarget,
  type BackTarget,
} from "@/lib/back-navigation";

const SSR_SAFE_TARGET: BackTarget = {
  shouldGoBack: false,
  fallbackPath: FALLBACK_BACK_PATH,
  label: getBackLabelForPath(FALLBACK_BACK_PATH),
};

export function useBackNavigation() {
  const router = useRouter();
  const location = useLocation();
  const [target, setTarget] = useState<BackTarget>(SSR_SAFE_TARGET);

  useEffect(() => {
    setTarget(getCurrentBackTarget(router));
  }, [router, location.href, location.state]);

  const goBack = useCallback(() => {
    executeBackNavigation(router);
  }, [router]);

  return {
    ...target,
    goBack,
  };
}
