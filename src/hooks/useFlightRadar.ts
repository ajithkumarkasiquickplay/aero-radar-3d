import { useEffect, useState } from 'react';
import { AIRSPACE_SECTORS, FlightState, MAJOR_HUBS, SectorId } from '../types';
import { bearingDeg } from '../utils/geo';

function makeRouteFlight(
  icao24: string,
  callsign: string,
  originCountry: string,
  fromCode: string,
  toCode: string,
  progressT: number,
  altitudeM: number,
  velocityMs: number,
  aircraftType: string
): FlightState {
  const origin = MAJOR_HUBS.find((h) => h.iata === fromCode) ?? MAJOR_HUBS[0];
  const dest = MAJOR_HUBS.find((h) => h.iata === toCode) ?? MAJOR_HUBS[1];
  const lat = origin.lat + (dest.lat - origin.lat) * progressT;
  const lon = origin.lon + (dest.lon - origin.lon) * progressT;
  return {
    icao24,
    callsign,
    originCountry,
    lat,
    lon,
    altitudeM,
    velocityMs,
    headingDeg: bearingDeg(lat, lon, dest.lat, dest.lon),
    onGround: false,
    route: `${fromCode} → ${toCode}`,
    aircraftType,
  };
}

const SIMULATED_FLIGHTS: Record<SectorId, FlightState[]> = {
  india: [
    makeRouteFlight('800b12', 'AIC101', 'India', 'DEL', 'JFK', 0.14, 10970, 248, 'B77W'),
    makeRouteFlight('800c44', 'IGO6241', 'India', 'DEL', 'MAA', 0.56, 10360, 232, 'A21N'),
    makeRouteFlight('800d91', 'VTI822', 'India', 'BOM', 'DEL', 0.44, 11280, 250, 'A20N'),
    makeRouteFlight('801a08', 'UAE515', 'UAE', 'DEL', 'DXB', 0.35, 11890, 262, 'A388'),
    makeRouteFlight('801f33', 'SIA423', 'Singapore', 'BOM', 'SIN', 0.38, 11580, 256, 'A359'),
    makeRouteFlight('802b19', 'IGO209', 'India', 'CCU', 'DEL', 0.62, 9850, 224, 'A20N'),
    makeRouteFlight('802e77', 'AKJ1402', 'India', 'BLR', 'BOM', 0.48, 8900, 215, 'B38M'),
    makeRouteFlight('803c11', 'QTR573', 'Qatar', 'BLR', 'DOH', 0.32, 11600, 258, 'B789'),
    makeRouteFlight('804a21', 'IGO5032', 'India', 'MAA', 'HYD', 0.52, 9450, 228, 'A20N'),
    makeRouteFlight('805d88', 'AIC440', 'India', 'DEL', 'BLR', 0.41, 10670, 240, 'A321'),
  ],
  europe: [
    makeRouteFlight('4ca112', 'BAW117', 'United Kingdom', 'LHR', 'JFK', 0.18, 10970, 248, 'B77W'),
    makeRouteFlight('3c6444', 'DLH400', 'Germany', 'FRA', 'JFK', 0.22, 11280, 254, 'B748'),
    makeRouteFlight('394a18', 'AFR066', 'France', 'CDG', 'LAX', 0.16, 11580, 251, 'A359'),
    makeRouteFlight('484c22', 'KLM641', 'Netherlands', 'AMS', 'JFK', 0.24, 10670, 242, 'B789'),
    makeRouteFlight('4b1801', 'SWR160', 'Switzerland', 'ZRH', 'NRT', 0.15, 11100, 246, 'B77W'),
    makeRouteFlight('4ca891', 'RYR4412', 'Ireland', 'DUB', 'MAD', 0.55, 10200, 230, 'B738'),
  ],
  'north-america': [
    makeRouteFlight('a12345', 'DAL105', 'United States', 'JFK', 'SFO', 0.42, 11280, 252, 'B763'),
    makeRouteFlight('a67890', 'UAL882', 'United States', 'LAX', 'ORD', 0.58, 11580, 258, 'B78X'),
    makeRouteFlight('a99211', 'AAL20', 'United States', 'BOS', 'DFW', 0.46, 10360, 238, 'A321'),
    makeRouteFlight('c01234', 'ACA854', 'Canada', 'YYZ', 'LHR', 0.28, 11400, 249, 'B789'),
  ],
  global: [],
};
SIMULATED_FLIGHTS.global = [
  ...SIMULATED_FLIGHTS.india,
  ...SIMULATED_FLIGHTS.europe,
  ...SIMULATED_FLIGHTS['north-america'],
];

/**
 * Fetches live aircraft state vectors from OpenSky Network for the active sector
 * every 12 seconds, with dead-reckoning motion and automatic simulated fallback.
 */
export function useFlightRadar(sectorId: SectorId) {
  const [flights, setFlights] = useState<FlightState[]>(SIMULATED_FLIGHTS[sectorId]);
  const [isLive, setIsLive] = useState(false);
  const [lastSync, setLastSync] = useState('CONNECTING...');

  useEffect(() => {
    let active = true;
    const sector = AIRSPACE_SECTORS.find((s) => s.id === sectorId) ?? AIRSPACE_SECTORS[0];

    const fetchFlights = async () => {
      try {
        const base = import.meta.env.DEV
          ? '/api/opensky'
          : 'https://opensky-network.org/api/states/all';
        const url = sector.bounds
          ? `${base}?lamin=${sector.bounds.lamin}&lomin=${sector.bounds.lomin}&lamax=${sector.bounds.lamax}&lomax=${sector.bounds.lomax}`
          : base;

        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!active || !Array.isArray(json.states)) throw new Error('Invalid payload');

        const parsed: FlightState[] = [];
        for (const s of json.states) {
          if (parsed.length >= 90) break;
          const lon = s[5];
          const lat = s[6];
          const alt = s[7] ?? s[13] ?? 9500;
          const vel = s[9] ?? 220;
          const hdg = s[10] ?? 0;
          const onGround = Boolean(s[8]);
          const callsign = String(s[1] ?? '').trim();

          if (typeof lat !== 'number' || typeof lon !== 'number' || onGround || !callsign) {
            continue;
          }

          parsed.push({
            icao24: String(s[0]),
            callsign,
            originCountry: String(s[2] ?? 'Unknown'),
            lat,
            lon,
            altitudeM: Number(alt),
            velocityMs: Number(vel),
            headingDeg: Number(hdg),
            onGround,
          });
        }

        if (parsed.length > 0 && active) {
          setFlights(parsed);
          setIsLive(true);
          setLastSync(new Date().toLocaleTimeString('en-GB', { timeZone: 'UTC' }) + 'Z');
        } else {
          throw new Error('Empty airborne states');
        }
      } catch {
        if (!active) return;
        setFlights(SIMULATED_FLIGHTS[sectorId]);
        setIsLive(false);
        setLastSync('SIMULATED');
      }
    };

    fetchFlights();
    const pollTimer = window.setInterval(fetchFlights, 12000);

    // 1s dead-reckoning step so flights glide continuously between polls
    const driftTimer = window.setInterval(() => {
      setFlights((prev) =>
        prev.map((f) => {
          const rad = (f.headingDeg * Math.PI) / 180;
          const degPerSec = (f.velocityMs / 111320) * 2.5;
          return {
            ...f,
            lat: Math.max(-85, Math.min(85, f.lat + Math.cos(rad) * degPerSec)),
            lon: ((f.lon + 180 + Math.sin(rad) * degPerSec) % 360) - 180,
          };
        })
      );
    }, 1000);

    return () => {
      active = false;
      window.clearInterval(pollTimer);
      window.clearInterval(driftTimer);
    };
  }, [sectorId]);

  const enrichFlight = (icao24: string, route: string, aircraftType?: string | null) => {
    setFlights((prev) =>
      prev.map((f) =>
        f.icao24 === icao24
          ? { ...f, route, aircraftType: aircraftType ?? f.aircraftType }
          : f
      )
    );
  };

  return { flights, isLive, lastSync, enrichFlight };
}
