import type { PrehistoricMapId } from "@/lib/prehistoric-maps";

/**
 * Lightweight, pointer-events-none ambient animation overlay tailored to each
 * prehistoric environment. Uses compositor-only CSS transforms/opacity and
 * automatically pauses when reduced motion is enabled or toggled off.
 */
export function PrehistoricAtmosphere({
  mapId,
  paused = false,
}: {
  mapId: PrehistoricMapId;
  paused?: boolean;
}) {
  if (paused || mapId === "valley") return null;

  if (mapId === "triassic") {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Warm drifting volcanic haze near the cinder cones */}
        <div
          className="absolute top-[6%] right-[6%] h-24 w-48 rounded-full bg-amber-100/40 blur-2xl"
          style={{ animation: "pm-drift-slow 14s ease-in-out infinite" }}
        />
        <div
          className="absolute top-[14%] right-[20%] h-16 w-36 rounded-full bg-orange-200/35 blur-xl"
          style={{ animation: "pm-drift-slow 18s ease-in-out infinite reverse" }}
        />
        {/* Rising ash & warm dust motes */}
        {[
          { left: "69%", bottom: "68%", delay: "0s", dur: "6.5s", size: 4 },
          { left: "75%", bottom: "66%", delay: "2.1s", dur: "7.2s", size: 3 },
          { left: "63%", bottom: "64%", delay: "4s", dur: "8s", size: 4 },
          { left: "26%", bottom: "30%", delay: "1.4s", dur: "9s", size: 3 },
          { left: "44%", bottom: "24%", delay: "3.2s", dur: "8.4s", size: 3 },
        ].map((p, i) => (
          <span
            key={i}
            className="absolute rounded-full bg-amber-100/75"
            style={{
              left: p.left,
              bottom: p.bottom,
              width: p.size,
              height: p.size,
              animation: `pm-rise-fade ${p.dur} ease-out ${p.delay} infinite`,
            }}
          />
        ))}
      </div>
    );
  }

  if (mapId === "jurassic") {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Drifting cool valley mist layers */}
        <div
          className="absolute top-[28%] left-[18%] h-20 w-72 rounded-full bg-emerald-50/45 blur-2xl"
          style={{ animation: "pm-drift-slow 16s ease-in-out infinite" }}
        />
        <div
          className="absolute top-[42%] right-[10%] h-24 w-64 rounded-full bg-teal-50/40 blur-2xl"
          style={{ animation: "pm-drift-slow 21s ease-in-out infinite reverse" }}
        />
        {/* Golden-green forest pollen motes */}
        {[
          { left: "22%", top: "24%", delay: "0s", dur: "8s" },
          { left: "41%", top: "36%", delay: "2.5s", dur: "9.5s" },
          { left: "64%", top: "30%", delay: "1.2s", dur: "7.8s" },
          { left: "32%", top: "54%", delay: "3.8s", dur: "8.6s" },
          { left: "78%", top: "48%", delay: "4.6s", dur: "9.2s" },
        ].map((m, i) => (
          <span
            key={i}
            className="absolute h-1.5 w-1.5 rounded-full bg-lime-100/80"
            style={{
              left: m.left,
              top: m.top,
              animation: `pm-float-mote ${m.dur} ease-in-out ${m.delay} infinite`,
            }}
          />
        ))}
      </div>
    );
  }

  if (mapId === "cretaceous") {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Subtle sparkling sunlight glints along the river delta */}
        <div
          className="absolute top-[52%] left-[38%] h-10 w-28 rounded-full bg-sky-50/45 blur-lg"
          style={{ animation: "pm-shimmer 5.5s ease-in-out infinite" }}
        />
        <div
          className="absolute top-[60%] left-[52%] h-8 w-24 rounded-full bg-white/40 blur-md"
          style={{ animation: "pm-shimmer 6.8s ease-in-out 1.4s infinite" }}
        />
        {/* Drifting magnolia blossoms */}
        {[
          { left: "14%", top: "32%", delay: "0s", dur: "8.5s" },
          { left: "26%", top: "24%", delay: "2.2s", dur: "9.8s" },
          { left: "68%", top: "40%", delay: "1.1s", dur: "8.9s" },
          { left: "48%", top: "28%", delay: "3.6s", dur: "10.2s" },
          { left: "80%", top: "50%", delay: "4.8s", dur: "9s" },
        ].map((p, i) => (
          <span
            key={i}
            className="absolute h-2 w-3 rounded-full bg-pink-100/90 shadow-xs"
            style={{
              left: p.left,
              top: p.top,
              animation: `pm-float-mote ${p.dur} ease-in-out ${p.delay} infinite`,
            }}
          />
        ))}
      </div>
    );
  }

  if (mapId === "oceans") {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Shimmering diagonal surface sunbeam shafts */}
        <div
          className="absolute -top-8 left-[32%] h-[78%] w-24 -rotate-12 bg-gradient-to-b from-amber-100/45 via-cyan-100/15 to-transparent blur-md"
          style={{ animation: "pm-shimmer 6.4s ease-in-out infinite" }}
        />
        <div
          className="absolute -top-8 left-[54%] h-[82%] w-28 rotate-6 bg-gradient-to-b from-amber-50/40 via-teal-100/15 to-transparent blur-md"
          style={{ animation: "pm-shimmer 7.6s ease-in-out 1.8s infinite" }}
        />
        {/* Rising ocean bubble streams */}
        {[
          { left: "8%", bottom: "18%", delay: "0s", dur: "6.2s", size: 6 },
          { left: "12%", bottom: "12%", delay: "2.4s", dur: "7.1s", size: 4 },
          { left: "18%", bottom: "26%", delay: "1.1s", dur: "5.8s", size: 5 },
          { left: "84%", bottom: "22%", delay: "0.7s", dur: "6.7s", size: 6 },
          { left: "89%", bottom: "14%", delay: "3.1s", dur: "7.5s", size: 4 },
          { left: "78%", bottom: "30%", delay: "4.2s", dur: "6.1s", size: 5 },
        ].map((b, i) => (
          <span
            key={i}
            className="absolute rounded-full border border-cyan-50/80 bg-white/30"
            style={{
              left: b.left,
              bottom: b.bottom,
              width: b.size,
              height: b.size,
              animation: `pm-rise-fade ${b.dur} ease-in-out ${b.delay} infinite`,
            }}
          />
        ))}
      </div>
    );
  }

  // Prehistoric Skies
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Drifting high-altitude cloud wisps */}
      <div
        className="absolute top-[16%] left-[12%] h-14 w-64 rounded-full bg-white/35 blur-xl"
        style={{ animation: "pm-drift-slow 20s ease-in-out infinite" }}
      />
      <div
        className="absolute top-[30%] right-[16%] h-12 w-56 rounded-full bg-amber-50/35 blur-xl"
        style={{ animation: "pm-drift-slow 24s ease-in-out infinite reverse" }}
      />
      {/* Graceful distant pterosaur silhouette gliding high across the horizon */}
      <svg
        viewBox="0 0 64 20"
        className="absolute top-[19%] left-0 h-5 w-14 text-slate-800/55"
        style={{ animation: "pm-glide 22s linear infinite" }}
      >
        <path
          d="M2 12 Q18 2 30 9 L36 8 Q48 1 62 11 Q48 7 37 12 L32 14 L27 12 Q16 8 2 12 Z"
          fill="currentColor"
        />
      </svg>
      <svg
        viewBox="0 0 64 20"
        className="absolute top-[27%] left-0 h-3.5 w-10 text-slate-800/40"
        style={{ animation: "pm-glide 29s linear 9s infinite" }}
      >
        <path
          d="M2 12 Q18 2 30 9 L36 8 Q48 1 62 11 Q48 7 37 12 L32 14 L27 12 Q16 8 2 12 Z"
          fill="currentColor"
        />
      </svg>
    </div>
  );
}
