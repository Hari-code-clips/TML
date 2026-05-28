"use client";

/**
 * TestDriveRoute — map thumbnail + route summary.
 * visual_hint: "test_drive_route"
 */

interface Props {
  data: Record<string, unknown>;
}

export default function TestDriveRoute({ data }: Props) {
  const dealer = (data.dealer as Record<string, string> | null) ?? {};
  const slot = data.slot as string | null;
  const routeSummary = data.route_summary as string | null;
  const distanceKm = data.distance_km as number | null;
  const durationMin = data.duration_min as number | null;
  const staticMapUrl = data.static_map_url as string | null;
  const waypoints = (data.waypoints as string[]) ?? [];
  const bookingId = data.booking_id as string | null;

  return (
    <div className="space-y-3">
      <p className="font-heading text-title-sm text-on-surface">Test Drive Route</p>

      {/* Map thumbnail */}
      {staticMapUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={staticMapUrl}
          alt="Test drive route map"
          className="w-full rounded-xl object-cover border border-outline-variant"
        />
      ) : (
        <div className="w-full h-32 rounded-xl bg-surface-container-lowest border border-outline-variant flex items-center justify-center text-on-surface-variant text-body-sm">
          Route map loading...
        </div>
      )}

      {/* Route details */}
      <div className="bg-surface-container rounded-xl p-3 space-y-2">
        {routeSummary && (
          <p className="text-body-sm text-on-surface">{routeSummary}</p>
        )}
        <div className="flex gap-4 text-body-sm text-on-surface-variant">
          {distanceKm && <span>{distanceKm} km</span>}
          {durationMin && <span>~{durationMin} min</span>}
        </div>
        {waypoints.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {waypoints.map((wp, i) => (
              <span key={i} className="text-[11px] bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                {wp}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Booking details */}
      {(dealer.name || slot) && (
        <div className="bg-surface-container rounded-xl p-3 text-body-sm space-y-1">
          {dealer.name && (
            <p className="font-semibold text-on-surface">{dealer.name}</p>
          )}
          {slot && (
            <p className="text-on-surface-variant">
              Slot: {new Date(slot).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
            </p>
          )}
          {bookingId && (
            <p className="text-on-surface-variant text-[11px] font-mono">Booking: {bookingId}</p>
          )}
        </div>
      )}
    </div>
  );
}
