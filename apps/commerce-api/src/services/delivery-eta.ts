const earthRadiusKm = 6371;
const urbanRoadDetourFactor = 1.3;
const averageUrbanDeliverySpeedKmh = 20;

export interface Coordinates {
  latitude: number;
  longitude: number;
}

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function distanceKm(origin: Coordinates, destination: Coordinates): number {
  const latitudeDelta = radians(destination.latitude - origin.latitude);
  const longitudeDelta = radians(destination.longitude - origin.longitude);
  const originLatitude = radians(origin.latitude);
  const destinationLatitude = radians(destination.latitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(originLatitude) *
      Math.cos(destinationLatitude) *
      Math.sin(longitudeDelta / 2) ** 2;
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

export function calculateDeliveryEta(
  restaurant: Coordinates,
  destination: Coordinates,
  preparationMinutes: number,
) {
  const roadDistanceKm = distanceKm(restaurant, destination) * urbanRoadDetourFactor;
  const travelMinutes = Math.ceil((roadDistanceKm / averageUrbanDeliverySpeedKmh) * 60);
  return {
    preparationMinutes,
    distanceKm: Number(roadDistanceKm.toFixed(2)),
    travelMinutes,
    totalMinutes: preparationMinutes + travelMinutes,
  };
}

export function parseCoordinates(latitude: unknown, longitude: unknown): Coordinates | undefined {
  if (latitude === undefined && longitude === undefined) return undefined;
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) return undefined;
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) return undefined;
  return { latitude: lat, longitude: lng };
}
