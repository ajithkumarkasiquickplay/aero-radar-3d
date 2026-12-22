import { useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GlobeMode, MAJOR_HUBS } from '../types';
import { EARTH_RADIUS, latLonToVec3 } from '../utils/geo';

interface EarthRadarProps {
  globeMode: GlobeMode;
}

export function EarthRadar({ globeMode }: EarthRadarProps) {
  const starsRef = useRef<THREE.Points>(null);
  const sweepRef = useRef<THREE.Group>(null);

  const base = import.meta.env.BASE_URL;
  const [dayMap, nightMap, bumpMap] = useLoader(THREE.TextureLoader, [
    `${base}textures/earth-day.jpg`,
    `${base}textures/earth-night.jpg`,
    `${base}textures/earth-topology.png`,
  ]);

  const starPositions = useMemo(() => {
    const count = 520;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 8.5 + ((i * 29) % 100) * 0.1;
      const theta = (i * 137.5 * Math.PI) / 180;
      const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    return pos;
  }, []);

  const hubData = useMemo(
    () =>
      MAJOR_HUBS.slice(0, 10).map((hub) => {
        const pos = latLonToVec3(hub.lat, hub.lon, EARTH_RADIUS + 0.01);
        const normal = pos.clone().normalize();
        const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
        return { ...hub, pos, quat };
      }),
    []
  );

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (starsRef.current) {
      starsRef.current.rotation.y = t * 0.005;
    }
    if (sweepRef.current) {
      sweepRef.current.rotation.y = t * 0.28;
    }
  });

  const isTactical = globeMode === 'tactical';

  return (
    <group>
      {/* Deep Space Starfield */}
      <points ref={starsRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={starPositions.length / 3}
            array={starPositions}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial color="#F5EFE6" size={0.026} transparent opacity={0.5} sizeAttenuation />
      </points>

      {/* Earth Globe */}
      <mesh>
        <sphereGeometry args={[EARTH_RADIUS, 64, 64]} />
        {isTactical ? (
          <meshStandardMaterial
            map={nightMap}
            bumpMap={bumpMap}
            bumpScale={0.03}
            emissiveMap={nightMap}
            emissive="#FFAE42"
            emissiveIntensity={0.85}
            roughness={0.82}
            metalness={0.18}
          />
        ) : (
          <meshStandardMaterial
            map={dayMap}
            bumpMap={bumpMap}
            bumpScale={0.035}
            emissiveMap={nightMap}
            emissive="#FFAE42"
            emissiveIntensity={0.28}
            roughness={0.68}
            metalness={0.08}
          />
        )}
      </mesh>

      {/* Subtle Lat/Lon Graticule Overlay */}
      <mesh>
        <sphereGeometry args={[EARTH_RADIUS + 0.005, 36, 24]} />
        <meshBasicMaterial
          color="#38BDF8"
          wireframe
          transparent
          opacity={isTactical ? 0.08 : 0.04}
        />
      </mesh>

      {/* Rotating 3D Radar Sweep Meridian Ring */}
      <group ref={sweepRef}>
        <mesh>
          <torusGeometry args={[EARTH_RADIUS + 0.018, 0.0028, 8, 128]} />
          <meshBasicMaterial color="#38BDF8" transparent opacity={0.22} />
        </mesh>
      </group>

      {/* Atmospheric Rim Halo */}
      <mesh>
        <sphereGeometry args={[EARTH_RADIUS + 0.075, 48, 48]} />
        <meshBasicMaterial color="#38BDF8" transparent opacity={0.13} side={THREE.BackSide} />
      </mesh>

      {/* Sleek Miniature Airport Hub Beacons */}
      {hubData.map((hub) => (
        <group key={hub.iata} position={hub.pos} quaternion={hub.quat}>
          <mesh>
            <circleGeometry args={[0.008, 16]} />
            <meshBasicMaterial color="#38BDF8" transparent opacity={0.7} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
