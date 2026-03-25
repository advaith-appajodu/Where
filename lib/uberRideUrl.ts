/**
 * Opens Uber’s ride flow with destination (and optional pickup) via universal link.
 * @see https://developer.uber.com/docs/riders/ride-requests/tutorials/deep-links/introduction
 */

export interface UberRideDestination {
  name: string;
  latitude: number;
  longitude: number;
}

export interface UberRidePickup {
  latitude: number;
  longitude: number;
  /** Shown as pickup label in Uber (e.g. "Your location"). */
  label?: string;
}

/** `NEXT_PUBLIC_UBER_CLIENT_ID` — optional; improves attribution per Uber docs. */
export function buildUberLookingUrl(destination: UberRideDestination, pickup?: UberRidePickup | null): string {
  const clientId = process.env.NEXT_PUBLIC_UBER_CLIENT_ID;
  const drop = {
    latitude: destination.latitude,
    longitude: destination.longitude,
    addressLine1: destination.name.trim().slice(0, 200) || "Destination",
  };

  const params = new URLSearchParams();
  if (clientId) params.set("client_id", clientId);

  if (pickup) {
    params.set(
      "pickup",
      JSON.stringify({
        latitude: pickup.latitude,
        longitude: pickup.longitude,
        addressLine1: pickup.label ?? "Pickup",
      })
    );
  }

  params.set("drop[0]", JSON.stringify(drop));

  return `https://m.uber.com/looking?${params.toString()}`;
}
