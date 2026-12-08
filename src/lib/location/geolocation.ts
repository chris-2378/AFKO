/**
 * Browser location (AFKO map guide, "Live location").
 * Always call these only after AFKO's own permission prompt has been accepted.
 * Public reports use getCurrentLocation(); watchLiveLocation() is for
 * authorised responder tracking only and must be stopped when the screen closes.
 */

export type AfkoLocation = {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  timestamp: string;
};

const MESSAGES: Record<number, string> = {
  1: "Location permission was refused. You can pick the place on the map or choose your quarter instead.",
  2: "Your phone could not find your location. Try again outside, or choose your quarter.",
  3: "Finding your location took too long. Try again outside with a view of the sky, or put the pin on the map, or choose your quarter.",
};

export function getCurrentLocation(): Promise<AfkoLocation> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("Location is not supported on this device."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyMeters: position.coords.accuracy ?? null,
          timestamp: new Date(position.timestamp).toISOString(),
        }),
      (error) => reject(new Error(MESSAGES[error.code] ?? error.message)),
      // with no internet the phone has no network help for its first GPS fix: allow longer
      // and accept a fix from the last few minutes
      navigator.onLine ? { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 } : { enableHighAccuracy: true, timeout: 45000, maximumAge: 300000 },
    );
  });
}

export function watchLiveLocation(
  onLocation: (location: AfkoLocation) => void,
  onError: (error: GeolocationPositionError) => void,
): number {
  return navigator.geolocation.watchPosition(
    (position) =>
      onLocation({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracyMeters: position.coords.accuracy ?? null,
        timestamp: new Date(position.timestamp).toISOString(),
      }),
    onError,
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
  );
}

export function stopWatchingLocation(watchId: number): void {
  navigator.geolocation.clearWatch(watchId);
}
