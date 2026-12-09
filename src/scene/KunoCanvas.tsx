'use client';

import React, { useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '@/store/useGameStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { Table3D } from './Table3D';
import { PlayerHand3D } from './PlayerHand3D';
import { Character3D } from './Character3D';

function CameraRig() {
  const { camera } = useThree();
  const phase = useGameStore((s) => s.phase);
  const shake = useGameStore((s) => s.cameraShakeIntensity);
  const dynamicCamera = useSettingsStore((s) => s.graphics.dynamicCamera);
  const targetVec = useRef(new THREE.Vector3(0, 0.92, 0));

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    if (phase === 'menu') {
      const radius = 5.4;
      camera.position.set(
        Math.sin(t * 0.18) * radius,
        2.9 + Math.sin(t * 0.3) * 0.2,
        Math.cos(t * 0.18) * radius
      );
      camera.lookAt(0, 0.9, 0);
      return;
    }

    const basePos = new THREE.Vector3(0, 2.75, 4.65);
    if (dynamicCamera) {
      basePos.x += Math.sin(t * 0.4) * 0.035;
      basePos.y += Math.cos(t * 0.5) * 0.02;
    }

    if (shake > 0) {
      basePos.x += (Math.random() - 0.5) * shake;
      basePos.y += (Math.random() - 0.5) * shake;
    }

    camera.position.lerp(basePos, 0.14);
    camera.lookAt(targetVec.current);
  });

  return null;
}

export function KunoCanvas() {
  const players = useGameStore((s) => s.players);
  const localPlayerId = useGameStore((s) => s.localPlayerId);
  const currentTurnIndex = useGameStore((s) => s.currentTurnIndex);
  const phase = useGameStore((s) => s.phase);
  const winnerId = useGameStore((s) => s.winnerId);
  const graphics = useSettingsStore((s) => s.graphics);

  const dpr: [number, number] =
    graphics.performanceMode || graphics.quality !== 'high' ? [1, 1] : [1, 1.25];

  const localPlayer = players.find((p) => p.id === localPlayerId);
  const mySeatIndex = localPlayer?.seatIndex ?? 0;

  return (
    <div className="fixed inset-0 z-0 bg-kpixel-bg">
      <Canvas
        shadows={false}
        dpr={dpr}
        gl={{
          antialias: graphics.quality !== 'low',
          powerPreference: 'high-performance',
          stencil: false,
        }}
        camera={{ position: [0, 2.75, 4.65], fov: 48, near: 0.1, far: 40 }}
      >
        <color attach="background" args={['#0A0A0C']} />
        <fog attach="fog" args={['#0A0A0C', 9, 22]} />

        <hemisphereLight args={['#FFF5EB', '#18181D', 0.95]} />
        <directionalLight position={[2, 7, 3]} intensity={1.45} color="#FFF8F0" />
        <pointLight position={[-4, 3, -3]} intensity={1.2} color="#FF6B00" distance={14} />
        <pointLight position={[4, 3, -3]} intensity={0.8} color="#3B82F6" distance={14} />

        <Table3D />

        {phase !== 'menu' &&
          players
            .filter((p) => p.id !== localPlayerId)
            .map((opponent) => {
              const visualSeat = (opponent.seatIndex - mySeatIndex + 4) % 4;
              return (
                <Character3D
                  key={opponent.id}
                  player={opponent}
                  visualSeat={visualSeat}
                  isCurrentTurn={players[currentTurnIndex]?.id === opponent.id}
                />
              );
            })}

        <PlayerHand3D />

        {winnerId && (
          <Sparkles
            count={70}
            scale={[6, 4, 6]}
            size={6}
            speed={0.8}
            color="#FF6B00"
            position={[0, 2.2, 0]}
          />
        )}

        {graphics.dynamicShadows && (
          <ContactShadows
            frames={1}
            resolution={256}
            position={[0, 0.01, 0]}
            opacity={0.5}
            scale={11}
            blur={2}
            far={4}
          />
        )}

        <CameraRig />
      </Canvas>
    </div>
  );
}
