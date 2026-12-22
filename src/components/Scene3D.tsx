import { Suspense, useEffect, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { FlightState, GlobeMode } from '../types';
import { EARTH_RADIUS, latLonToVec3 } from '../utils/geo';
import { EarthRadar } from './EarthRadar';
import { FlightLayer } from './FlightLayer';

interface Scene3DProps {
  flights: FlightState[];
  selectedFlight: FlightState | null;
  onSelectFlight: (flight: FlightState) => void;
  focusLatLon: [number, number];
  globeMode: GlobeMode;
  followMode: boolean;
}

function CameraFocusController({
  focusLatLon,
  isLocked,
  followMode,
}: {
  focusLatLon: [number, number];
  isLocked: boolean;
  followMode: boolean;
}) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const animatingRef = useRef(true);
  const desiredCamPos = useRef(new THREE.Vector3(0, 2.2, 6.4));

  useEffect(() => {
    const distance = isLocked ? 4.5 : 6.4;
    const dir = latLonToVec3(focusLatLon[0], focusLatLon[1], 1).normalize();
    desiredCamPos.current.copy(dir.multiplyScalar(distance));
    if (followMode || !isLocked) {
      animatingRef.current = true;
    }
  }, [focusLatLon, isLocked, followMode]);

  useFrame((state, delta) => {
    if (!animatingRef.current) return;
    state.camera.position.lerp(desiredCamPos.current, Math.min(1, delta * 4.5));
    controlsRef.current?.update();
    if (!followMode && state.camera.position.distanceTo(desiredCamPos.current) < 0.03) {
      animatingRef.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enablePan={false}
      minDistance={3.2}
      maxDistance={9.5}
      rotateSpeed={0.65}
      zoomSpeed={0.8}
      onStart={() => {
        animatingRef.current = false;
      }}
    />
  );
}

export function Scene3D({
  flights,
  selectedFlight,
  onSelectFlight,
  focusLatLon,
  globeMode,
  followMode,
}: Scene3DProps) {
  const activeTarget: [number, number] = selectedFlight
    ? [selectedFlight.lat, selectedFlight.lon]
    : focusLatLon;

  return (
    <div className="fixed inset-0 z-0">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 2.2, EARTH_RADIUS * 3.2], fov: 38 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.25 }}
      >
        <color attach="background" args={['#050608']} />
        <fog attach="fog" args={['#050608', 14, 30]} />

        <ambientLight intensity={1.2} />
        <directionalLight position={[6, 4, 6]} intensity={1.9} color="#FFF8EB" />
        <pointLight position={[-6, -3, -5]} intensity={1.4} color="#38BDF8" />

        <Suspense fallback={null}>
          <EarthRadar globeMode={globeMode} />
          <FlightLayer
            flights={flights}
            selectedIcao={selectedFlight?.icao24 ?? null}
            onSelectFlight={onSelectFlight}
          />
        </Suspense>

        <CameraFocusController
          focusLatLon={activeTarget}
          isLocked={Boolean(selectedFlight)}
          followMode={followMode}
        />
      </Canvas>
    </div>
  );
}
