import React, { useEffect, useMemo } from 'react';
import { Sky } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { RenderQuality } from '../editor/store';
import { degToRad, floorElevation, planToWorld } from '../scene/coords';
import type { Scene } from '../scene/types';

interface LightingProps {
  scene: Scene;
  quality: RenderQuality;
}

export const Lighting: React.FC<LightingProps> = ({ scene, quality }) => {
  const getThree = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  const { lighting } = scene;

  // Offline procedural PMREM IBL via RoomEnvironment (zero network requests)
  useEffect(() => {
    const { gl, scene: threeScene } = getThree();
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    threeScene.environment = envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();
    invalidate();

    return () => {
      threeScene.environment = null;
      envRT.dispose();
    };
  }, [getThree, invalidate]);

  // ACES Filmic exposure & tone mapping
  useEffect(() => {
    const { gl } = getThree();
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = lighting.exposure;
    invalidate();
  }, [getThree, lighting.exposure, invalidate]);

  const sunPosition = useMemo<[number, number, number]>(() => {
    const az = degToRad(lighting.sunAzimuthDeg);
    const el = degToRad(lighting.sunElevationDeg);
    const dist = 45;
    const cosEl = Math.cos(el);
    const cx = scene.plot.width / 2;
    const cz = scene.plot.depth / 2;
    return [cx + Math.sin(az) * cosEl * dist, Math.sin(el) * dist, cz + Math.cos(az) * cosEl * dist];
  }, [lighting.sunAzimuthDeg, lighting.sunElevationDeg, scene.plot.depth, scene.plot.width]);

  const isNight = lighting.preset === 'night' || lighting.sunElevationDeg <= 0;
  const isEvening = lighting.preset === 'evening';
  const castShadows = lighting.shadows && quality !== 'low';
  const shadowSize = quality === 'high' ? 2048 : 1024;
  const shadowExtent = Math.max(scene.plot.width, scene.plot.depth) * 0.75 + 6;

  // Up to 8 night point lights from lamp catalog objects on high quality
  const nightLampLights = useMemo(() => {
    if (!isNight || quality !== 'high') return [];
    return scene.objects
      .filter((o) => /lamp|light|chandelier|sconce|pendant/i.test(o.catalogId) || /lamp|light/i.test(o.name))
      .slice(0, 8)
      .map((o) => {
        const elev = floorElevation(scene.floors, o.floorId);
        return {
          id: o.id,
          pos: planToWorld(o.position, elev + o.elevation + o.size.height * 0.8),
        };
      });
  }, [isNight, quality, scene.floors, scene.objects]);

  const bgColor = isNight ? '#111827' : isEvening ? '#d9b99b' : '#dfe8f0';
  const sunColor = isNight ? '#7c93c3' : isEvening ? '#ffb36b' : '#fff8eb';
  const sunIntensity = isNight ? 0.35 : isEvening ? 1.15 : 1.75;
  const ambientIntensity = isNight ? 0.28 : isEvening ? 0.45 : 0.6;

  return (
    <>
      <color attach="background" args={[bgColor]} />

      {!isNight && (
        <Sky
          distance={450}
          sunPosition={sunPosition}
          turbidity={isEvening ? 8 : 3}
          rayleigh={isEvening ? 2.6 : 0.8}
          mieCoefficient={0.005}
          mieDirectionalG={0.8}
        />
      )}

      <hemisphereLight
        args={[isNight ? '#283655' : '#dbeafe', isNight ? '#1c1917' : '#8c8375', ambientIntensity]}
      />

      <directionalLight
        position={sunPosition}
        intensity={sunIntensity}
        color={sunColor}
        castShadow={castShadows}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
        shadow-camera-near={1}
        shadow-camera-far={160}
        shadow-bias={-0.0005}
      />

      {nightLampLights.map((lamp) => (
        <pointLight key={lamp.id} position={lamp.pos} intensity={2.2} distance={9} decay={2} color="#ffdfa8" />
      ))}
    </>
  );
};
