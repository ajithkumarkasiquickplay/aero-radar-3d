import { useEffect, useMemo, useState } from 'react';
import { Compass, Crosshair, Eye, Globe, Plane, Radio, Search, X } from 'lucide-react';
import { AIRSPACE_SECTORS, FlightState, GlobeMode, MAJOR_HUBS, SectorId } from '../types';
import { formatDuration, haversineDistanceKm } from '../utils/geo';
import { useFlightSchedule } from '../hooks/useFlightSchedule';

type FlightFilter = 'all' | 'cruise' | 'low' | 'fast';

interface AtcHudProps {
  sectorId: SectorId;
  onChangeSector: (id: SectorId) => void;
  globeMode: GlobeMode;
  onToggleGlobeMode: () => void;
  followMode: boolean;
  onToggleFollow: () => void;
  flights: FlightState[];
  selectedFlight: FlightState | null;
  onSelectFlight: (flight: FlightState | null) => void;
  onEnrichFlight: (icao24: string, route: string, aircraftType?: string | null) => void;
  isLive: boolean;
  lastSync: string;
}

/**
 * Generates a compact 15-minute altitude trend sparkline SVG path from current altitude.
 */
function buildAltitudeSparkline(altitudeM: number): string {
  const altFt = altitudeM * 3.28084;
  const pts: string[] = [];
  for (let i = 0; i <= 10; i++) {
    const x = i * 22;
    const ramp = i < 4 ? (altFt > 28000 ? 0.72 + i * 0.07 : 0.55 + i * 0.1) : 1.0;
    const ripple = Math.sin(i * 1.4) * 1.8;
    const y = Math.max(4, Math.min(24, 24 - ramp * 16 + ripple));
    pts.push(`${i === 0 ? 'M' : 'L'}${x},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

function ZuluClock() {
  const [zulu, setZulu] = useState(
    () => new Date().toLocaleTimeString('en-GB', { timeZone: 'UTC' }) + 'Z'
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setZulu(new Date().toLocaleTimeString('en-GB', { timeZone: 'UTC' }) + 'Z');
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return <span>UTC {zulu}</span>;
}

export function AtcHud({
  sectorId,
  onChangeSector,
  globeMode,
  onToggleGlobeMode,
  followMode,
  onToggleFollow,
  flights,
  selectedFlight,
  onSelectFlight,
  onEnrichFlight,
  isLive,
  lastSync,
}: AtcHudProps) {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<FlightFilter>('all');

  const { liveSchedule, loadingSchedule } = useFlightSchedule(selectedFlight);

  // Sync AviationStack real route back to the 3D map & right-side flight list
  useEffect(() => {
    if (
      selectedFlight &&
      liveSchedule &&
      liveSchedule.depIata !== '---' &&
      liveSchedule.arrIata !== '---'
    ) {
      const realRoute = `${liveSchedule.depIata} → ${liveSchedule.arrIata}`;
      if (selectedFlight.route !== realRoute) {
        onEnrichFlight(selectedFlight.icao24, realRoute, liveSchedule.aircraftModel);
      }
    }
  }, [liveSchedule, onEnrichFlight, selectedFlight]);

  const filteredFlights = useMemo(() => {
    const q = search.trim().toLowerCase();
    return flights.filter((f) => {
      if (filterMode === 'cruise' && f.altitudeM < 9144) return false;
      if (filterMode === 'low' && f.altitudeM >= 9144) return false;
      if (filterMode === 'fast' && f.velocityMs * 1.94384 < 470) return false;
      if (!q) return true;
      return (
        f.callsign.toLowerCase().includes(q) ||
        f.originCountry.toLowerCase().includes(q) ||
        (f.route ?? '').toLowerCase().includes(q) ||
        f.icao24.toLowerCase().includes(q)
      );
    });
  }, [filterMode, flights, search]);

  const fallbackSchedule = useMemo(() => {
    if (!selectedFlight || liveSchedule) return null;
    const speedKmh = Math.max(300, selectedFlight.velocityMs * 3.6);
    const parts = (selectedFlight.route ?? '').split('→').map((s) => s.trim());
    const origin = parts.length === 2 ? MAJOR_HUBS.find((h) => h.iata === parts[0]) : undefined;
    const dest = parts.length === 2 ? MAJOR_HUBS.find((h) => h.iata === parts[1]) : undefined;

    if (!origin || !dest) return null;

    const totalKm = Math.max(100, haversineDistanceKm(origin.lat, origin.lon, dest.lat, dest.lon));
    const remainingKm = haversineDistanceKm(
      selectedFlight.lat,
      selectedFlight.lon,
      dest.lat,
      dest.lon
    );
    const progressPct = Math.min(96, Math.max(4, Math.round((1 - remainingKm / totalKm) * 100)));
    const totalHours = totalKm / speedKmh;
    const remainingHours = Math.min(totalHours, remainingKm / speedKmh);
    const elapsedHours = Math.max(0.1, totalHours - remainingHours);
    const now = Date.now();
    const depTime = new Date(now - elapsedHours * 3600 * 1000).toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const etaTime = new Date(now + remainingHours * 3600 * 1000).toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    });

    return {
      originCode: origin.iata,
      originCity: origin.city,
      destCode: dest.iata,
      destCity: dest.city,
      depTime,
      etaTime,
      totalDuration: formatDuration(totalHours),
      remainingDuration: formatDuration(remainingHours),
      totalKm: Math.round(totalKm),
      traveledKm: Math.max(0, Math.round(totalKm - remainingKm)),
      remainingKm: Math.round(remainingKm),
      progressPct,
    };
  }, [liveSchedule, selectedFlight]);

  const sparklinePath = useMemo(
    () => (selectedFlight ? buildAltitudeSparkline(selectedFlight.altitudeM) : ''),
    [selectedFlight]
  );

  const hasLiveFeed = isLive || Boolean(liveSchedule);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 md:p-6">
      <div className="telemetry-grid pointer-events-none fixed inset-0 -z-10 opacity-75" />

      {/* TOP ATC HEADER BAR */}
      <header className="pointer-events-auto flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#F5EFE6]/10 bg-[#050608]/80 px-5 py-3.5 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <span
            className={`h-2.5 w-2.5 rounded-full animate-pulse ${
              hasLiveFeed
                ? 'bg-[#22C55E] shadow-[0_0_12px_#22C55E]'
                : 'bg-[#F59E0B] shadow-[0_0_12px_#F59E0B]'
            }`}
          />
          <div>
            <div className="font-serif text-lg font-semibold tracking-wide text-[#F5EFE6]">
              AERO <span className="font-mono text-sm text-[#38BDF8]">// RADAR-01</span>
            </div>
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#F5EFE6]/60 tabular-nums">
              <span className={hasLiveFeed ? 'text-[#22C55E]' : 'text-[#F59E0B]'}>
                {hasLiveFeed ? 'LIVE' : 'SIMULATED'}
              </span>{' '}
              · <ZuluClock /> · SYNC {lastSync}
            </div>
          </div>
        </div>

        {/* Region / FIR Sector Switcher */}
        <div className="flex flex-wrap items-center gap-1.5">
          {AIRSPACE_SECTORS.map((sec) => {
            const active = sec.id === sectorId;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  onSelectFlight(null);
                  onChangeSector(sec.id);
                }}
                className={`rounded-lg border px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition ${
                  active
                    ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                    : 'border-[#F5EFE6]/10 bg-[#0B1018]/70 text-[#F5EFE6]/60 hover:border-[#F5EFE6]/30 hover:text-[#F5EFE6]'
                }`}
              >
                {sec.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleGlobeMode}
            className="flex items-center gap-1.5 rounded-lg border border-[#F5EFE6]/20 bg-[#0B1018]/80 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#F5EFE6] transition hover:border-[#38BDF8]"
          >
            <Globe className="h-3.5 w-3.5 text-[#38BDF8]" />
            {globeMode === 'satellite' ? 'Satellite' : 'Tactical'}
          </button>

          <div className="hidden items-center gap-2 font-mono text-xs tabular-nums text-[#F5EFE6]/75 lg:flex">
            <Radio className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span>{flights.length} TRACKED</span>
          </div>
        </div>
      </header>

      {/* MIDDLE AREA: Left PiP Inspector (when locked) + Right ATC Flight Strip */}
      <div className="my-auto flex flex-col items-end justify-between gap-4 py-4 md:flex-row md:items-stretch">
        {/* Bottom-Left PiP Flight Inspector */}
        <div className="flex flex-col justify-end">
          {selectedFlight ? (
            <div className="pointer-events-auto max-h-[calc(100vh-120px)] w-80 overflow-y-auto rounded-2xl border border-[#E04F3E]/70 bg-[#050608]/94 p-3.5 backdrop-blur-lg shadow-[0_0_30px_rgba(224,79,62,0.2)]">
              <div className="flex items-center justify-between border-b border-[#F5EFE6]/10 pb-2.5">
                <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-[#E04F3E]">
                  <Crosshair className="h-3.5 w-3.5" />
                  LOCK: {selectedFlight.callsign}
                  {selectedFlight.aircraftType ? ` · ${selectedFlight.aircraftType}` : ''}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleFollow}
                    className={`flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[9px] uppercase transition ${
                      followMode
                        ? 'bg-[#38BDF8] text-[#050608] font-semibold'
                        : 'border border-[#F5EFE6]/20 text-[#F5EFE6]/65 hover:text-[#F5EFE6]'
                    }`}
                  >
                    <Eye className="h-2.5 w-2.5" />
                    {followMode ? 'Following' : 'Follow'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectFlight(null)}
                    className="rounded-md p-1 text-[#F5EFE6]/50 transition hover:bg-[#F5EFE6]/10 hover:text-[#F5EFE6]"
                    aria-label="Unlock flight"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-3.5">
                <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#F5EFE6]/15 bg-[#0A111D]">
                  <Compass
                    className="h-6 w-6 text-[#E04F3E] transition-transform duration-500"
                    style={{ transform: `rotate(${selectedFlight.headingDeg}deg)` }}
                  />
                </div>
                <div className="min-w-0 font-mono text-[11px] leading-relaxed tabular-nums text-[#F5EFE6]/80">
                  <div className="truncate font-semibold text-[#F5EFE6]">
                    {liveSchedule ? liveSchedule.airlineName : selectedFlight.originCountry}
                  </div>
                  <div>
                    ICAO24: {selectedFlight.icao24.toUpperCase()}
                    {liveSchedule ? ` · ${liveSchedule.status}` : ''}
                  </div>
                  <div className="text-[#38BDF8]">
                    HDG {Math.round(selectedFlight.headingDeg)}° ·{' '}
                    {Math.round(selectedFlight.velocityMs * 1.94384)} KTS
                  </div>
                </div>
              </div>

              {/* Altitude + Sparkline Trend */}
              <div className="mt-2.5 rounded-xl border border-[#F5EFE6]/10 bg-[#0A111D]/80 p-2.5 font-mono">
                <div className="flex items-center justify-between text-[9px] text-[#F5EFE6]/55">
                  <span>ALTITUDE PROFILE (15M)</span>
                  <span className="text-[#38BDF8] tabular-nums">
                    {Math.round(selectedFlight.altitudeM * 3.28084).toLocaleString()} FT
                  </span>
                </div>
                <svg viewBox="0 0 220 28" className="mt-1 h-7 w-full overflow-visible">
                  <path d={sparklinePath} fill="none" stroke="#38BDF8" strokeWidth="1.5" />
                  <circle cx="220" cy="8" r="2.5" fill="#E04F3E" />
                </svg>
              </div>

              {loadingSchedule && (
                <div className="mt-2.5 rounded-xl border border-[#38BDF8]/30 bg-[#0A111D]/80 px-3 py-2 font-mono text-[10px] text-[#38BDF8]">
                  FETCHING REAL SCHEDULE (AVIATIONSTACK)...
                </div>
              )}

              {!loadingSchedule && liveSchedule && (
                <div className="mt-2.5 space-y-2 rounded-xl border border-[#22C55E]/40 bg-[#0A111D]/90 p-3 font-mono text-[10px] tabular-nums">
                  <div className="flex items-center justify-between text-[9px] uppercase tracking-wider">
                    <span className="text-[#22C55E]">● LIVE SCHEDULE · {liveSchedule.flightDate}</span>
                    {((liveSchedule.depDelayMin ?? 0) > 0 || (liveSchedule.arrDelayMin ?? 0) > 0) && (
                      <span className="text-[#F59E0B]">
                        +{Math.max(liveSchedule.depDelayMin ?? 0, liveSchedule.arrDelayMin ?? 0)}M DELAY
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-b border-[#F5EFE6]/10 pb-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[9px] text-[#F5EFE6]/45">FROM ({liveSchedule.depIcao})</div>
                      <div className="truncate text-xs font-semibold text-[#38BDF8]">
                        {liveSchedule.depIata}
                      </div>
                      <div className="truncate text-[9px] text-[#F5EFE6]/75" title={liveSchedule.depAirport}>
                        {liveSchedule.depAirport}
                      </div>
                      <div className="truncate text-[9px] text-[#F5EFE6]/55">{liveSchedule.depTimezone}</div>
                      <div className="text-[9px] text-[#F5EFE6]">
                        SCH {liveSchedule.depScheduled} · ACT {liveSchedule.depActual}
                      </div>
                      <div className="text-[9px] text-[#38BDF8]">
                        RWY {liveSchedule.depRunway}
                        {liveSchedule.depTerminal ? ` · T${liveSchedule.depTerminal}` : ''}
                        {liveSchedule.depGate ? ` · G${liveSchedule.depGate}` : ''}
                      </div>
                    </div>

                    <div className="min-w-0 space-y-0.5 text-right">
                      <div className="text-[9px] text-[#F5EFE6]/45">TO ({liveSchedule.arrIcao})</div>
                      <div className="truncate text-xs font-semibold text-[#E04F3E]">
                        {liveSchedule.arrIata}
                      </div>
                      <div className="truncate text-[9px] text-[#F5EFE6]/75" title={liveSchedule.arrAirport}>
                        {liveSchedule.arrAirport}
                      </div>
                      <div className="truncate text-[9px] text-[#F5EFE6]/55">{liveSchedule.arrTimezone}</div>
                      <div className="text-[9px] text-[#F5EFE6]">
                        SCH {liveSchedule.arrScheduled} · ETA {liveSchedule.arrEstimated}
                      </div>
                      <div className="text-[9px] text-[#E04F3E]">
                        RWY {liveSchedule.arrRunway}
                        {liveSchedule.arrTerminal ? ` · T${liveSchedule.arrTerminal}` : ''}
                        {liveSchedule.arrGate ? ` · G${liveSchedule.arrGate}` : ''}
                        {liveSchedule.arrBaggage ? ` · BAG ${liveSchedule.arrBaggage}` : ''}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F5EFE6]/15">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] to-[#E04F3E]"
                        style={{ width: `${liveSchedule.progressPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[9px] text-[#F5EFE6]/65">
                      <span>{liveSchedule.progressPct}% · TOTAL {liveSchedule.totalDuration}</span>
                      <span>{liveSchedule.remainingDuration} LEFT</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 border-t border-[#F5EFE6]/10 pt-2 text-[9px]">
                    <div>
                      <span className="text-[#F5EFE6]/45">TAIL </span>
                      <span className="text-[#F5EFE6]">{liveSchedule.aircraftReg ?? 'N/A'}</span>
                    </div>
                    <div>
                      <span className="text-[#F5EFE6]/45">TYPE </span>
                      <span className="text-[#F5EFE6]">{liveSchedule.aircraftModel ?? 'N/A'}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[#F5EFE6]/45">CODE </span>
                      <span className="text-[#F5EFE6]">
                        {liveSchedule.codeshare ?? liveSchedule.flightNumber}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {!loadingSchedule && !liveSchedule && fallbackSchedule && (
                <div className="mt-2.5 rounded-xl border border-[#F5EFE6]/10 bg-[#0A111D]/85 p-3 font-mono text-[10px] tabular-nums">
                  <div className="mb-1.5 text-[9px] uppercase tracking-wider text-[#F59E0B]">
                    ● SIMULATED ROUTE SCHEDULE
                  </div>
                  <div className="grid grid-cols-2 gap-2 border-b border-[#F5EFE6]/10 pb-2">
                    <div>
                      <div className="text-[9px] text-[#F5EFE6]/45">FROM</div>
                      <div className="text-xs font-semibold text-[#38BDF8]">
                        {fallbackSchedule.originCode} · {fallbackSchedule.originCity}
                      </div>
                      <div className="text-[10px] text-[#F5EFE6]/70">
                        DEP {fallbackSchedule.depTime}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[9px] text-[#F5EFE6]/45">TO</div>
                      <div className="text-xs font-semibold text-[#E04F3E]">
                        {fallbackSchedule.destCode} · {fallbackSchedule.destCity}
                      </div>
                      <div className="text-[10px] text-[#F5EFE6]/70">
                        ETA {fallbackSchedule.etaTime}
                      </div>
                    </div>
                  </div>

                  <div className="my-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F5EFE6]/15">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] to-[#E04F3E]"
                      style={{ width: `${fallbackSchedule.progressPct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[9px] text-[#F5EFE6]/70">
                    <span>
                      {fallbackSchedule.progressPct}% · {fallbackSchedule.traveledKm.toLocaleString()} / {fallbackSchedule.totalKm.toLocaleString()} KM
                    </span>
                    <span>
                      {fallbackSchedule.totalDuration} ({fallbackSchedule.remainingDuration} LEFT)
                    </span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden rounded-xl border border-[#F5EFE6]/10 bg-[#050608]/75 px-4 py-2.5 font-mono text-[11px] text-[#F5EFE6]/55 backdrop-blur-md md:block">
              DRAG TO ROTATE GLOBE · CLICK ANY AIRCRAFT TO LOCK CAMERA
            </div>
          )}
        </div>

        {/* Right ATC Flight Strip */}
        <aside className="pointer-events-auto flex max-h-[62vh] w-full flex-col rounded-2xl border border-[#F5EFE6]/10 bg-[#050608]/82 p-4 backdrop-blur-lg md:w-80">
          <div className="flex items-center justify-between pb-2.5">
            <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#38BDF8]">
              Active Airspace
            </div>
            <span className="font-mono text-[10px] text-[#F5EFE6]/45 tabular-nums">
              {filteredFlights.length}/{flights.length}
            </span>
          </div>

          {/* Interactive Altitude & Speed Filters */}
          <div className="mb-2.5 grid grid-cols-4 gap-1 font-mono text-[9px] uppercase">
            {(
              [
                ['all', 'All'],
                ['cruise', '>30k ft'],
                ['low', '<30k ft'],
                ['fast', '>470 kt'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilterMode(id)}
                className={`rounded-md border py-1 transition ${
                  filterMode === id
                    ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                    : 'border-[#F5EFE6]/10 text-[#F5EFE6]/50 hover:text-[#F5EFE6]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#F5EFE6]/40" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter callsign, route, country..."
              className="w-full rounded-xl border border-[#F5EFE6]/15 bg-[#0A111D]/80 py-2 pl-9 pr-3 font-mono text-xs text-[#F5EFE6] placeholder:text-[#F5EFE6]/35 focus:border-[#38BDF8] focus:outline-none"
            />
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto pr-1">
            {filteredFlights.map((flight) => {
              const isSelected = selectedFlight?.icao24 === flight.icao24;
              const altFt = Math.round(flight.altitudeM * 3.28084);
              const speedKts = Math.round(flight.velocityMs * 1.94384);
              return (
                <button
                  key={flight.icao24}
                  type="button"
                  onClick={() => onSelectFlight(isSelected ? null : flight)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition ${
                    isSelected
                      ? 'border-[#E04F3E] bg-[#E04F3E]/15'
                      : 'border-[#F5EFE6]/10 bg-[#0A111D]/65 hover:border-[#38BDF8]/50'
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#F5EFE6]">
                      <Plane className="h-3 w-3 text-[#F59E0B]" />
                      {flight.callsign}
                      {flight.route && (
                        <span className="text-[10px] font-normal text-[#38BDF8]">
                          {flight.route}
                        </span>
                      )}
                    </div>
                    <div className="truncate font-mono text-[10px] text-[#F5EFE6]/50">
                      {flight.originCountry}
                      {flight.aircraftType ? ` · ${flight.aircraftType}` : ''}
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono text-[10px] tabular-nums">
                    <div className="text-[#38BDF8]">{altFt.toLocaleString()} FT</div>
                    <div className="text-[#F5EFE6]/55">
                      {speedKts} KTS · {Math.round(flight.headingDeg)}°
                    </div>
                  </div>
                </button>
              );
            })}
            {filteredFlights.length === 0 && (
              <div className="py-6 text-center font-mono text-xs text-[#F5EFE6]/45">
                No aircraft match filter
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
