import { useEffect, useRef, useState } from 'react';
import { FlightState } from '../types';

export interface AviationSchedule {
  source: 'aviationstack';
  flightDate: string;
  airlineName: string;
  airlineCode: string;
  flightNumber: string;
  codeshare: string | null;
  status: string;
  aircraftReg: string | null;
  aircraftModel: string | null;
  depAirport: string;
  depIata: string;
  depIcao: string;
  depTimezone: string;
  depScheduled: string;
  depActual: string;
  depRunway: string;
  depTime: string;
  depTerminal: string | null;
  depGate: string | null;
  depDelayMin: number | null;
  arrAirport: string;
  arrIata: string;
  arrIcao: string;
  arrTimezone: string;
  arrScheduled: string;
  arrEstimated: string;
  arrRunway: string;
  arrTime: string;
  arrTerminal: string | null;
  arrGate: string | null;
  arrBaggage: string | null;
  arrDelayMin: number | null;
  totalDuration: string;
  progressPct: number;
  remainingDuration: string;
}

function formatClock(iso: string | null | undefined): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function formatMins(totalMins: number): string {
  const safe = Math.max(1, Math.round(totalMins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

/**
 * Fetches full airline schedule, runway, gate, baggage, aircraft registration,
 * and timezone details from AviationStack via /api/aviation on flight selection.
 */
export function useFlightSchedule(selectedFlight: FlightState | null) {
  const cacheRef = useRef<Map<string, AviationSchedule | null>>(new Map());
  const [schedule, setSchedule] = useState<AviationSchedule | null>(null);
  const [loading, setLoading] = useState(false);

  const selectedCallsign = selectedFlight?.callsign.trim().toUpperCase() ?? null;
  const selectedCountry = selectedFlight?.originCountry ?? 'Unknown';
  const selectedType = selectedFlight?.aircraftType ?? null;

  useEffect(() => {
    if (!selectedCallsign) {
      setSchedule(null);
      setLoading(false);
      return;
    }

    const callsign = selectedCallsign;
    if (cacheRef.current.has(callsign)) {
      setSchedule(cacheRef.current.get(callsign) ?? null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    const lookup = async () => {
      try {
        const res = await fetch(
          `/api/aviation?flight_icao=${encodeURIComponent(callsign)}&limit=1`
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const item = Array.isArray(json.data) ? json.data[0] : null;
        if (!item) {
          cacheRef.current.set(callsign, null);
          if (!cancelled) setSchedule(null);
          return;
        }

        const depIso = item.departure?.actual || item.departure?.estimated || item.departure?.scheduled;
        const arrIso = item.arrival?.actual || item.arrival?.estimated || item.arrival?.scheduled;
        const depMs = depIso ? new Date(depIso).getTime() : NaN;
        const arrMs = arrIso ? new Date(arrIso).getTime() : NaN;
        const nowMs = Date.now();

        let totalMins = 120;
        let remainingMins = 60;
        let progressPct = 50;

        if (!Number.isNaN(depMs) && !Number.isNaN(arrMs) && arrMs > depMs) {
          totalMins = Math.max(1, (arrMs - depMs) / 60000);
          if (nowMs <= depMs) {
            // Flight hasn't departed yet in schedule window
            remainingMins = totalMins;
            progressPct = 0;
          } else if (nowMs >= arrMs) {
            remainingMins = 0;
            progressPct = 100;
          } else {
            remainingMins = Math.min(totalMins, Math.max(0, (arrMs - nowMs) / 60000));
            progressPct = Math.min(99, Math.max(1, Math.round(((nowMs - depMs) / (arrMs - depMs)) * 100)));
          }
        }

        const parsed: AviationSchedule = {
          source: 'aviationstack',
          flightDate: item.flight_date ?? '--',
          airlineName:
            item.airline?.name && item.airline.name !== 'empty'
              ? item.airline.name
              : selectedCountry,
          airlineCode: item.airline?.iata || item.airline?.icao || '--',
          flightNumber: item.flight?.iata || item.flight?.icao || callsign,
          codeshare: item.flight?.codeshared?.flight_iata?.toUpperCase() ?? null,
          status: String(item.flight_status ?? 'active').toUpperCase(),
          aircraftReg: item.aircraft?.registration ?? null,
          aircraftModel: item.aircraft?.icao || item.aircraft?.iata || selectedType || null,
          depAirport: item.departure?.airport ?? 'Origin',
          depIata: item.departure?.iata ?? '---',
          depIcao: item.departure?.icao ?? '----',
          depTimezone: item.departure?.timezone ?? '--',
          depScheduled: formatClock(item.departure?.scheduled),
          depActual: formatClock(item.departure?.actual),
          depRunway: formatClock(item.departure?.actual_runway || item.departure?.estimated_runway),
          depTime: formatClock(depIso),
          depTerminal: item.departure?.terminal ?? null,
          depGate: item.departure?.gate ?? null,
          depDelayMin: typeof item.departure?.delay === 'number' ? item.departure.delay : null,
          arrAirport: item.arrival?.airport ?? 'Destination',
          arrIata: item.arrival?.iata ?? '---',
          arrIcao: item.arrival?.icao ?? '----',
          arrTimezone: item.arrival?.timezone ?? '--',
          arrScheduled: formatClock(item.arrival?.scheduled),
          arrEstimated: formatClock(item.arrival?.estimated || item.arrival?.actual),
          arrRunway: formatClock(item.arrival?.actual_runway || item.arrival?.estimated_runway),
          arrTime: formatClock(arrIso),
          arrTerminal: item.arrival?.terminal ?? null,
          arrGate: item.arrival?.gate ?? null,
          arrBaggage: item.arrival?.baggage ?? null,
          arrDelayMin: typeof item.arrival?.delay === 'number' ? item.arrival.delay : null,
          totalDuration: formatMins(totalMins),
          progressPct,
          remainingDuration: formatMins(remainingMins),
        };

        cacheRef.current.set(callsign, parsed);
        if (!cancelled) setSchedule(parsed);
      } catch {
        if (!cancelled) setSchedule(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    lookup();

    return () => {
      cancelled = true;
    };
  }, [selectedCallsign, selectedCountry, selectedType]);

  return { liveSchedule: schedule, loadingSchedule: loading };
}
