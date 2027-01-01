import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { attachBackNavigationTracker } from "./lib/back-navigation";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  attachBackNavigationTracker(router);

  return router;
};
