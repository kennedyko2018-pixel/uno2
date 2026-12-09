'use client';

import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { AvatarHairStyle, AvatarOutfitStyle, Player } from '@/types/game';
import { Card3D } from './Card3D';

interface Character3DProps {
  player: Player;
  isCurrentTurn: boolean;
  visualSeat?: number;
}

const SEAT_TRANSFORM: Record<number, { pos: [number, number, number]; rotY: number }> = {
  1: { pos: [-3.12, 0, 0], rotY: Math.PI / 2 },
  2: { pos: [0, 0, -3.12], rotY: 0 },
  3: { pos: [3.12, 0, 0], rotY: -Math.PI / 2 },
};

function HairMesh({ style, color }: { style: AvatarHairStyle; color: string }) {
  const mat = useMemo(
    () => new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.04 }),
    [color]
  );

  if (style === 'ponytail') {
    return (
      <group>
        <mesh position={[0, 0.075, -0.025]} material={mat}>
          <sphereGeometry args={[0.245, 18, 16, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
        </mesh>
        <mesh position={[-0.12, 0.14, 0.16]} rotation={[0.3, -0.35, -0.3]} material={mat}>
          <capsuleGeometry args={[0.045, 0.1, 6, 10]} />
        </mesh>
        <mesh position={[0, 0.1, -0.25]} rotation={[0.4, 0, 0]}>
          <torusGeometry args={[0.052, 0.015, 8, 16]} />
          <meshStandardMaterial color="#FF6B00" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.02, -0.32]} rotation={[-0.35, 0, 0]} material={mat}>
          <capsuleGeometry args={[0.075, 0.18, 8, 12]} />
        </mesh>
      </group>
    );
  }

  if (style === 'curly') {
    const curls: [number, number, number, number][] = [
      [0, 0.24, 0.02, 0.105],
      [-0.12, 0.21, 0.08, 0.095],
      [0.12, 0.21, 0.08, 0.095],
      [-0.19, 0.12, 0.02, 0.09],
      [0.19, 0.12, 0.02, 0.09],
      [0, 0.22, -0.11, 0.105],
      [-0.13, 0.14, -0.15, 0.095],
      [0.13, 0.14, -0.15, 0.095],
      [0, 0.08, -0.2, 0.095],
    ];
    return (
      <group>
        {curls.map(([x, y, z, r], i) => (
          <mesh key={i} position={[x, y, z]} material={mat}>
            <sphereGeometry args={[r, 10, 10]} />
          </mesh>
        ))}
      </group>
    );
  }

  if (style === 'spiky') {
    return (
      <group>
        <mesh position={[0, 0.08, -0.02]} material={mat}>
          <sphereGeometry args={[0.242, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
        </mesh>
        <mesh position={[0, 0.27, 0.08]} rotation={[0.45, 0, 0]} material={mat}>
          <coneGeometry args={[0.075, 0.17, 6]} />
        </mesh>
        <mesh position={[-0.11, 0.24, 0.06]} rotation={[0.35, 0, 0.45]} material={mat}>
          <coneGeometry args={[0.062, 0.14, 6]} />
        </mesh>
        <mesh position={[0.11, 0.24, 0.06]} rotation={[0.35, 0, -0.45]} material={mat}>
          <coneGeometry args={[0.062, 0.14, 6]} />
        </mesh>
        <mesh position={[0, 0.25, -0.08]} rotation={[-0.35, 0, 0]} material={mat}>
          <coneGeometry args={[0.07, 0.14, 6]} />
        </mesh>
      </group>
    );
  }

  if (style === 'bob') {
    return (
      <group>
        <mesh position={[0, 0.065, -0.02]} material={mat}>
          <sphereGeometry args={[0.255, 18, 16, 0, Math.PI * 2, 0, Math.PI * 0.65]} />
        </mesh>
        <mesh position={[-0.21, -0.04, 0.03]} rotation={[0, 0, 0.12]} material={mat}>
          <capsuleGeometry args={[0.065, 0.16, 6, 10]} />
        </mesh>
        <mesh position={[0.21, -0.04, 0.03]} rotation={[0, 0, -0.12]} material={mat}>
          <capsuleGeometry args={[0.065, 0.16, 6, 10]} />
        </mesh>
        <mesh position={[0, -0.03, -0.21]} material={mat}>
          <boxGeometry args={[0.34, 0.22, 0.09]} />
        </mesh>
      </group>
    );
  }

  return (
    <group>
      <mesh position={[0, 0.09, -0.02]} material={mat}>
        <sphereGeometry args={[0.238, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
      </mesh>
      <RoundedBox
        args={[0.24, 0.11, 0.26]}
        position={[0, 0.23, 0.04]}
        radius={0.045}
        smoothness={2}
        material={mat}
      />
    </group>
  );
}

function OutfitTorso({
  outfit,
  primaryColor,
  accentColor,
}: {
  outfit: AvatarOutfitStyle;
  primaryColor: string;
  accentColor: string;
}) {
  return (
    <group>
      <mesh position={[0, 1.04, 0]}>
        <cylinderGeometry args={[0.27, 0.22, 0.64, 18]} />
        <meshStandardMaterial color={primaryColor} roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.32, 0]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.11, 0.4, 8, 14]} />
        <meshStandardMaterial color={primaryColor} roughness={0.55} />
      </mesh>

      {outfit === 'hoodie' && (
        <group>
          <mesh position={[0, 1.39, -0.05]} rotation={[Math.PI / 2 + 0.22, 0, 0]}>
            <torusGeometry args={[0.17, 0.055, 10, 18]} />
            <meshStandardMaterial color={primaryColor} roughness={0.62} />
          </mesh>
          <mesh position={[-0.055, 1.24, 0.245]}>
            <cylinderGeometry args={[0.008, 0.008, 0.16, 6]} />
            <meshStandardMaterial color="#E4E4E7" />
          </mesh>
          <mesh position={[0.055, 1.24, 0.245]}>
            <cylinderGeometry args={[0.008, 0.008, 0.16, 6]} />
            <meshStandardMaterial color="#E4E4E7" />
          </mesh>
          <mesh position={[-0.055, 1.155, 0.245]}>
            <sphereGeometry args={[0.014, 8, 8]} />
            <meshStandardMaterial color="#FF6B00" />
          </mesh>
          <mesh position={[0.055, 1.155, 0.245]}>
            <sphereGeometry args={[0.014, 8, 8]} />
            <meshStandardMaterial color="#FF6B00" />
          </mesh>
        </group>
      )}

      {outfit === 'bomber' && (
        <group>
          <mesh position={[0, 1.39, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.145, 0.036, 10, 18]} />
            <meshStandardMaterial color="#18181D" roughness={0.5} />
          </mesh>
          <mesh position={[0, 1.06, 0.25]}>
            <boxGeometry args={[0.028, 0.56, 0.02]} />
            <meshStandardMaterial color="#18181D" roughness={0.3} metalness={0.5} />
          </mesh>
          <mesh position={[0, 1.06, 0.262]}>
            <boxGeometry args={[0.01, 0.54, 0.01]} />
            <meshStandardMaterial color={accentColor} roughness={0.25} metalness={0.7} />
          </mesh>
        </group>
      )}

      {outfit === 'tee' && (
        <group>
          <mesh position={[0, 1.38, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.135, 0.025, 8, 18]} />
            <meshStandardMaterial color="#18181D" roughness={0.6} />
          </mesh>
          <RoundedBox
            args={[0.12, 0.07, 0.018]}
            position={[0.08, 1.22, 0.245]}
            radius={0.015}
            smoothness={2}
          >
            <meshStandardMaterial color="#FF6B00" emissive="#FF6B00" emissiveIntensity={0.35} />
          </RoundedBox>
        </group>
      )}
    </group>
  );
}

export function Character3D({ player, isCurrentTurn, visualSeat }: Character3DProps) {
  const rootRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const rightShoulderRef = useRef<THREE.Group>(null);
  const rightForearmRef = useRef<THREE.Group>(null);
  const leftBrowRef = useRef<THREE.Mesh>(null);
  const rightBrowRef = useRef<THREE.Mesh>(null);
  const leftLidRef = useRef<THREE.Mesh>(null);
  const rightLidRef = useRef<THREE.Mesh>(null);
  const turnPointerRef = useRef<THREE.Group>(null);
  const turnHaloRef = useRef<THREE.Mesh>(null);
  const floorRingRef = useRef<THREE.Mesh>(null);

  const seat = visualSeat ?? player.seatIndex;
  const transform = SEAT_TRANSFORM[seat];

  const skinTone = player.avatar.skinTone ?? '#E5B48D';
  const hairStyle: AvatarHairStyle = player.avatar.hairStyle ?? 'fade';
  const hairColor = player.avatar.hairColor ?? '#1C1917';
  const eyeColor = player.avatar.eyeColor ?? '#3B82F6';
  const outfit: AvatarOutfitStyle = player.avatar.outfit ?? 'hoodie';

  useFrame(({ clock }, delta) => {
    if (!transform) return;

    const t = clock.getElapsedTime();
    const dt = Math.min(delta, 0.05);
    const lerpFast = Math.min(1, dt * 12);
    const lerpSmooth = Math.min(1, dt * 8);
    const state = player.animationState;

    // Animação da seta flutuante acima da cabeça + halo da cadeira na vez do jogador
    if (isCurrentTurn) {
      if (turnPointerRef.current) {
        turnPointerRef.current.position.y = 2.34 + Math.sin(t * 5.2) * 0.075;
        turnPointerRef.current.rotation.y += dt * 2.1;
      }
      if (turnHaloRef.current) {
        const pulse = 1 + Math.sin(t * 5.2) * 0.14;
        turnHaloRef.current.scale.set(pulse, pulse, 1);
      }
      if (floorRingRef.current) {
        const floorPulse = 1 + Math.sin(t * 4.2) * 0.06;
        floorRingRef.current.scale.set(floorPulse, floorPulse, 1);
      }
    }

    if (
      !rootRef.current ||
      !headRef.current ||
      !rightShoulderRef.current ||
      !rightForearmRef.current
    ) {
      return;
    }

    let headRotX = 0.06;
    let headRotY = 0;
    let shoulderRotX = -0.35;
    let forearmRotX = -0.55;
    let bodyShakeX = 0;
    let browAngle = 0;
    let lidSquint = 0.14;

    if (state === 'idle') {
      headRotY = Math.sin(t * 0.85 + seat * 1.4) * 0.14;
      headRotX = 0.06 + Math.sin(t * 1.5 + seat) * 0.025;
      shoulderRotX = -0.32 + Math.sin(t * 1.6) * 0.03;
      forearmRotX = -0.52;
    } else if (state === 'thinking') {
      headRotY = Math.sin(t * 2.6) * 0.22;
      headRotX = 0.18;
      shoulderRotX = -0.78;
      forearmRotX = -1.25 + Math.sin(t * 3.5) * 0.08;
      browAngle = 0.14;
      lidSquint = 0.28;
    } else if (state === 'playing' || state === 'drawing') {
      shoulderRotX = -1.18;
      forearmRotX = -0.25;
      headRotX = 0.16;
    } else if (state === 'angry') {
      browAngle = 0.48;
      lidSquint = 0.52;
      headRotX = -0.14 + Math.sin(t * 26) * 0.06;
      const slam = Math.abs(Math.sin(t * 14));
      shoulderRotX = -1.35 + slam * 0.55;
      forearmRotX = -0.2 - slam * 0.35;
      bodyShakeX = Math.sin(t * 42) * 0.04;
    } else if (state === 'celebrating') {
      shoulderRotX = -2.45 + Math.sin(t * 10) * 0.22;
      forearmRotX = -0.35 + Math.cos(t * 10) * 0.18;
      headRotX = -0.14;
      browAngle = -0.18;
    }

    const blinkPhase = (t + seat * 1.73) % 4.3;
    const isBlinking = blinkPhase > 4.14;
    const targetLidScaleY = isBlinking ? 1.0 : lidSquint;

    rootRef.current.position.x = transform.pos[0] + bodyShakeX;
    headRef.current.rotation.x = THREE.MathUtils.lerp(
      headRef.current.rotation.x,
      headRotX,
      lerpSmooth
    );
    headRef.current.rotation.y = THREE.MathUtils.lerp(
      headRef.current.rotation.y,
      headRotY,
      lerpSmooth
    );
    rightShoulderRef.current.rotation.x = THREE.MathUtils.lerp(
      rightShoulderRef.current.rotation.x,
      shoulderRotX,
      lerpFast
    );
    rightForearmRef.current.rotation.x = THREE.MathUtils.lerp(
      rightForearmRef.current.rotation.x,
      forearmRotX,
      lerpFast
    );

    if (leftBrowRef.current && rightBrowRef.current) {
      leftBrowRef.current.rotation.z = THREE.MathUtils.lerp(
        leftBrowRef.current.rotation.z,
        -browAngle,
        lerpFast
      );
      rightBrowRef.current.rotation.z = THREE.MathUtils.lerp(
        rightBrowRef.current.rotation.z,
        browAngle,
        lerpFast
      );
    }

    if (leftLidRef.current && rightLidRef.current) {
      leftLidRef.current.scale.y = THREE.MathUtils.lerp(
        leftLidRef.current.scale.y,
        targetLidScaleY,
        0.45
      );
      rightLidRef.current.scale.y = THREE.MathUtils.lerp(
        rightLidRef.current.scale.y,
        targetLidScaleY,
        0.45
      );
    }
  });

  if (!transform) return null;

  const visibleCardsCount = Math.min(player.hand.length, 10);
  const animState = player.animationState;

  return (
    <group ref={rootRef} position={transform.pos} rotation={[0, transform.rotY, 0]} scale={0.92}>
      {/* Marcador 3D Nítido Acima da Cabeça + Halo da Cadeira na Vez */}
      {isCurrentTurn && (
        <group>
          <pointLight position={[0, 2.35, 0.2]} intensity={1.7} distance={2.8} color="#FF6B00" />

          {/* Seta/Diamante flutuante apontando para baixo na cabeça do jogador */}
          <group ref={turnPointerRef} position={[0, 2.34, 0.03]}>
            <mesh position={[0, -0.05, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.145, 0.28, 4]} />
              <meshStandardMaterial
                color="#FF6B00"
                emissive="#FF6B00"
                emissiveIntensity={2.6}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, 0.14, 0]}>
              <octahedronGeometry args={[0.075, 0]} />
              <meshStandardMaterial
                color="#FFF7ED"
                emissive="#FF6B00"
                emissiveIntensity={2.2}
                toneMapped={false}
              />
            </mesh>
          </group>

          {/* Anel neon acima da cabeça */}
          <mesh ref={turnHaloRef} position={[0, 2.09, 0.03]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.26, 0.022, 10, 28]} />
            <meshStandardMaterial
              color="#FF6B00"
              emissive="#FF6B00"
              emissiveIntensity={2.3}
              toneMapped={false}
            />
          </mesh>

          {/* Anel luminoso na base da cadeira */}
          <mesh ref={floorRingRef} position={[0, 0.03, -0.14]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.56, 0.68, 36]} />
            <meshBasicMaterial color="#FF6B00" transparent opacity={0.8} toneMapped={false} />
          </mesh>
        </group>
      )}

      <group position={[0, 0.45, -0.16]}>
        <RoundedBox args={[0.76, 0.12, 0.72]} radius={0.05} smoothness={2}>
          <meshStandardMaterial color="#18181D" roughness={0.55} />
        </RoundedBox>
        <RoundedBox
          args={[0.74, 1.15, 0.12]}
          position={[0, 0.59, -0.31]}
          radius={0.055}
          smoothness={2}
        >
          <meshStandardMaterial color="#18181D" roughness={0.55} />
        </RoundedBox>
        <RoundedBox
          args={[0.54, 0.07, 0.06]}
          position={[0, 1.14, -0.24]}
          radius={0.02}
          smoothness={2}
        >
          <meshStandardMaterial
            color={isCurrentTurn ? '#FF6B00' : '#2E2E38'}
            emissive={isCurrentTurn ? '#FF6B00' : '#000000'}
            emissiveIntensity={isCurrentTurn ? 2.8 : 0}
            toneMapped={!isCurrentTurn}
          />
        </RoundedBox>
      </group>

      <OutfitTorso
        outfit={outfit}
        primaryColor={player.avatar.primaryColor}
        accentColor={player.avatar.accentColor}
      />

      <mesh position={[0, 1.44, 0.01]}>
        <cylinderGeometry args={[0.085, 0.098, 0.16, 12]} />
        <meshStandardMaterial color={skinTone} roughness={0.5} />
      </mesh>

      <group ref={headRef} position={[0, 1.69, 0.03]}>
        <mesh position={[0, 0.03, 0]}>
          <sphereGeometry args={[0.23, 20, 18]} />
          <meshStandardMaterial color={skinTone} roughness={0.48} />
        </mesh>
        <mesh position={[0, -0.095, 0.045]} scale={[0.84, 0.85, 0.88]}>
          <sphereGeometry args={[0.175, 16, 14]} />
          <meshStandardMaterial color={skinTone} roughness={0.48} />
        </mesh>
        <mesh position={[-0.225, -0.01, -0.01]} scale={[0.45, 0.85, 0.65]}>
          <sphereGeometry args={[0.065, 10, 10]} />
          <meshStandardMaterial color={skinTone} roughness={0.5} />
        </mesh>
        <mesh position={[0.225, -0.01, -0.01]} scale={[0.45, 0.85, 0.65]}>
          <sphereGeometry args={[0.065, 10, 10]} />
          <meshStandardMaterial color={skinTone} roughness={0.5} />
        </mesh>
        <mesh position={[0, -0.025, 0.225]} rotation={[0.25, 0, 0]}>
          <capsuleGeometry args={[0.022, 0.032, 6, 8]} />
          <meshStandardMaterial color={skinTone} roughness={0.48} />
        </mesh>

        {([-0.082, 0.082] as const).map((eyeX, idx) => (
          <group key={idx} position={[eyeX, 0.028, 0.195]}>
            <mesh>
              <sphereGeometry args={[0.042, 12, 12]} />
              <meshStandardMaterial color="#F8FAFC" roughness={0.2} />
            </mesh>
            <mesh position={[0, 0, 0.032]}>
              <sphereGeometry args={[0.024, 10, 10]} />
              <meshStandardMaterial color={eyeColor} roughness={0.2} />
            </mesh>
            <mesh position={[0, 0, 0.044]}>
              <sphereGeometry args={[0.013, 8, 8]} />
              <meshStandardMaterial color="#0A0A0C" roughness={0.1} />
            </mesh>
            <mesh position={[0.008, 0.01, 0.052]}>
              <sphereGeometry args={[0.006, 6, 6]} />
              <meshBasicMaterial color="#FFFFFF" />
            </mesh>
            <mesh
              ref={idx === 0 ? leftLidRef : rightLidRef}
              position={[0, 0.028, 0.018]}
              scale={[1, 0.14, 1]}
            >
              <boxGeometry args={[0.088, 0.075, 0.068]} />
              <meshStandardMaterial color={skinTone} roughness={0.5} />
            </mesh>
          </group>
        ))}

        <RoundedBox
          ref={leftBrowRef}
          args={[0.09, 0.024, 0.026]}
          position={[-0.084, 0.092, 0.215]}
          radius={0.01}
          smoothness={1}
        >
          <meshStandardMaterial color={hairColor} roughness={0.7} />
        </RoundedBox>
        <RoundedBox
          ref={rightBrowRef}
          args={[0.09, 0.024, 0.026]}
          position={[0.084, 0.092, 0.215]}
          radius={0.01}
          smoothness={1}
        >
          <meshStandardMaterial color={hairColor} roughness={0.7} />
        </RoundedBox>

        <group position={[0, -0.105, 0.195]}>
          {animState === 'angry' ? (
            <group>
              <RoundedBox args={[0.095, 0.036, 0.02]} radius={0.012} smoothness={1}>
                <meshStandardMaterial color="#450A0A" />
              </RoundedBox>
              <mesh position={[0, 0.006, 0.009]}>
                <boxGeometry args={[0.072, 0.014, 0.008]} />
                <meshStandardMaterial color="#F8FAFC" />
              </mesh>
            </group>
          ) : animState === 'celebrating' ? (
            <mesh rotation={[0, 0, Math.PI]}>
              <torusGeometry args={[0.045, 0.014, 8, 14, Math.PI]} />
              <meshStandardMaterial color="#7F1D1D" />
            </mesh>
          ) : animState === 'thinking' ? (
            <RoundedBox
              args={[0.06, 0.016, 0.016]}
              rotation={[0, 0, 0.14]}
              radius={0.008}
              smoothness={1}
            >
              <meshStandardMaterial color="#5C3A2E" />
            </RoundedBox>
          ) : (
            <mesh position={[0, 0.015, 0]} rotation={[0, 0, Math.PI]}>
              <torusGeometry args={[0.04, 0.01, 6, 12, Math.PI]} />
              <meshStandardMaterial color="#5C3A2E" />
            </mesh>
          )}
        </group>

        <HairMesh style={hairStyle} color={hairColor} />

        {player.avatar.accessory === 'visor' && (
          <RoundedBox
            args={[0.38, 0.09, 0.14]}
            position={[0, 0.032, 0.18]}
            radius={0.04}
            smoothness={2}
          >
            <meshStandardMaterial
              color="#FF6B00"
              emissive="#FF6B00"
              emissiveIntensity={0.65}
              transparent
              opacity={0.86}
              roughness={0.18}
            />
          </RoundedBox>
        )}

        {player.avatar.accessory === 'headphones' && (
          <group>
            <mesh position={[0, 0.06, 0]}>
              <torusGeometry args={[0.255, 0.022, 8, 20, Math.PI]} />
              <meshStandardMaterial color="#18181D" roughness={0.4} />
            </mesh>
            <mesh position={[-0.255, 0.01, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.08, 0.08, 0.065, 14]} />
              <meshStandardMaterial color={player.avatar.accentColor} roughness={0.35} />
            </mesh>
            <mesh position={[0.255, 0.01, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.08, 0.08, 0.065, 14]} />
              <meshStandardMaterial color={player.avatar.accentColor} roughness={0.35} />
            </mesh>
          </group>
        )}

        {player.avatar.accessory === 'cap' && (
          <group position={[0, 0.14, 0.02]}>
            <mesh>
              <sphereGeometry args={[0.245, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.48]} />
              <meshStandardMaterial color={player.avatar.primaryColor} roughness={0.55} />
            </mesh>
            <RoundedBox
              args={[0.28, 0.022, 0.2]}
              position={[0, 0.01, 0.22]}
              rotation={[0.14, 0, 0]}
              radius={0.01}
              smoothness={1}
            >
              <meshStandardMaterial color="#18181D" roughness={0.5} />
            </RoundedBox>
          </group>
        )}

        {player.avatar.accessory === 'glasses' && (
          <group position={[0, 0.028, 0.235]}>
            <mesh position={[-0.082, 0, 0]}>
              <torusGeometry args={[0.052, 0.009, 6, 16]} />
              <meshStandardMaterial color="#18181D" metalness={0.5} roughness={0.3} />
            </mesh>
            <mesh position={[0.082, 0, 0]}>
              <torusGeometry args={[0.052, 0.009, 6, 16]} />
              <meshStandardMaterial color="#18181D" metalness={0.5} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.008, 0]}>
              <boxGeometry args={[0.055, 0.01, 0.01]} />
              <meshStandardMaterial color="#18181D" />
            </mesh>
          </group>
        )}

        {animState === 'angry' && (
          <mesh position={[0.18, 0.28, 0.1]}>
            <octahedronGeometry args={[0.065, 0]} />
            <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={2.5} />
          </mesh>
        )}
      </group>

      <group ref={rightShoulderRef} position={[0.32, 1.3, 0.04]}>
        <mesh position={[0, -0.14, 0]}>
          <capsuleGeometry args={[0.072, 0.22, 6, 12]} />
          <meshStandardMaterial color={player.avatar.primaryColor} roughness={0.5} />
        </mesh>
        <group ref={rightForearmRef} position={[0, -0.28, 0]}>
          <mesh position={[0, -0.12, 0]}>
            <capsuleGeometry args={[0.06, 0.2, 6, 12]} />
            <meshStandardMaterial
              color={outfit === 'tee' ? skinTone : player.avatar.primaryColor}
              roughness={0.5}
            />
          </mesh>
          <group position={[0, -0.26, 0.02]}>
            <RoundedBox args={[0.085, 0.075, 0.055]} radius={0.025} smoothness={1}>
              <meshStandardMaterial color={skinTone} roughness={0.48} />
            </RoundedBox>
            <RoundedBox
              args={[0.075, 0.055, 0.032]}
              position={[0, -0.045, 0.018]}
              rotation={[0.35, 0, 0]}
              radius={0.014}
              smoothness={1}
            >
              <meshStandardMaterial color={skinTone} roughness={0.48} />
            </RoundedBox>
          </group>
        </group>
      </group>

      <group position={[-0.32, 1.3, 0.04]} rotation={[-0.55, 0.28, 0.14]}>
        <mesh position={[0, -0.14, 0]}>
          <capsuleGeometry args={[0.072, 0.22, 6, 12]} />
          <meshStandardMaterial color={player.avatar.primaryColor} roughness={0.5} />
        </mesh>
        <group position={[0, -0.28, 0]} rotation={[-0.75, 0.25, 0]}>
          <mesh position={[0, -0.12, 0]}>
            <capsuleGeometry args={[0.06, 0.2, 6, 12]} />
            <meshStandardMaterial
              color={outfit === 'tee' ? skinTone : player.avatar.primaryColor}
              roughness={0.5}
            />
          </mesh>
          <group position={[0, -0.25, 0.02]}>
            <RoundedBox args={[0.09, 0.075, 0.06]} radius={0.025} smoothness={1}>
              <meshStandardMaterial color={skinTone} roughness={0.48} />
            </RoundedBox>
            <RoundedBox
              args={[0.03, 0.06, 0.03]}
              position={[0.045, 0.01, 0.03]}
              rotation={[0, 0, -0.4]}
              radius={0.01}
              smoothness={1}
            >
              <meshStandardMaterial color={skinTone} roughness={0.48} />
            </RoundedBox>
          </group>
        </group>
      </group>

      <group position={[0, 1.12, 0.5]} rotation={[0.24, Math.PI, 0]} scale={0.44}>
        {Array.from({ length: visibleCardsCount }).map((_, idx) => {
          const mid = (visibleCardsCount - 1) / 2;
          const offset = idx - mid;
          return (
            <Card3D
              key={idx}
              faceDown
              position={[offset * 0.24, -Math.abs(offset) * 0.03, idx * 0.024]}
              rotation={[0, 0, -offset * 0.09]}
            />
          );
        })}
      </group>

      <Html position={[0, isCurrentTurn ? 2.74 : 2.34, 0]} center>
        <div className="flex flex-col items-center gap-1.5 pointer-events-none select-none">
          {isCurrentTurn && (
            <div className="px-2.5 py-0.5 rounded-full bg-kpixel-orange text-black font-display font-black text-[10px] tracking-wider shadow-kpixel-glow flex items-center gap-1.5 whitespace-nowrap animate-pulse">
              <span className="w-1.5 h-1.5 rounded-full bg-black" />
              VEZ DE JOGAR
            </div>
          )}
          {(player.speechBubble || animState === 'thinking') && (
            <div className="px-3.5 py-1 rounded-full bg-kpixel-orange text-black font-display font-bold text-xs shadow-kpixel-glow whitespace-nowrap animate-bounce">
              {player.speechBubble ?? '...'}
            </div>
          )}
          <div
            className={`px-3.5 py-1 rounded-full border-2 text-xs font-display font-semibold flex items-center gap-2 transition-all ${
              isCurrentTurn
                ? 'bg-kpixel-surface border-kpixel-orange text-white shadow-kpixel-glow scale-105'
                : 'bg-kpixel-bg/95 border-white/15 text-zinc-300'
            }`}
          >
            {player.photoUrl && (
              <img
                src={player.photoUrl}
                alt={player.name}
                className="w-5 h-5 rounded-full object-cover border border-kpixel-orange/70 shrink-0"
              />
            )}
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
