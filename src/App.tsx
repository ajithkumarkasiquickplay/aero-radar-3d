import { useMemo, useState } from 'react';
import { AIRSPACE_SECTORS, FlightState, GlobeMode, SectorId } from './types';
import { useFlightRadar } from './hooks/useFlightRadar';
import { Scene3D } from './components/Scene3D';
import { AtcHud } from './components/AtcHud';

export default function App() {
  const [sectorId, setSectorId] = useState<SectorId>('india');
  const [globeMode, setGlobeMode] = useState<GlobeMode>('tactical');
  const [followMode, setFollowMode] = useState<boolean>(true);
  const [selectedIcao, setSelectedIcao] = useState<string | null>(null);

  const { flights, isLive, lastSync, enrichFlight } = useFlightRadar(sectorId);

  const activeSector = useMemo(
    () => AIRSPACE_SECTORS.find((s) => s.id === sectorId) ?? AIRSPACE_SECTORS[0],
    [sectorId]
  );

  const selectedFlight = useMemo(
    () => flights.find((f) => f.icao24 === selectedIcao) ?? null,
    [flights, selectedIcao]
  );

  const handleSelectFlight = (flight: FlightState | null) => {
    setSelectedIcao(flight ? flight.icao24 : null);
  };

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#050608] text-[#F5EFE6]">
      <Scene3D
        flights={flights}
        selectedFlight={selectedFlight}
        onSelectFlight={handleSelectFlight}
        focusLatLon={activeSector.focusLatLon}
        globeMode={globeMode}
        followMode={followMode}
      />
      <AtcHud
        sectorId={sectorId}
        onChangeSector={setSectorId}
        globeMode={globeMode}
        onToggleGlobeMode={() =>
          setGlobeMode((m) => (m === 'satellite' ? 'tactical' : 'satellite'))
        }
        followMode={followMode}
        onToggleFollow={() => setFollowMode((f) => !f)}
        flights={flights}
        selectedFlight={selectedFlight}
        onSelectFlight={handleSelectFlight}
        onEnrichFlight={enrichFlight}
        isLive={isLive}
        lastSync={lastSync}
      />
    </main>
  );
}
