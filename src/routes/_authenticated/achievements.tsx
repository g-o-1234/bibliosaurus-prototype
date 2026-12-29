import { createFileRoute } from "@tanstack/react-router";
import { Lock, Trophy } from "lucide-react";
import { Card, PageHeader } from "@/components/brand";
import { useAchievements, useUserAchievements } from "@/hooks/use-data";

export const Route = createFileRoute("/_authenticated/achievements")({
  head: () => ({
    meta: [
      { title: "Achievements — Bibliosaurus" },
      { property: "og:title", content: "Achievements — Bibliosaurus" },
      { name: "description", content: "Your reading badges." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:description", content: "Your reading badges." },
    ],
  }),
  component: Achievements,
});

function Achievements() {
  const { data: all } = useAchievements();
  const { data: mine } = useUserAchievements();
  const got = new Map(mine?.map((m) => [m.achievement_id, m.earned_at]));
  return (
    <div>
      <PageHeader title="Achievements" subtitle={`${got.size} of ${all?.length ?? 0} earned`} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {all?.map((a) => {
          const e = got.get(a.id);
          return (
            <Card key={a.id} className={e ? "border-primary" : "opacity-70"}>
              <div className="flex items-center gap-3">
                <span
                  className={`rounded-full p-3 ${e ? "bg-egg text-egg-foreground" : "bg-muted text-muted-foreground"}`}
                >
                  {e ? <Trophy /> : <Lock />}
                </span>
                <div>
                  <h3 className="font-semibold">{a.name}</h3>
                  <p className="text-sm text-muted-foreground">{a.description}</p>
                  <p className="text-xs">
                    {e
                      ? `Earned ${new Date(e).toLocaleDateString()}`
                      : `Reward: ${a.reward_eggs} eggs`}
                  </p>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
