"use client";

/**
 * LoanerCard — loaner vehicle details + pickup location.
 * visual_hint: "loaner_card"
 */

interface Props {
  data: Record<string, unknown>;
}

export default function LoanerCard({ data }: Props) {
  const model = data.loaner_model as string;
  const color = data.loaner_color as string;
  const availableFrom = data.available_from as string;
  const pickup = data.pickup_location as string;
  const bookingId = data.loaner_booking_id as string | null;

  return (
    <div className="space-y-3">
      <p className="font-heading text-title-sm text-on-surface">Loaner Vehicle</p>

      <div className="bg-surface-container rounded-xl p-4 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
            <span className="text-primary text-lg">🚗</span>
          </div>
          <div>
            <p className="font-semibold text-on-surface">{model || "Tata Loaner Vehicle"}</p>
            {color && <p className="text-body-sm text-on-surface-variant">{color}</p>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-body-sm">
          <div>
            <p className="text-on-surface-variant text-[11px] uppercase tracking-wide">Available From</p>
            <p className="text-on-surface font-medium">
              {availableFrom
                ? new Date(availableFrom).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
                : "TBD"}
            </p>
          </div>
          <div>
            <p className="text-on-surface-variant text-[11px] uppercase tracking-wide">Pickup Location</p>
            <p className="text-on-surface font-medium">{pickup || "Service Centre"}</p>
          </div>
        </div>

        {bookingId && (
          <p className="text-[11px] text-on-surface-variant font-mono">Booking: {bookingId}</p>
        )}
      </div>

      <p className="text-body-sm text-on-surface-variant">
        Gold/Platinum members get loaner vehicles free of charge. Others at ₹500/day.
      </p>
    </div>
  );
}
