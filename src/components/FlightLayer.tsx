import { useMemo } from 'react';
import { Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { FlightState, MAJOR_HUBS } from '../types';
import { EARTH_RADIUS, buildFlightArcPoints, latLonToVec3 } from '../utils/geo';

interface FlightLayerProps {
  flights: FlightState[];
  selectedIcao: string | null;
  onSelectFlight: (flight: FlightState) => void;
}

function createAirplaneGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.55);
  shape.lineTo(0.06, 0.32);
  shape.lineTo(0.06, 0.12);
  shape.lineTo(0.52, -0.14);
  shape.lineTo(0.52, -0.24);
  shape.lineTo(0.06, -0.08);
  shape.lineTo(0.05, -0.34);
  shape.lineTo(0.22, -0.48);
  shape.lineTo(0.22, -0.54);
  shape.lineTo(0.03, -0.45);
  shape.lineTo(0, -0.52);
  shape.lineTo(-0.03, -0.45);
  shape.lineTo(-0.22, -0.54);
  shape.lineTo(-0.22, -0.48);
  shape.lineTo(-0.05, -0.34);
  shape.lineTo(-0.06, -0.08);
  shape.lineTo(-0.52, -0.24);
  shape.lineTo(-0.52, -0.14);
  shape.lineTo(-0.06, 0.12);
  shape.lineTo(-0.06, 0.32);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.04,
    bevelEnabled: false,
  });
  geom.center();
  return geom;
}

export function FlightLayer({ flights, selectedIcao, onSelectFlight }: FlightLayerProps) {
  const airplaneGeometry = useMemo(() => createAirplaneGeometry(), []);

  const selectedFlight = useMemo(
    () => flights.find((f) => f.icao24 === selectedIcao) ?? null,
    [flights, selectedIcao]
  );

  // Build route arc ONLY for the selected flight (Origin -> Destination if known, else forward path)
  const selectedRouteArc = useMemo(() => {
    if (!selectedFlight) return null;

    if (selectedFlight.route) {
      const parts = selectedFlight.route.split('→').map((s) => s.trim());
      if (parts.length === 2) {
        const origin = MAJOR_HUBS.find((h) => h.iata === parts[0]);
        const dest = MAJOR_HUBS.find((h) => h.iata === parts[1]);
        if (origin && dest) {
          return {
            points: buildFlightArcPoints(origin.lat, origin.lon, dest.lat, dest.lon, 0.22),
            originPos: latLonToVec3(origin.lat, origin.lon, EARTH_RADIUS + 0.015),
            destPos: latLonToVec3(dest.lat, dest.lon, EARTH_RADIUS + 0.015),
            originCode: origin.iata,
            destCode: dest.iata,
          };
        }
      }
    }

    const rad = (selectedFlight.headingDeg * Math.PI) / 180;
    const targetLat = Math.max(-85, Math.min(85, selectedFlight.lat + Math.cos(rad) * 16));
    const targetLon = ((selectedFlight.lon + 180 + Math.sin(rad) * 16) % 360) - 180;
    return {
      points: buildFlightArcPoints(selectedFlight.lat, selectedFlight.lon, targetLat, targetLon, 0.14),
      originPos: null,
      destPos: null,
      originCode: null,
      destCode: null,
    };
  }, [selectedFlight]);

  return (
    <group>
      {flights.map((flight) => {
        const isSelected = flight.icao24 === selectedIcao;
        const altLift = 0.028 + Math.min(0.06, (flight.altitudeM / 13000) * 0.04);
        const pos = latLonToVec3(flight.lat, flight.lon, EARTH_RADIUS + altLift);
        const groundPos = latLonToVec3(flight.lat, flight.lon, EARTH_RADIUS + 0.008);

        const normal = pos.clone().normalize();
        const north = new THREE.Vector3(0, 1, 0);
        const east = new THREE.Vector3().crossVectors(north, normal).normalize();
        const trueNorth = new THREE.Vector3().crossVectors(normal, east).normalize();
        const headingRad = (flight.headingDeg * Math.PI) / 180;
        const forward = trueNorth
          .clone()
          .multiplyScalar(Math.cos(headingRad))
          .add(east.clone().multiplyScalar(Math.sin(headingRad)))
          .normalize();
        const right = new THREE.Vector3().crossVectors(forward, normal).normalize();

        const rotMatrix = new THREE.Matrix4().makeBasis(right, forward, normal);
        const quat = new THREE.Quaternion().setFromRotationMatrix(rotMatrix);

        return (
          <group key={flight.icao24}>
            {/* Vertical Ground Track Drop-Line + Footprint Dot when Selected */}
            {isSelected && (
              <>
                <Line
                  points={[
                    [groundPos.x, groundPos.y, groundPos.z],
                    [pos.x, pos.y, pos.z],
                  ]}
                  color="#38BDF8"
                  lineWidth={1.5}
                  transparent
                  opacity={0.85}
                />
                <mesh position={groundPos}>
                  <sphereGeometry args={[0.015, 12, 12]} />
                  <meshBasicMaterial color="#38BDF8" />
                </mesh>
              </>
            )}

            <group
              position={pos}
              quaternion={quat}
              onClick={(e) => {
                e.stopPropagation();
                onSelectFlight(flight);
              }}
            >
              {/* Sleek 3D Swept-Wing Airplane */}
              <mesh geometry={airplaneGeometry} scale={isSelected ? 0.068 : 0.044}>
                <meshStandardMaterial
                  color={isSelected ? '#FF4D3D' : '#FBBF24'}
                  emissive={isSelected ? '#FF4D3D' : '#F59E0B'}
                  emissiveIntensity={isSelected ? 1.0 : 0.55}
                  roughness={0.3}
                  metalness={0.35}
                />
              </mesh>

              {/* Target Lock Ring & Callsign Badge for Selected Flight */}
              {isSelected && (
                <>
                  <mesh position={[0, 0, -0.004]}>
                    <ringGeometry args={[0.048, 0.058, 32]} />
                    <meshBasicMaterial color="#FF4D3D" side={THREE.DoubleSide} />
                  </mesh>
                  <Html style={{ pointerEvents: 'none' }} position={[0.06, 0.06, 0.03]}>
                    <div className="rounded bg-[#050608]/95 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#FF4D3D] border border-[#FF4D3D]/60 whitespace-nowrap shadow">
                      {flight.callsign} {flight.route ? `· ${flight.route}` : ''}
                    </div>
                  </Html>
                </>
              )}
            </group>
          </group>
        );
      })}

      {/* ONLY the Selected Flight's Route Arc (+ Origin/Dest Airport Markers) */}
      {selectedRouteArc && (
        <>
          <Line
            points={selectedRouteArc.points}
            color="#38BDF8"
            lineWidth={2.4}
            transparent
            opacity={0.95}
          />
          {selectedRouteArc.originPos && selectedRouteArc.originCode && (
            <group position={selectedRouteArc.originPos}>
              <mesh>
                <sphereGeometry args={[0.022, 12, 12]} />
                <meshBasicMaterial color="#38BDF8" />
              </mesh>
              <Html style={{ pointerEvents: 'none' }} position={[0, 0.03, 0]}>
                <div className="rounded bg-[#050608]/90 px-1 py-0.5 font-mono text-[9px] font-medium text-[#38BDF8] border border-[#38BDF8]/40 whitespace-nowrap">
                  {selectedRouteArc.originCode}
                </div>
              </Html>
            </group>
          )}
          {selectedRouteArc.destPos && selectedRouteArc.destCode && (
            <group position={selectedRouteArc.destPos}>
              <mesh>
                <sphereGeometry args={[0.022, 12, 12]} />
                <meshBasicMaterial color="#FF4D3D" />
              </mesh>
              <Html style={{ pointerEvents: 'none' }} position={[0, 0.03, 0]}>
                <div className="rounded bg-[#050608]/90 px-1 py-0.5 font-mono text-[9px] font-medium text-[#FF4D3D] border border-[#FF4D3D]/40 whitespace-nowrap">
                  {selectedRouteArc.destCode}
                </div>
              </Html>
            </group>
          )}
        </>
      )}
    </group>
  );
}
