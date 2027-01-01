import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { BookOpen, Lock } from "lucide-react";
import worldBg from "@/assets/world-bg.jpg";
import { Bar, Card, DinoArt, EggBadge, EnergyBadge, PageHeader } from "@/components/brand";
import { CollectionJournal } from "@/components/CollectionJournal";
import {
  PrehistoricMapDetail,
  PrehistoricMapGallery,
  PrehistoricWorldStrip,
} from "@/components/PrehistoricMapExplorer";
import { UnlockConfirmDialog, type UnlockDialogItem } from "@/components/UnlockConfirmDialog";
import {
  rpc,
  useAction,
  useCollectibles,
  useDinos,
  useInventory,
  useProfile,
  useRules,
  useTransactions,
} from "@/hooks/use-data";
import { useMapProgression } from "@/hooks/use-map-progression";
import { stageInfo } from "@/lib/game";
import {
  getPrehistoricMapById,
  isPrehistoricMapId,
  type PrehistoricMapId,
} from "@/lib/prehistoric-maps";
import { toast } from "sonner";

type WorldSearch = {
  view?: "maps" | "journal" | undefined;
  map?: PrehistoricMapId | undefined;
};

export const Route = createFileRoute("/_authenticated/world")({
  validateSearch: (search: Record<string, unknown>): WorldSearch => ({
    view: search["view"] === "maps" ? "maps" : search["view"] === "journal" ? "journal" : undefined,
    map: isPrehistoricMapId(search["map"]) ? search["map"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Dinosaur World — Bibliosaurus" },
      { property: "og:title", content: "Dinosaur World — Bibliosaurus" },
      { name: "description", content: "Grow and collect dinosaurs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:description", content: "Grow and collect dinosaurs." },
    ],
  }),
  component: World,
});

function World() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { data: p } = useProfile();
  const { data: rules } = useRules();
  const { data: dinos } = useDinos();
  const { data: inv } = useInventory();
  const { data: cols } = useCollectibles();
  const { data: tx } = useTransactions(20);
  const [eggs, setEggs] = useState(1);
  const [feed, setFeed] = useState(5);
  const [pendingUnlock, setPendingUnlock] = useState<UnlockDialogItem | null>(null);
  const unlockInFlightRef = useRef(false);
  const r = rules?.map ?? {};
  const dino = dinos?.find((d) => d.id === p?.active_dinosaur_id);
  const st = stageInfo(dino?.xp ?? 0, r);
  const owned = new Set(inv?.map((i) => i.collectible_id));
  const currentEnergy = Number(p?.energy ?? 0);
  const convert = useAction(
    (n: number) => rpc<{ energy_gained: number }>("convert_eggs", { p_eggs: n }),
    { success: (x) => toast.success(`+${x.energy_gained} Fossil Energy ⚡`) },
  );
  const feedM = useAction(
    async (n: number) => {
      const res = await rpc("feed_dinosaur", { p_energy: n });
      return { res, spent: n };
    },
    {
      success: ({ spent }) =>
        toast("Nom nom! Your dino grew.", {
          description: `-${spent} Fossil Energy spent`,
        }),
    },
  );
  const unlock = useAction(
    async (item: UnlockDialogItem) => {
      const res = await rpc("unlock_collectible", { p_collectible_id: item.id });
      return { res, item };
    },
    {
      success: ({ item }) => {
        if (item.costEnergy > 0) {
          toast(`Unlocked ${item.name}!`, {
            description: `-${item.costEnergy} Fossil Energy spent`,
          });
        } else {
          toast.success(`Unlocked ${item.name}!`);
        }
      },
    },
  );

  function requestUnlock(item: UnlockDialogItem) {
    if (owned.has(item.id) || unlockInFlightRef.current || unlock.isPending) return;
    if (item.costEnergy <= 0) {
      void confirmUnlock(item);
      return;
    }
    setPendingUnlock(item);
  }

  async function confirmUnlock(item: UnlockDialogItem) {
    if (unlockInFlightRef.current || unlock.isPending) return;
    unlockInFlightRef.current = true;
    try {
      await unlock.mutateAsync(item);
      setPendingUnlock(null);
    } catch {
      // Error toast is handled by useAction; keep modal open/closed cleanly.
      setPendingUnlock(null);
    } finally {
      unlockInFlightRef.current = false;
    }
  }
  const activate = useAction((id: string) => rpc("set_active_dinosaur", { p_dinosaur_id: id }));
  const skin = useAction((s: string | null) =>
    rpc("equip_skin", { p_dinosaur_id: dino?.id, p_skin_id: s }),
  );

  const progression = useMapProgression();
  const openGallery = () => navigate({ to: "/world", search: { view: "maps" } });
  const openJournal = () => navigate({ to: "/world", search: { view: "journal" } });
  const returnToValley = () => navigate({ to: "/world", search: {} });
  const selectMap = (id: PrehistoricMapId) =>
    id === "valley" ? returnToValley() : navigate({ to: "/world", search: { map: id } });

  if (search.view === "journal") {
    return (
      <CollectionJournal
        collectibles={cols ?? []}
        ownedIds={owned}
        userDinos={dinos ?? []}
        activeDinoId={p?.active_dinosaur_id}
        badges={progression.badges}
        onSelectMap={selectMap}
        onOpenGallery={openGallery}
        onReturnToValley={returnToValley}
      />
    );
  }

  if (search.view === "maps") {
    return (
      <PrehistoricMapGallery
        onSelectMap={selectMap}
        onReturnToValley={returnToValley}
        onOpenJournal={openJournal}
        mapStatuses={progression.statuses}
        energyMilestoneTotal={progression.energyMilestoneTotal}
      />
    );
  }

  if (search.map && search.map !== "valley") {
    return (
      <PrehistoricMapDetail
        map={getPrehistoricMapById(search.map)}
        dinoSpecies={dino?.species_id ?? "sproutling"}
        dinoSkin={dino?.skin_id}
        dinoStage={st.stage}
        dinoScale={st.scale}
        dinoNickname={dino?.nickname}
        onSelectMap={selectMap}
        onOpenGallery={openGallery}
        onReturnToValley={returnToValley}
        onOpenJournal={openJournal}
        unlockStatus={progression.statuses[search.map]}
        mapStatuses={progression.statuses}
        onCreatureDiscovered={progression.claimCreatureReward}
        onActivityCompleted={progression.claimActivityReward}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dinosaur World"
        action={
          <div className="flex gap-2">
            <EggBadge value={p?.eggs} />
            <EnergyBadge value={p?.energy} />
          </div>
        }
      />
      <PrehistoricWorldStrip
        onOpenGallery={openGallery}
        onSelectMap={selectMap}
        onOpenJournal={openJournal}
        mapStatuses={progression.statuses}
      />
      <div className="relative overflow-hidden rounded-3xl">
        <img src={worldBg} alt="" className="h-72 w-full object-cover sm:h-96" />
        <DinoArt
          species={dino?.species_id ?? "sproutling"}
          skin={dino?.skin_id}
          stage={st.stage}
          scale={st.scale}
          className="absolute inset-x-0 bottom-4 mx-auto h-56 w-56 sm:h-72 sm:w-72"
        />
      </div>
      <Card>
        <h2 className="text-xl font-semibold">
          {dino?.nickname} — {st.name} ({dino?.xp ?? 0} XP)
        </h2>
        <Bar value={st.progress} className="mt-2" />
        <p className="mt-1 text-sm text-muted-foreground">
          {st.next
            ? `${st.toNext} XP to the next stage. Reading and Fossil Energy both help it grow.`
            : "Fully grown!"}
        </p>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold">Convert eggs → energy</h2>
          <p className="text-sm text-muted-foreground">1 egg = {r["energy_per_egg"] ?? 3} energy</p>
          <div className="mt-3 flex gap-2">
            <input
              type="number"
              min={1}
              value={eggs}
              onChange={(e) => setEggs(+e.target.value)}
              className="w-24 rounded-xl border-2 border-input px-3"
              aria-label="Eggs to convert"
            />
            <button
              disabled={convert.isPending}
              onClick={() => convert.mutate(eggs)}
              className="rounded-full bg-primary px-4 py-2 font-bold text-primary-foreground"
            >
              Convert
            </button>
          </div>
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">Feed your dinosaur</h2>
          <p className="text-sm text-muted-foreground">
            1 energy = {r["dino_xp_per_energy"] ?? 1} growth XP
          </p>
          <div className="mt-3 flex gap-2">
            <input
              type="number"
              min={1}
              value={feed}
              onChange={(e) => setFeed(+e.target.value)}
              className="w-24 rounded-xl border-2 border-input px-3"
              aria-label="Energy to feed"
            />
            <button
              disabled={feedM.isPending}
              onClick={() => feedM.mutate(feed)}
              className="rounded-full bg-accent px-4 py-2 font-bold text-accent-foreground"
            >
              Feed
            </button>
          </div>
        </Card>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold">Collection</h2>
        <button
          type="button"
          onClick={openJournal}
          className="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-bold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <BookOpen className="h-4 w-4 shrink-0" aria-hidden />
          <span>Open Collection Journal</span>
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cols?.map((c) => {
          const has = owned.has(c.id);
          const myDino = dinos?.find((d) => d.species_id === c.id);
          return (
            <Card key={c.id} className={has ? "" : "opacity-80"}>
              {c.kind === "species" ? (
                <DinoArt species={c.id} className={`h-24 ${has ? "" : "grayscale"}`} />
              ) : (
                <DinoArt
                  species={dino?.species_id ?? "sproutling"}
                  skin={c.id}
                  className={`h-24 ${has ? "" : "grayscale"}`}
                />
              )}
              <h3 className="mt-2 font-semibold">{c.name}</h3>
              <p className="text-xs text-muted-foreground">{c.description}</p>
              <div className="mt-2">
                {!has ? (
                  <button
                    type="button"
                    disabled={unlock.isPending}
                    onClick={() =>
                      requestUnlock({
                        id: c.id,
                        name: c.name,
                        kind: c.kind,
                        costEnergy: Number(c.cost_energy),
                      })
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-energy px-3 py-1 text-sm font-bold text-energy-foreground disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Lock className="h-3 w-3" aria-hidden />{" "}
                    {c.cost_energy > 0 ? `${c.cost_energy} energy` : "Free"}
                  </button>
                ) : c.kind === "species" ? (
                  myDino?.id === dino?.id ? (
                    <span className="text-sm font-bold text-primary">Active</span>
                  ) : (
                    <button
                      onClick={() => myDino && activate.mutate(myDino.id)}
                      className="rounded-full bg-secondary px-3 py-1 text-sm font-bold"
                    >
                      Make active
                    </button>
                  )
                ) : dino?.skin_id === c.id ? (
                  <button
                    onClick={() => skin.mutate(null)}
                    className="rounded-full bg-secondary px-3 py-1 text-sm font-bold"
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    onClick={() => skin.mutate(c.id)}
                    className="rounded-full bg-secondary px-3 py-1 text-sm font-bold"
                  >
                    Equip
                  </button>
                )}
              </div>
            </Card>
          );
        })}
      </div>
      <Card>
        <h2 className="text-lg font-semibold">Reward history</h2>
        <ul className="mt-2 divide-y divide-border text-sm">
          {tx?.map((t) => {
            const currencyLabel =
              t.currency === "energy"
                ? "Fossil Energy"
                : t.currency === "eggs"
                  ? "Dino Eggs"
                  : t.currency;
            return (
              <li key={t.id} className="flex justify-between gap-2 py-1.5">
                <span>{t.reason}</span>
                <span
                  className={
                    t.amount > 0
                      ? "shrink-0 font-bold text-primary"
                      : "shrink-0 font-bold text-amber-800 dark:text-amber-300"
                  }
                >
                  {t.amount > 0 ? "+" : ""}
                  {t.amount} {currencyLabel}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>
      <Card>
        <h2 className="text-lg font-semibold">How rewards work</h2>
        <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
          {rules?.rows.map((x) => (
            <li key={x.key}>
              {x.description}: <b>{x.value}</b>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">
          Reading time is measured while the app is open and you're active. It's a fair estimate,
          not proof of understanding.
        </p>
      </Card>
      <UnlockConfirmDialog
        item={pendingUnlock}
        balance={currentEnergy}
        pending={unlock.isPending}
        onCancel={() => {
          if (!unlock.isPending) setPendingUnlock(null);
        }}
        onConfirm={() => {
          if (pendingUnlock) void confirmUnlock(pendingUnlock);
        }}
        onGoRead={() => {
          setPendingUnlock(null);
          void navigate({ to: "/explore" });
        }}
      />
    </div>
  );
}
