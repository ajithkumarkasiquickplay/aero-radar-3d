import * as THREE from 'three';

export const EARTH_RADIUS = 2.0;

/**
 * Converts geographic (lat, lon) in degrees to 3D Cartesian coordinates on a sphere.
 */
export function latLonToVec3(lat: number, lon: number, radius = EARTH_RADIUS): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

/**
 * Generates points for a smooth great-circle Bezier arc between two (lat, lon) points.
 */
export function buildFlightArcPoints(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  altitudeLift = 0.28
): [number, number, number][] {
  const start = latLonToVec3(lat1, lon1, EARTH_RADIUS + 0.015);
  const end = latLonToVec3(lat2, lon2, EARTH_RADIUS + 0.015);
  const dist = start.distanceTo(end);
  const mid = start.clone().add(end).multiplyScalar(0.5);
  mid.normalize().multiplyScalar(EARTH_RADIUS + Math.min(0.65, dist * altitudeLift));

  const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
  return curve.getPoints(36).map((v) => [v.x, v.y, v.z]);
}

/**
 * Computes great-circle distance in kilometers between two (lat, lon) points.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDuration(hours: number): string {
  const totalMins = Math.max(1, Math.round(hours * 60));
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

/**
 * Computes initial bearing (0..360 deg) from (lat1, lon1) to (lat2, lon2).
 */
export function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = Math.PI / 180;
  const dLon = (lon2 - lon1) * toRad;
  const y = Math.sin(dLon) * Math.cos(lat2 * toRad);
  const x =
    Math.cos(lat1 * toRad) * Math.sin(lat2 * toRad) -
    Math.sin(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
