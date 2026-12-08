'use client';

import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { Player } from '@/types/game';
import { Card3D } from './Card3D';

interface Character3DProps {
  player: Player;
  isCurrentTurn: boolean;
}

const SEAT_TRANSFORM: Record<number, { pos: [number, number, number]; rotY: number }> = {
  1: { pos: [-3.15, 0, 0], rotY: Math.PI / 2 },   // Esquerda
  2: { pos: [0, 0, -3.15], rotY: 0 },             // Frente
  3: { pos: [3.15, 0, 0], rotY: -Math.PI / 2 },   // Direita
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

    // Reset suave
    let headRotX = 0;
    let headRotY = 0;
    let armRotX = -0.5;
    let bodyShakeX = 0;
    let browAngle = 0;

    if (state === 'idle') {
      headRotY = Math.sin(t * 0.9 + player.seatIndex) * 0.12;
      headRotX = 0.08 + Math.sin(t * 1.6) * 0.03;
    } else if (state === 'thinking') {
      // Inclina cabeça e olha de uma carta para outra
      headRotY = Math.sin(t * 3.2) * 0.25;
      headRotX = 0.22;
      armRotX = -0.85 + Math.sin(t * 4) * 0.08;
    } else if (state === 'playing' || state === 'drawing') {
      // Estende o braço em direção ao centro da mesa
      armRotX = -1.55;
      headRotX = 0.15;
    } else if (state === 'angry') {
      // Sobrancelhas franzem, bate a mão na mesa e cadeira trepida
      browAngle = 0.42;
      headRotX = -0.22 + Math.sin(t * 28) * 0.06;
      armRotX = -1.25 + Math.abs(Math.sin(t * 16)) * 0.5;
      bodyShakeX = Math.sin(t * 45) * 0.045;
    } else if (state === 'celebrating') {
      // Levanta os braços comemorando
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
    <group ref={rootRef} position={transform.pos} rotation={[0, transform.rotY, 0]}>
      {/* Cadeira Estilizada K-Pixel Lab */}
      <group position={[0, 0.45, -0.15]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.72, 0.1, 0.68]} />
          <meshStandardMaterial color="#18181D" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.58, -0.3]} castShadow>
          <boxGeometry args={[0.7, 1.1, 0.1]} />
          <meshStandardMaterial color="#18181D" roughness={0.6} />
        </mesh>
        {/* Detalhe LED na cadeira indicando turno ativo */}
        <mesh position={[0, 1.12, -0.24]}>
          <boxGeometry args={[0.48, 0.05, 0.04]} />
          <meshStandardMaterial
            color={isCurrentTurn ? '#FF6B00' : '#2E2E38'}
            emissive={isCurrentTurn ? '#FF6B00' : '#000000'}
            emissiveIntensity={isCurrentTurn ? 2 : 0}
          />
        </mesh>
      </group>

      {/* Tronco */}
      <mesh position={[0, 1.05, 0]} castShadow>
        <capsuleGeometry args={[0.26, 0.48, 8, 16]} />
        <meshStandardMaterial color={player.avatar.primaryColor} roughness={0.45} />
      </mesh>

      {/* Cabeça + Rosto Expressivo */}
      <group ref={headRef} position={[0, 1.66, 0.04]}>
        <mesh castShadow>
          <sphereGeometry args={[0.24, 24, 24]} />
          <meshStandardMaterial color="#F1C27D" roughness={0.5} />
        </mesh>

        {/* Olhos */}
        <mesh position={[-0.08, 0.02, 0.21]}>
          <sphereGeometry args={[0.032, 12, 12]} />
          <meshStandardMaterial color="#0A0A0C" />
        </mesh>
        <mesh position={[0.08, 0.02, 0.21]}>
          <sphereGeometry args={[0.032, 12, 12]} />
          <meshStandardMaterial color="#0A0A0C" />
        </mesh>

        {/* Sobrancelhas Móveis */}
        <mesh ref={leftBrowRef} position={[-0.08, 0.085, 0.22]}>
          <boxGeometry args={[0.08, 0.022, 0.02]} />
          <meshStandardMaterial color="#18181D" />
        </mesh>
        <mesh ref={rightBrowRef} position={[0.08, 0.085, 0.22]}>
          <boxGeometry args={[0.08, 0.022, 0.02]} />
          <meshStandardMaterial color="#18181D" />
        </mesh>

        {/* Acessório do Avatar */}
        {player.avatar.accessory === 'visor' && (
          <mesh position={[0, 0.03, 0.2]}>
            <boxGeometry args={[0.36, 0.09, 0.12]} />
            <meshStandardMaterial color="#FF6B00" emissive="#FF6B00" emissiveIntensity={0.6} roughness={0.2} />
          </mesh>
        )}
        {player.avatar.accessory === 'headphones' && (
          <group>
            <mesh position={[-0.25, 0.02, 0]}>
              <cylinderGeometry args={[0.07, 0.07, 0.06, 16]} />
              <meshStandardMaterial color={player.avatar.accentColor} />
            </mesh>
            <mesh position={[0.25, 0.02, 0]}>
              <cylinderGeometry args={[0.07, 0.07, 0.06, 16]} />
              <meshStandardMaterial color={player.avatar.accentColor} />
            </mesh>
          </group>
        )}

        {/* Aura vermelha quando está com raiva */}
        {player.animationState === 'angry' && (
          <mesh position={[0, 0.34, 0]}>
            <octahedronGeometry args={[0.09, 0]} />
            <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={2.5} />
          </mesh>
        )}
      </group>

      {/* Braço Direito Articulado (Joga / Compra / Bate na mesa) */}
      <group ref={rightArmRef} position={[0.32, 1.25, 0.08]}>
        <mesh position={[0, -0.22, 0]} castShadow>
          <capsuleGeometry args={[0.08, 0.38, 6, 12]} />
          <meshStandardMaterial color={player.avatar.primaryColor} roughness={0.5} />
        </mesh>
      </group>

      {/* Braço Esquerdo segurando o leque de cartas */}
      <group position={[-0.32, 1.15, 0.22]} rotation={[-0.7, 0.2, 0]}>
        <mesh position={[0, -0.18, 0]} castShadow>
          <capsuleGeometry args={[0.08, 0.34, 6, 12]} />
          <meshStandardMaterial color={player.avatar.primaryColor} roughness={0.5} />
        </mesh>
      </group>

      {/* Leque de cartas virado para o personagem */}
      <group position={[0, 1.16, 0.56]} rotation={[0.25, Math.PI, 0]} scale={0.62}>
        {Array.from({ length: visibleCardsCount }).map((_, idx) => {
          const mid = (visibleCardsCount - 1) / 2;
          const offset = idx - mid;
          return (
            <Card3D
              key={idx}
              faceDown
              position={[offset * 0.26, -Math.abs(offset) * 0.03, idx * 0.015]}
              rotation={[0, 0, -offset * 0.09]}
            />
          );
        })}
      </group>

      {/* Tag de Nome, Contagem de Cartas e Balão de Fala / Pensamento */}
      <Html position={[0, 2.28, 0]} center distanceFactor={8}>
        <div className="flex flex-col items-center gap-1.5 pointer-events-none select-none">
          {(player.speechBubble || player.animationState === 'thinking') && (
            <div className="px-3 py-1 rounded-2xl bg-kpixel-orange text-black font-display font-bold text-xs shadow-kpixel-glow whitespace-nowrap animate-bounce">
              {player.speechBubble ?? '...'}
            </div>
          )}
          <div
            className={`px-3 py-1 rounded-xl border text-xs font-display font-semibold flex items-center gap-2 backdrop-blur-md ${
              isCurrentTurn
                ? 'bg-kpixel-surface/95 border-kpixel-orange text-white shadow-kpixel-glow'
                : 'bg-kpixel-bg/85 border-white/10 text-zinc-300'
            }`}
          >
            <span>{player.name}</span>
            <span className="px-1.5 py-0.5 rounded-md bg-white/10 text-kpixel-orange font-bold">
              {player.hand.length}
            </span>
          </div>
        </div>
      </Html>
    </group>
  );
}
