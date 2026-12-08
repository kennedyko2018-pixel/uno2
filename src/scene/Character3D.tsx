'use client';

import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { Player } from '@/types/game';
import { Card3D } from './Card3D';

interface Character3DProps {
  player: Player;
  isCurrentTurn: boolean;
}

const SEAT_TRANSFORM: Record<number, { pos: [number, number, number]; rotY: number }> = {
  1: { pos: [-3.1, 0, 0], rotY: Math.PI / 2 },
  2: { pos: [0, 0, -3.1], rotY: 0 },
  3: { pos: [3.1, 0, 0], rotY: -Math.PI / 2 },
};

export function Character3D({ player, isCurrentTurn }: Character3DProps) {
  const rootRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftBrowRef = useRef<THREE.Mesh>(null);
  const rightBrowRef = useRef<THREE.Mesh>(null);

  const transform = SEAT_TRANSFORM[player.seatIndex];
  if (!transform) return null;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const state = player.animationState;

    if (!rootRef.current || !headRef.current || !rightArmRef.current) return;

    let headRotX = 0;
    let headRotY = 0;
    let armRotX = -0.5;
    let bodyShakeX = 0;
    let browAngle = 0;

    if (state === 'idle') {
      headRotY = Math.sin(t * 0.9 + player.seatIndex) * 0.12;
      headRotX = 0.08 + Math.sin(t * 1.6) * 0.03;
    } else if (state === 'thinking') {
      headRotY = Math.sin(t * 3.2) * 0.25;
      headRotX = 0.22;
      armRotX = -0.85 + Math.sin(t * 4) * 0.08;
    } else if (state === 'playing' || state === 'drawing') {
      armRotX = -1.55;
      headRotX = 0.15;
    } else if (state === 'angry') {
      browAngle = 0.42;
      headRotX = -0.22 + Math.sin(t * 28) * 0.06;
      armRotX = -1.25 + Math.abs(Math.sin(t * 16)) * 0.5;
      bodyShakeX = Math.sin(t * 45) * 0.045;
    } else if (state === 'celebrating') {
      armRotX = -2.75 + Math.sin(t * 10) * 0.25;
      headRotX = -0.15;
    }

    rootRef.current.position.x = transform.pos[0] + bodyShakeX;
    headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, headRotX, 0.15);
    headRef.current.rotation.y = THREE.MathUtils.lerp(headRef.current.rotation.y, headRotY, 0.15);
    rightArmRef.current.rotation.x = THREE.MathUtils.lerp(rightArmRef.current.rotation.x, armRotX, 0.2);

    if (leftBrowRef.current && rightBrowRef.current) {
      leftBrowRef.current.rotation.z = THREE.MathUtils.lerp(leftBrowRef.current.rotation.z, -browAngle, 0.25);
      rightBrowRef.current.rotation.z = THREE.MathUtils.lerp(rightBrowRef.current.rotation.z, browAngle, 0.25);
    }
  });

  const visibleCardsCount = Math.min(player.hand.length, 10);

  return (
    <group ref={rootRef} position={transform.pos} rotation={[0, transform.rotY, 0]} scale={0.9}>
      {/* Cadeira Arredondada K-Pixel Lab */}
      <group position={[0, 0.45, -0.15]}>
        <RoundedBox args={[0.74, 0.12, 0.7]} radius={0.05} smoothness={4} castShadow receiveShadow>
          <meshStandardMaterial color="#18181D" roughness={0.55} />
        </RoundedBox>
        <RoundedBox args={[0.72, 1.12, 0.12]} position={[0, 0.58, -0.3]} radius={0.055} smoothness={4} castShadow>
          <meshStandardMaterial color="#18181D" roughness={0.55} />
        </RoundedBox>
        <RoundedBox args={[0.46, 0.05, 0.05]} position={[0, 1.12, -0.23]} radius={0.02} smoothness={3}>
          <meshStandardMaterial
            color={isCurrentTurn ? '#FF6B00' : '#2E2E38'}
            emissive={isCurrentTurn ? '#FF6B00' : '#000000'}
            emissiveIntensity={isCurrentTurn ? 2 : 0}
          />
        </RoundedBox>
      </group>

      {/* Tronco & Gola */}
      <mesh position={[0, 1.05, 0]} castShadow>
        <capsuleGeometry args={[0.27, 0.46, 12, 24]} />
        <meshStandardMaterial color={player.avatar.primaryColor} roughness={0.42} />
      </mesh>
      <mesh position={[0, 1.4, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.16, 0.04, 12, 24]} />
        <meshStandardMaterial color="#18181D" roughness={0.5} />
      </mesh>

      {/* Cabeça & Rosto Expressivo */}
      <group ref={headRef} position={[0, 1.66, 0.04]}>
        <mesh castShadow>
          <sphereGeometry args={[0.25, 32, 32]} />
          <meshStandardMaterial color="#F1C27D" roughness={0.45} />
        </mesh>

        <mesh position={[-0.08, 0.02, 0.22]}>
          <sphereGeometry args={[0.032, 16, 16]} />
          <meshStandardMaterial color="#0A0A0C" />
        </mesh>
        <mesh position={[0.08, 0.02, 0.22]}>
          <sphereGeometry args={[0.032, 16, 16]} />
          <meshStandardMaterial color="#0A0A0C" />
        </mesh>

        <RoundedBox ref={leftBrowRef} args={[0.085, 0.024, 0.024]} position={[-0.08, 0.088, 0.225]} radius={0.01} smoothness={3}>
          <meshStandardMaterial color="#18181D" />
        </RoundedBox>
        <RoundedBox ref={rightBrowRef} args={[0.085, 0.024, 0.024]} position={[0.08, 0.088, 0.225]} radius={0.01} smoothness={3}>
          <meshStandardMaterial color="#18181D" />
        </RoundedBox>

        {player.avatar.accessory === 'visor' && (
          <RoundedBox args={[0.38, 0.095, 0.14]} position={[0, 0.03, 0.2]} radius={0.04} smoothness={4}>
            <meshStandardMaterial color="#FF6B00" emissive="#FF6B00" emissiveIntensity={0.6} roughness={0.2} />
          </RoundedBox>
        )}
        {player.avatar.accessory === 'headphones' && (
          <group>
            <mesh position={[-0.25, 0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.075, 0.075, 0.06, 20]} />
              <meshStandardMaterial color={player.avatar.accentColor} />
            </mesh>
            <mesh position={[0.25, 0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.075, 0.075, 0.06, 20]} />
              <meshStandardMaterial color={player.avatar.accentColor} />
            </mesh>
          </group>
        )}

        {player.animationState === 'angry' && (
          <mesh position={[0, 0.35, 0]}>
            <sphereGeometry args={[0.075, 16, 16]} />
            <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={2.5} />
          </mesh>
        )}
      </group>

      {/* Braço Direito + Mão Arredondada */}
      <group ref={rightArmRef} position={[0.33, 1.25, 0.08]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <capsuleGeometry args={[0.08, 0.34, 8, 16]} />
          <meshStandardMaterial color={player.avatar.primaryColor} roughness={0.45} />
        </mesh>
        <mesh position={[0, -0.42, 0]}>
          <sphereGeometry args={[0.075, 16, 16]} />
          <meshStandardMaterial color="#F1C27D" roughness={0.45} />
        </mesh>
      </group>

      {/* Braço Esquerdo + Mão segurando o leque */}
      <group position={[-0.33, 1.15, 0.22]} rotation={[-0.7, 0.2, 0]}>
        <mesh position={[0, -0.18, 0]} castShadow>
          <capsuleGeometry args={[0.08, 0.32, 8, 16]} />
          <meshStandardMaterial color={player.avatar.primaryColor} roughness={0.45} />
        </mesh>
        <mesh position={[0, -0.38, 0]}>
          <sphereGeometry args={[0.075, 16, 16]} />
          <meshStandardMaterial color="#F1C27D" roughness={0.45} />
        </mesh>
      </group>

      {/* Leque de cartas */}
      <group position={[0, 1.12, 0.48]} rotation={[0.25, Math.PI, 0]} scale={0.44}>
        {Array.from({ length: visibleCardsCount }).map((_, idx) => {
          const mid = (visibleCardsCount - 1) / 2;
          const offset = idx - mid;
          return (
            <Card3D
              key={idx}
              faceDown
              position={[offset * 0.24, -Math.abs(offset) * 0.03, idx * 0.015]}
              rotation={[0, 0, -offset * 0.09]}
            />
          );
        })}
      </group>

      {/* Tag de Nome e Balão */}
      <Html position={[0, 2.25, 0]} center distanceFactor={8}>
        <div className="flex flex-col items-center gap-1.5 pointer-events-none select-none">
          {(player.speechBubble || player.animationState === 'thinking') && (
            <div className="px-3.5 py-1 rounded-full bg-kpixel-orange text-black font-display font-bold text-xs shadow-kpixel-glow whitespace-nowrap animate-bounce">
              {player.speechBubble ?? '...'}
            </div>
          )}
          <div
            className={`px-3.5 py-1 rounded-full border text-xs font-display font-semibold flex items-center gap-2 backdrop-blur-md ${
              isCurrentTurn
                ? 'bg-kpixel-surface/95 border-kpixel-orange text-white shadow-kpixel-glow'
                : 'bg-kpixel-bg/85 border-white/10 text-zinc-300'
            }`}
          >
            <span>{player.name}</span>
            <span className="px-2 py-0.5 rounded-full bg-white/10 text-kpixel-orange font-bold">
              {player.hand.length}
            </span>
          </div>
        </div>
      </Html>
    </group>
  );
}
