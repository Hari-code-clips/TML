"use client";

/**
 * TripPlanCard — text-only trip plan when map is unavailable.
 * Used with visual_hint "trip_plan".
 */

interface TripPlanCardProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

export default function TripPlanCard({ data, onSendTurn }: TripPlanCardProps) {
  // Delegate to TripMap in text-only mode
  const TripMap = require("./TripMap").default;
  return <TripMap data={data} onSendTurn={onSendTurn} />;
}
