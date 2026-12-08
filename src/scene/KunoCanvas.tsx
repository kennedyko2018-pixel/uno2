'use client';

import React, { useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Sparkles } from '@react-three/drei';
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
  const targetVec = useRef(new THREE.Vector3(0, 1.0, 0));

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    if (phase === 'menu') {
      // Câmera orbitando suavemente a mesa no fundo da Tela Inicial
      const radius = 5.4;
      camera.position.set(
        Math.sin(t * 0.18) * radius,
        2.9 + Math.sin(t * 0.3) * 0.2,
        Math.cos(t * 0.18) * radius
      );
      camera.lookAt(0, 0.9, 0);
      return;
    }

    // Câmera em 1ª pessoa olhando para a mesa e os oponentes
    const basePos = new THREE.Vector3(0, 2.55, 4.35);
    if (dynamicCamera) {
      basePos.x += Math.sin(t * 0.4) * 0.06;
      basePos.y += Math.cos(t * 0.5) * 0.03;
    }

    // Screen shake em +4 / empilhamentos pesados
    if (shake > 0) {
      basePos.x += (Math.random() - 0.5) * shake;
      basePos.y += (Math.random() - 0.5) * shake;
    }

    camera.position.lerp(basePos, 0.1);
    camera.lookAt(targetVec.current);
  });

  return null;
}

export function KunoCanvas() {
  const players = useGameStore((s) => s.players);
  const currentTurnIndex = useGameStore((s) => s.currentTurnIndex);
  const phase = useGameStore((s) => s.phase);
  const winnerId = useGameStore((s) => s.winnerId);
  const graphics = useSettingsStore((s) => s.graphics);

  const dpr: [number, number] =
    graphics.performanceMode || graphics.quality === 'low'
      ? [1, 1]
      : graphics.quality === 'medium'
      ? [1, 1.5]
      : [1, 2];

  return (
    <div className="fixed inset-0 z-0 bg-kpixel-bg">
      <Canvas
        shadows={graphics.dynamicShadows}
        dpr={dpr}
        camera={{ position: [0, 2.55, 4.35], fov: 46, near: 0.1, far: 50 }}
      >
        <color attach="background" args={['#0A0A0C']} />
        <fog attach="fog" args={['#0A0A0C', 9, 22]} />

        {/* Iluminação Dramática K-Pixel Lab */}
        <ambientLight intensity={0.45} />
        <spotLight
          position={[0, 7.5, 1.5]}
          angle={0.55}
          penumbra={0.65}
          intensity={2.4}
          color="#FFF5EB"
          castShadow={graphics.dynamicShadows}
          shadow-mapSize={[1024, 1024]}
        />
        <pointLight position={[-4, 3, -3]} intensity={1.1} color="#FF6B00" />
        <pointLight position={[4, 3, -3]} intensity={0.7} color="#3B82F6" />

        <Environment preset="city" environmentIntensity={0.35} />

        {/* Mesa 3D */}
        <Table3D />

        {/* Personagens nas Cadeiras (Oponentes) */}
        {phase !== 'menu' &&
          players
            .filter((p) => p.seatIndex !== 0)
            .map((opponent) => (
              <Character3D
                key={opponent.id}
                player={opponent}
                isCurrentTurn={players[currentTurnIndex]?.id === opponent.id}
              />
            ))}

        {/* Mão 3D do Jogador Local */}
        <PlayerHand3D />

        {/* Confetes Laranja #FF6B00 na Vitória */}
        {winnerId && (
          <Sparkles
            count={140}
            scale={[6, 4, 6]}
            size={6}
            speed={0.8}
            color="#FF6B00"
            position={[0, 2.2, 0]}
          />
        )}

        {graphics.dynamicShadows && (
          <ContactShadows position={[0, 0.01, 0]} opacity={0.55} scale={12} blur={2.2} far={4} />
        )}

        <CameraRig />
      </Canvas>
    </div>
  );
}
