import {useFrame} from '@react-three/fiber';
import React, {useMemo, useRef} from 'react';
import * as THREE from 'three';
import {
  type BreakfastRacerVariant,
  type BreakfastSpoilerId,
  type BreakfastWheelId,
  RACERS,
  WHEELS,
} from './constants';
import type {PropKind} from './track';

export type {BreakfastRacerVariant};

export interface BreakfastCarProps {
  variant: BreakfastRacerVariant;
  driverVariant?: BreakfastRacerVariant;
  wheelVariant?: BreakfastWheelId;
  spoilerVariant?: BreakfastSpoilerId;
  isBoosting?: boolean;
  isBraking?: boolean;
  steerAngle?: number;
}

const WHEEL_POSITIONS: readonly [number, number, number][] = [
  [-0.95, 0.4, -1.05], // Front Left (-Z)
  [0.95, 0.4, -1.05], // Front Right (-Z)
  [-0.95, 0.4, 1.05], // Rear Left (+Z)
  [0.95, 0.4, 1.05], // Rear Right (+Z)
];

function Wheel({
  position,
  wheelVariant = 'bagel',
}: {
  position: [number, number, number];
  wheelVariant?: BreakfastWheelId;
}) {
  const wheelDef = WHEELS.find((w) => w.id === wheelVariant) ?? WHEELS[0];
  const radius = wheelVariant === 'hashbrown' ? 0.44 : 0.4;
  const width = wheelVariant === 'donut' ? 0.42 : 0.34;
  return (
    <group position={[position[0], radius, position[2]]}>
      {/* Tire: bottom rests cleanly at local y=0 */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[radius, radius, width, wheelVariant === 'hashbrown' ? 8 : 16]} />
        <meshStandardMaterial
          color={wheelDef.tireColor}
          roughness={wheelVariant === 'donut' ? 0.35 : 0.8}
        />
      </mesh>
      {/* Donut glaze ring / Bagel cream / Citrus rim */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[radius * 0.62, radius * 0.62, width + 0.03, 12]} />
        <meshStandardMaterial color={wheelDef.hubColor} roughness={0.35} metalness={0.2} />
      </mesh>
    </group>
  );
}

function CustomSpoiler({spoilerVariant = 'butter'}: {spoilerVariant?: BreakfastSpoilerId}) {
  if (spoilerVariant === 'bacon') {
    return (
      <group position={[0, 1.24, 1.25]}>
        <mesh position={[0, 0.14, 0]} castShadow>
          <boxGeometry args={[1.68, 0.1, 0.44]} />
          <meshStandardMaterial color="#dc2626" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.2, 0]}>
          <boxGeometry args={[1.64, 0.05, 0.18]} />
          <meshStandardMaterial color="#fca5a5" roughness={0.4} />
        </mesh>
        <mesh position={[0, -0.06, 0]} castShadow>
          <boxGeometry args={[1.55, 0.08, 0.36]} />
          <meshStandardMaterial color="#b91c1c" roughness={0.5} />
        </mesh>
      </group>
    );
  }
  if (spoilerVariant === 'maple') {
    return (
      <group position={[0, 1.18, 1.24]}>
        {/* Maple Syrup Tank Cylinder */}
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.24, 0.24, 1.28, 14]} />
          <meshStandardMaterial
            color="#b45309"
            emissive="#f59e0b"
            emissiveIntensity={0.35}
            roughness={0.25}
          />
        </mesh>
        <mesh position={[0, 0.24, 0]} castShadow>
          <boxGeometry args={[1.6, 0.12, 0.42]} />
          <meshStandardMaterial color="#fbbf24" roughness={0.35} />
        </mesh>
      </group>
    );
  }
  if (spoilerVariant === 'espresso') {
    return (
      <group position={[0, 1.22, 1.24]}>
        <mesh position={[0, 0.14, 0]} castShadow>
          <boxGeometry args={[1.62, 0.1, 0.38]} />
          <meshStandardMaterial color="#27272a" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[-0.48, 0, 0.08]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.22, 0.18, 0.52, 12]} />
          <meshStandardMaterial color="#18181b" metalness={0.5} roughness={0.35} />
        </mesh>
        <mesh position={[0.48, 0, 0.08]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.22, 0.18, 0.52, 12]} />
          <meshStandardMaterial color="#18181b" metalness={0.5} roughness={0.35} />
        </mesh>
        <mesh position={[-0.48, 0, 0.35]}>
          <sphereGeometry args={[0.14, 8, 8]} />
          <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={1.6} />
        </mesh>
        <mesh position={[0.48, 0, 0.35]}>
          <sphereGeometry args={[0.14, 8, 8]} />
          <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={1.6} />
        </mesh>
      </group>
    );
  }
  // Default: Butter Pat Wing
  return (
    <mesh position={[0, 1.25, 1.25]} castShadow>
      <boxGeometry args={[1.6, 0.16, 0.48]} />
      <meshStandardMaterial color="#fef08a" roughness={0.3} />
    </mesh>
  );
}

/**
 * Custom procedural breakfast-themed car + cultural driver.
 * Supports mix-and-match driver, body, wheels, and spoiler parts!
 * Strictly authored facing -Z (headlights/visor at -Z, spoiler/exhausts at +Z),
 * with wheel bottoms resting at local y = 0.
 */
export function BreakfastCarMesh({
  variant,
  driverVariant,
  wheelVariant = 'bagel',
  spoilerVariant = 'butter',
  isBoosting = false,
  isBraking = false,
}: BreakfastCarProps) {
  const flameLeftRef = useRef<THREE.Mesh>(null);
  const flameRightRef = useRef<THREE.Mesh>(null);

  useFrame(({clock}) => {
    if (!isBoosting) return;
    const pulse = 0.85 + Math.sin(clock.getElapsedTime() * 35) * 0.25;
    if (flameLeftRef.current) {
      flameLeftRef.current.scale.set(1, pulse, 1.2 + pulse * 0.5);
    }
    if (flameRightRef.current) {
      flameRightRef.current.scale.set(1, pulse, 1.2 + pulse * 0.5);
    }
  });

  const activeDriver = driverVariant ?? variant;
  const driverProfile = useMemo(
    () => RACERS.find((r) => r.id === activeDriver) ?? RACERS[0],
    [activeDriver],
  );

  const palette = useMemo(() => {
    switch (variant) {
      case 'waffle':
        return {
          body: '#f59e0b',
          trim: '#92400e',
          accent: '#fef08a',
        };
      case 'tamago':
        return {
          body: '#facc15',
          trim: '#18181b',
          accent: '#10b981',
        };
      case 'croissant':
        return {
          body: '#eab308',
          trim: '#be123c',
          accent: '#fde68a',
        };
      case 'dosa':
        return {
          body: '#d97706',
          trim: '#16a34a',
          accent: '#fefce8',
        };
      case 'churro':
        return {
          body: '#b45309',
          trim: '#22c55e',
          accent: '#ef4444',
        };
      case 'crumpet':
        return {
          body: '#ea580c',
          trim: '#334155',
          accent: '#fde047',
        };
      case 'baozi':
        return {
          body: '#ca8a04',
          trim: '#dc2626',
          accent: '#ffffff',
        };
      case 'simit':
        return {
          body: '#dc2626',
          trim: '#0d9488',
          accent: '#f59e0b',
        };
    }
  }, [variant]);

  return (
    <group>
      {/* 4 Customized Breakfast Wheels resting at y=0 */}
      {WHEEL_POSITIONS.map((pos, idx) => (
        <Wheel key={idx} position={pos} wheelVariant={wheelVariant} />
      ))}

      {/* Customized Breakfast Rear Spoiler / Booster */}
      <CustomSpoiler spoilerVariant={spoilerVariant} />

      {/* Lower Axle / Chassis Frame */}
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.55, 0.22, 2.75]} />
        <meshStandardMaterial color="#451a03" roughness={0.7} />
      </mesh>

      {/* Main Cultural Breakfast Vehicle Body */}
      {variant === 'waffle' && (
        <group>
          <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.65, 0.42, 2.9]} />
            <meshStandardMaterial color={palette.body} roughness={0.65} />
          </mesh>
          {[-0.45, 0, 0.45].map((x, i) => (
            <mesh key={`wx-${i}`} position={[x, 0.96, -0.75]} castShadow>
              <boxGeometry args={[0.14, 0.08, 1.1]} />
              <meshStandardMaterial color={palette.trim} roughness={0.75} />
            </mesh>
          ))}
          {[-1.1, -0.75, -0.4].map((z, i) => (
            <mesh key={`wz-${i}`} position={[0, 0.96, z]} castShadow>
              <boxGeometry args={[1.45, 0.08, 0.14]} />
              <meshStandardMaterial color={palette.trim} roughness={0.75} />
            </mesh>
          ))}
        </group>
      )}

      {variant === 'tamago' && (
        <group>
          {/* Steamed Rice White Base */}
          <mesh position={[0, 0.68, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.62, 0.36, 2.85]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.5} />
          </mesh>
          {/* Rolled Golden Tamagoyaki Hood (-Z) */}
          <mesh position={[0, 0.9, -0.75]} castShadow>
            <boxGeometry args={[1.42, 0.22, 1.15]} />
            <meshStandardMaterial color={palette.body} roughness={0.45} />
          </mesh>
          {/* Nori Seaweed Center Belt */}
          <mesh position={[0, 0.92, -0.75]}>
            <boxGeometry args={[0.42, 0.25, 1.18]} />
            <meshStandardMaterial color={palette.trim} roughness={0.7} />
          </mesh>
        </group>
      )}

      {variant === 'croissant' && (
        <group>
          <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.5, 0.38, 2.85]} />
            <meshStandardMaterial color={palette.body} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.93, -0.25]}>
            <boxGeometry args={[0.42, 0.06, 2.2]} />
            <meshStandardMaterial color={palette.trim} roughness={0.25} />
          </mesh>
          <mesh position={[-0.68, 0.82, -1.05]} rotation={[0.2, 0.25, 0]} castShadow>
            <coneGeometry args={[0.28, 0.8, 10]} />
            <meshStandardMaterial color={palette.accent} roughness={0.6} />
          </mesh>
          <mesh position={[0.68, 0.82, -1.05]} rotation={[0.2, -0.25, 0]} castShadow>
            <coneGeometry args={[0.28, 0.8, 10]} />
            <meshStandardMaterial color={palette.accent} roughness={0.6} />
          </mesh>
        </group>
      )}

      {variant === 'dosa' && (
        <group>
          {/* Golden Crispy Folded Crepe Wedge (-Z pointed cone nose) */}
          <mesh position={[0, 0.72, 0.2]} castShadow receiveShadow>
            <boxGeometry args={[1.52, 0.36, 2.2]} />
            <meshStandardMaterial color={palette.body} roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.74, -1.05]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
            <coneGeometry args={[0.78, 1.35, 12]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.6} />
          </mesh>
          {/* Curry-Leaf Trim */}
          <mesh position={[0, 0.92, 0.35]}>
            <boxGeometry args={[1.56, 0.08, 1.4]} />
            <meshStandardMaterial color={palette.trim} roughness={0.45} />
          </mesh>
        </group>
      )}

      {variant === 'churro' && (
        <group>
          {/* Cinnamon-Sugar Churro Rails along sides */}
          <mesh position={[-0.58, 0.74, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.24, 0.24, 2.9, 10]} />
            <meshStandardMaterial color={palette.body} roughness={0.75} />
          </mesh>
          <mesh position={[0.58, 0.74, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.24, 0.24, 2.9, 10]} />
            <meshStandardMaterial color={palette.body} roughness={0.75} />
          </mesh>
          {/* Avocado Green Center Tub */}
          <mesh position={[0, 0.7, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.05, 0.36, 2.6]} />
            <meshStandardMaterial color={palette.trim} roughness={0.5} />
          </mesh>
        </group>
      )}

      {variant === 'crumpet' && (
        <group>
          {/* Cast-Iron Skillet & Toasted Crumpet Deck */}
          <mesh position={[0, 0.68, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.92, 0.98, 0.34, 18]} />
            <meshStandardMaterial color={palette.trim} metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.68, -0.95]} castShadow>
            <boxGeometry args={[1.38, 0.34, 1.1]} />
            <meshStandardMaterial color={palette.body} roughness={0.7} />
          </mesh>
          {/* Golden Butter / Honey Hood Cap (-Z) */}
          <mesh position={[0, 0.88, -0.95]}>
            <boxGeometry args={[0.95, 0.1, 0.75]} />
            <meshStandardMaterial color={palette.accent} roughness={0.3} />
          </mesh>
        </group>
      )}

      {variant === 'baozi' && (
        <group>
          {/* Bamboo Steamer Cylindrical Hull */}
          <mesh position={[0, 0.7, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.92, 0.96, 0.44, 18]} />
            <meshStandardMaterial color={palette.body} roughness={0.7} />
          </mesh>
          {/* Golden Youtiao Side-Pods */}
          <mesh position={[-0.78, 0.68, -0.35]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.18, 0.18, 1.9, 10]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.65} />
          </mesh>
          <mesh position={[0.78, 0.68, -0.35]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.18, 0.18, 1.9, 10]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.65} />
          </mesh>
        </group>
      )}

      {variant === 'simit' && (
        <group>
          {/* Spiced Tomato-Red GT Body */}
          <mesh position={[0, 0.72, 0.1]} castShadow receiveShadow>
            <boxGeometry args={[1.56, 0.38, 2.5]} />
            <meshStandardMaterial color={palette.body} roughness={0.5} />
          </mesh>
          {/* Sesame-Crusted Golden Simit Ring Bumper (-Z) */}
          <mesh position={[0, 0.72, -1.18]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <torusGeometry args={[0.56, 0.18, 10, 18]} />
            <meshStandardMaterial color={palette.accent} roughness={0.65} />
          </mesh>
        </group>
      )}

      {/* Front Headlights (-Z) */}
      <mesh position={[-0.54, 0.72, -1.46]}>
        <sphereGeometry args={[0.14, 10, 10]} />
        <meshStandardMaterial
          color="#fef9c3"
          emissive="#fde047"
          emissiveIntensity={1.6}
        />
      </mesh>
      <mesh position={[0.54, 0.72, -1.46]}>
        <sphereGeometry args={[0.14, 10, 10]} />
        <meshStandardMaterial
          color="#fef9c3"
          emissive="#fde047"
          emissiveIntensity={1.6}
        />
      </mesh>

      {/* Rear Brake Lights (+Z) */}
      <mesh position={[-0.52, 0.76, 1.46]}>
        <boxGeometry args={[0.3, 0.14, 0.08]} />
        <meshStandardMaterial
          color="#ef4444"
          emissive={isBraking ? '#ff1e1e' : '#7f1d1d'}
          emissiveIntensity={isBraking ? 2.8 : 0.6}
        />
      </mesh>
      <mesh position={[0.52, 0.76, 1.46]}>
        <boxGeometry args={[0.3, 0.14, 0.08]} />
        <meshStandardMaterial
          color="#ef4444"
          emissive={isBraking ? '#ff1e1e' : '#7f1d1d'}
          emissiveIntensity={isBraking ? 2.8 : 0.6}
        />
      </mesh>

      {/* Twin Exhaust Pipes (+Z) */}
      <mesh position={[-0.36, 0.56, 1.52]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.12, 0.35, 10]} />
        <meshStandardMaterial color="#52525b" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0.36, 0.56, 1.52]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.12, 0.35, 10]} />
        <meshStandardMaterial color="#52525b" metalness={0.7} roughness={0.3} />
      </mesh>

      {/* Maple Boost Exhaust Flames (+Z) */}
      {isBoosting && (
        <group>
          <mesh
            ref={flameLeftRef}
            position={[-0.36, 0.56, 1.98]}
            rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.18, 0.9, 10]} />
            <meshBasicMaterial color="#fbbf24" />
          </mesh>
          <mesh
            ref={flameRightRef}
            position={[0.36, 0.56, 1.98]}
            rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.18, 0.9, 10]} />
            <meshBasicMaterial color="#fb923c" />
          </mesh>
        </group>
      )}

      {/* Cockpit & Breakfast Driver facing -Z (uses driverProfile independently of chassis!) */}
      <group position={[0, 0.95, 0.15]}>
        <mesh position={[0, 0.25, 0]} castShadow>
          <cylinderGeometry args={[0.28, 0.32, 0.48, 12]} />
          <meshStandardMaterial color={driverProfile.suitColor} roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.66, 0]} castShadow>
          <sphereGeometry args={[0.28, 14, 14]} />
          <meshStandardMaterial color={driverProfile.helmetColor} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.88, 0]}>
          <sphereGeometry args={[0.14, 10, 10]} />
          <meshStandardMaterial color={driverProfile.crestColor} roughness={0.3} />
        </mesh>
        {/* French Chef Toque extra hat for Chef Beurre */}
        {activeDriver === 'croissant' && (
          <mesh position={[0, 1.02, 0]} castShadow>
            <cylinderGeometry args={[0.22, 0.18, 0.3, 12]} />
            <meshStandardMaterial color="#ffffff" roughness={0.5} />
          </mesh>
        )}
        {/* Racing Visor facing -Z */}
        <mesh position={[0, 0.66, -0.22]}>
          <boxGeometry args={[0.36, 0.14, 0.14]} />
          <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.15} />
        </mesh>
        {/* Steering Wheel (-Z inside cockpit) */}
        <mesh position={[0, 0.35, -0.38]} rotation={[0.45, 0, 0]}>
          <torusGeometry args={[0.18, 0.035, 8, 14]} />
          <meshStandardMaterial color="#18181b" roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}

/** Checkered Diner Napkin Start/Finish Arch spanning the road at t = 0 */
export function CheckeredStartArch({
  position,
  rotY,
  width,
}: {
  position: [number, number, number];
  rotY: number;
  width: number;
}) {
  const half = width * 0.5 + 0.85;
  const checkTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const sz = 16;
    for (let y = 0; y < 64; y += sz) {
      for (let x = 0; x < 256; x += sz) {
        ctx.fillStyle = (x / sz + y / sz) % 2 === 0 ? '#18181b' : '#ffffff';
        ctx.fillRect(x, y, sz, sz);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[-half, 3.3, 0]} castShadow>
        <cylinderGeometry args={[0.45, 0.55, 6.6, 12]} />
        <meshStandardMaterial color="#d97706" roughness={0.4} metalness={0.2} />
      </mesh>
      <mesh position={[half, 3.3, 0]} castShadow>
        <cylinderGeometry args={[0.45, 0.55, 6.6, 12]} />
        <meshStandardMaterial color="#d97706" roughness={0.4} metalness={0.2} />
      </mesh>
      <mesh position={[0, 6.3, 0]} castShadow>
        <boxGeometry args={[half * 2 + 1.2, 1.4, 0.6]} />
        <meshStandardMaterial map={checkTex} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[width, 2.4]} />
        <meshStandardMaterial map={checkTex} roughness={0.7} />
      </mesh>
    </group>
  );
}

/** Grounded Syrup / Berry Jam / Espresso Pond */
export function BreakfastPond({
  position,
  radiusX,
  radiusZ,
  rotY,
  liquidColor,
}: {
  position: [number, number, number];
  radiusX: number;
  radiusZ: number;
  rotY: number;
  liquidColor: string;
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* Creamy rim */}
      <mesh position={[0, 0.06, 0]} scale={[radiusX + 1.4, 0.14, radiusZ + 1.4]} receiveShadow>
        <cylinderGeometry args={[1, 1.05, 1, 24]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.8} />
      </mesh>
      {/* Glossy breakfast liquid */}
      <mesh position={[0, 0.14, 0]} scale={[radiusX, 0.08, radiusZ]}>
        <cylinderGeometry args={[1, 1, 1, 24]} />
        <meshStandardMaterial
          color={liquidColor}
          roughness={0.12}
          metalness={0.15}
        />
      </mesh>
    </group>
  );
}

const TREE_CANOPY_COLORS = ['#f43f5e', '#f59e0b', '#10b981', '#38bdf8'];

/** Rich Grounded Kitchen & Global Breakfast World Landmarks */
export function KitchenProp({
  kind,
  position,
  rotY,
  scale,
  trackWidth = 14,
  colorVariant = 0,
}: {
  kind: PropKind;
  position: [number, number, number];
  rotY: number;
  scale: number;
  trackWidth?: number;
  colorVariant?: number;
}) {
  const canopyCol = TREE_CANOPY_COLORS[colorVariant % TREE_CANOPY_COLORS.length];
  const shopWallColor = ['#fffbeb', '#ffe4e6', '#fef3c7', '#e0f2fe'][
    colorVariant % 4
  ];
  const shopAwningColor = ['#ef4444', '#f59e0b', '#0d9488', '#e11d48'][
    colorVariant % 4
  ];

  return (
    <group position={position} rotation={[0, rotY, 0]} scale={[scale, scale, scale]}>
      {kind === 'diner_shop' && (
        <group>
          {/* Bakery / Diner Building Hull */}
          <mesh position={[0, 3.6, 0]} castShadow receiveShadow>
            <boxGeometry args={[8.4, 7.2, 6.2]} />
            <meshStandardMaterial color={shopWallColor} roughness={0.65} />
          </mesh>
          {/* Warm Glowing Storefront Windows */}
          <mesh position={[-2.2, 2.5, 3.15]}>
            <boxGeometry args={[2.4, 2.2, 0.14]} />
            <meshStandardMaterial
              color="#fef08a"
              emissive="#fbbf24"
              emissiveIntensity={0.6}
              roughness={0.2}
            />
          </mesh>
          <mesh position={[2.2, 2.5, 3.15]}>
            <boxGeometry args={[2.4, 2.2, 0.14]} />
            <meshStandardMaterial
              color="#fef08a"
              emissive="#fbbf24"
              emissiveIntensity={0.6}
              roughness={0.2}
            />
          </mesh>
          {/* Diner Awning Canopy */}
          <mesh position={[0, 4.3, 3.8]} rotation={[0.25, 0, 0]} castShadow>
            <boxGeometry args={[8.8, 0.35, 2.0]} />
            <meshStandardMaterial color={shopAwningColor} roughness={0.45} />
          </mesh>
          {/* Butter-Pat Roof Trim & Giant Coffee Cup Sign */}
          <mesh position={[0, 7.5, 0]} castShadow>
            <boxGeometry args={[9.0, 0.7, 6.8]} />
            <meshStandardMaterial color={shopAwningColor} roughness={0.5} />
          </mesh>
          <mesh position={[0, 8.9, 0.5]} castShadow>
            <cylinderGeometry args={[1.3, 1.1, 2.2, 14]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.35} />
          </mesh>
        </group>
      )}

      {kind === 'street_lamp' && (
        <group>
          <mesh position={[0, 2.6, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.22, 5.2, 8]} />
            <meshStandardMaterial color="#451a03" roughness={0.5} />
          </mesh>
          <mesh position={[0, 5.3, 0]}>
            <sphereGeometry args={[0.48, 10, 10]} />
            <meshStandardMaterial
              color="#fef9c3"
              emissive="#fbbf24"
              emissiveIntensity={1.6}
            />
          </mesh>
        </group>
      )}

      {kind === 'toast_pier' && (
        <group>
          {/* Wafer-Boardwalk Deck */}
          <mesh position={[0, 0.65, 2.5]} castShadow receiveShadow>
            <boxGeometry args={[12.5, 0.55, 8.5]} />
            <meshStandardMaterial color="#b45309" roughness={0.75} />
          </mesh>
          {/* Corner Pilings */}
          {[
            [-5.6, -1.2],
            [5.6, -1.2],
            [-5.6, 6.2],
            [5.6, 6.2],
          ].map(([px, pz], i) => (
            <mesh key={i} position={[px, 1.2, pz]} castShadow>
              <cylinderGeometry args={[0.35, 0.4, 2.4, 8]} />
              <meshStandardMaterial color="#78350f" roughness={0.8} />
            </mesh>
          ))}
          {/* Giant Butter-Boat Docked at Pier */}
          <mesh position={[0, 1.1, 7.6]} castShadow>
            <boxGeometry args={[4.8, 0.85, 2.4]} />
            <meshStandardMaterial color="#fef08a" roughness={0.35} />
          </mesh>
        </group>
      )}

      {kind === 'kettle_tower' && (
        <group>
          <mesh position={[0, 0.6, 0]} receiveShadow>
            <cylinderGeometry args={[4.4, 4.8, 1.2, 18]} />
            <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.4} />
          </mesh>
          <mesh position={[0, 4.4, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[2.8, 3.8, 6.6, 18]} />
            <meshStandardMaterial color="#e11d48" roughness={0.3} metalness={0.25} />
          </mesh>
          {/* Kettle Spout */}
          <mesh position={[3.6, 5.2, 0]} rotation={[0, 0, -0.65]} castShadow>
            <cylinderGeometry args={[0.55, 0.85, 3.2, 10]} />
            <meshStandardMaterial color="#e11d48" roughness={0.3} />
          </mesh>
          {/* Lid Knob */}
          <mesh position={[0, 8.2, 0]} castShadow>
            <sphereGeometry args={[0.95, 12, 10]} />
            <meshStandardMaterial color="#fbbf24" roughness={0.3} />
          </mesh>
        </group>
      )}

      {kind === 'dosa_pavilion' && (
        <group>
          {/* Giant Crispy Golden Dosa Cone Landmark */}
          <mesh position={[0, 4.8, 0]} castShadow receiveShadow>
            <coneGeometry args={[4.2, 9.6, 18]} />
            <meshStandardMaterial color="#d97706" roughness={0.65} />
          </mesh>
          {/* Coconut & Mint Chutney Bowl Base */}
          <mesh position={[0, 0.65, 0]} receiveShadow>
            <cylinderGeometry args={[5.2, 4.6, 1.3, 20]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.4} />
          </mesh>
          <mesh position={[0, 1.35, 0]}>
            <cylinderGeometry args={[4.7, 4.7, 0.25, 20]} />
            <meshStandardMaterial color="#16a34a" roughness={0.5} />
          </mesh>
        </group>
      )}

      {kind === 'simit_monument' && (
        <group>
          {/* Twin Ceramic Tea Pillars */}
          <mesh position={[-2.4, 2.2, 0]} castShadow>
            <cylinderGeometry args={[0.65, 0.8, 4.4, 12]} />
            <meshStandardMaterial color="#0d9488" roughness={0.4} />
          </mesh>
          <mesh position={[2.4, 2.2, 0]} castShadow>
            <cylinderGeometry args={[0.65, 0.8, 4.4, 12]} />
            <meshStandardMaterial color="#0d9488" roughness={0.4} />
          </mesh>
          {/* Giant Sesame Simit Ring */}
          <mesh position={[0, 6.2, 0]} castShadow>
            <torusGeometry args={[3.2, 0.95, 14, 24]} />
            <meshStandardMaterial color="#d97706" roughness={0.65} />
          </mesh>
        </group>
      )}

      {kind === 'churro_gazebo' && (
        <group>
          {[
            [-2.2, -2.2],
            [2.2, -2.2],
            [-2.2, 2.2],
            [2.2, 2.2],
          ].map(([cx, cz], i) => (
            <mesh key={i} position={[cx, 3.0, cz]} castShadow>
              <cylinderGeometry args={[0.38, 0.42, 6.0, 10]} />
              <meshStandardMaterial color="#b45309" roughness={0.75} />
            </mesh>
          ))}
          <mesh position={[0, 6.4, 0]} castShadow>
            <coneGeometry args={[4.2, 2.4, 6]} />
            <meshStandardMaterial color="#22c55e" roughness={0.5} />
          </mesh>
          <mesh position={[0, 7.7, 0]} castShadow>
            <sphereGeometry args={[0.7, 12, 10]} />
            <meshStandardMaterial color="#ef4444" roughness={0.35} />
          </mesh>
        </group>
      )}

      {kind === 'pancake_mesa' && (
        <group>
          {[0, 1, 2, 3].map((tier) => (
            <mesh
              key={tier}
              position={[0, 1.1 + tier * 2.1, 0]}
              castShadow
              receiveShadow>
              <cylinderGeometry
                args={[6.2 - tier * 0.7, 6.6 - tier * 0.7, 1.9, 20]}
              />
              <meshStandardMaterial
                color={tier % 2 === 0 ? '#d97706' : '#f59e0b'}
                roughness={0.75}
              />
            </mesh>
          ))}
          {/* Syrup Cap & Butter Cube Summit */}
          <mesh position={[0, 8.6, 0]}>
            <cylinderGeometry args={[4.1, 4.3, 0.5, 18]} />
            <meshStandardMaterial color="#92400e" roughness={0.25} />
          </mesh>
          <mesh position={[0, 9.7, 0]} rotation={[0, 0.5, 0]} castShadow>
            <boxGeometry args={[2.6, 1.7, 2.6]} />
            <meshStandardMaterial color="#fef08a" roughness={0.3} />
          </mesh>
        </group>
      )}

      {kind === 'egg_meadow' && (
        <group>
          <mesh position={[0, 0.25, 0]} receiveShadow>
            <cylinderGeometry args={[4.4, 4.8, 0.5, 20]} />
            <meshStandardMaterial color="#ffffff" roughness={0.35} />
          </mesh>
          <mesh position={[0.4, 0.8, -0.2]} castShadow>
            <sphereGeometry args={[1.6, 16, 14]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.25} />
          </mesh>
        </group>
      )}

      {kind === 'cereal_tree' && (
        <group>
          {/* Cinnamon Stick Trunk */}
          <mesh position={[0, 2.4, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.38, 0.52, 4.8, 10]} />
            <meshStandardMaterial color="#78350f" roughness={0.85} />
          </mesh>
          {/* Berry / Puff Canopy */}
          <mesh position={[0, 5.4, 0]} castShadow>
            <sphereGeometry args={[2.1, 14, 12]} />
            <meshStandardMaterial color={canopyCol} roughness={0.55} />
          </mesh>
          <mesh position={[1.1, 4.6, 0.7]} castShadow>
            <sphereGeometry args={[1.25, 12, 10]} />
            <meshStandardMaterial color="#fde047" roughness={0.55} />
          </mesh>
          <mesh position={[-1.0, 4.7, -0.6]} castShadow>
            <sphereGeometry args={[1.3, 12, 10]} />
            <meshStandardMaterial color="#fb7185" roughness={0.55} />
          </mesh>
        </group>
      )}

      {kind === 'waffle_castle' && (
        <group>
          <mesh position={[0, 4.5, 0]} castShadow receiveShadow>
            <boxGeometry args={[6.5, 9.0, 6.5]} />
            <meshStandardMaterial color="#d97706" roughness={0.7} />
          </mesh>
          {/* Waffle Turrets */}
          {[
            [-3.0, -3.0],
            [3.0, -3.0],
            [-3.0, 3.0],
            [3.0, 3.0],
          ].map(([tx, tz], i) => (
            <group key={i} position={[tx, 0, tz]}>
              <mesh position={[0, 5.8, 0]} castShadow>
                <cylinderGeometry args={[1.1, 1.2, 11.6, 12]} />
                <meshStandardMaterial color="#f59e0b" roughness={0.65} />
              </mesh>
              <mesh position={[0, 12.6, 0]} castShadow>
                <coneGeometry args={[1.55, 2.8, 12]} />
                <meshStandardMaterial color="#e11d48" roughness={0.45} />
              </mesh>
            </group>
          ))}
          {/* Melting Butter Roof Cap */}
          <mesh position={[0, 9.4, 0]} castShadow>
            <boxGeometry args={[5.2, 0.9, 5.2]} />
            <meshStandardMaterial color="#fef08a" roughness={0.3} />
          </mesh>
        </group>
      )}

      {kind === 'steamer_pagoda' && (
        <group>
          {[0, 1, 2].map((tier) => {
            const r = 4.2 - tier * 0.95;
            const y = 1.4 + tier * 2.7;
            return (
              <group key={tier}>
                <mesh position={[0, y, 0]} castShadow receiveShadow>
                  <cylinderGeometry args={[r, r + 0.25, 2.2, 18]} />
                  <meshStandardMaterial color="#ca8a04" roughness={0.7} />
                </mesh>
                <mesh position={[0, y + 1.25, 0]} castShadow>
                  <coneGeometry args={[r + 1.1, 1.1, 18]} />
                  <meshStandardMaterial color="#dc2626" roughness={0.45} />
                </mesh>
              </group>
            );
          })}
          {/* Steamed Bao Finial on Top */}
          <mesh position={[0, 9.6, 0]} castShadow>
            <sphereGeometry args={[1.2, 14, 12]} />
            <meshStandardMaterial color="#ffffff" roughness={0.4} />
          </mesh>
        </group>
      )}

      {kind === 'grandstand' && (
        <group>
          {/* Tiered Diner Spectator Bleachers */}
          <mesh position={[0, 1.0, 0]} castShadow receiveShadow>
            <boxGeometry args={[14, 2.0, 5.5]} />
            <meshStandardMaterial color="#92400e" roughness={0.75} />
          </mesh>
          <mesh position={[0, 2.6, -1.2]} castShadow receiveShadow>
            <boxGeometry args={[14, 1.6, 3.2]} />
            <meshStandardMaterial color="#b45309" roughness={0.75} />
          </mesh>
          {/* Festive Canopy Awning */}
          <mesh position={[0, 5.8, -0.6]} rotation={[0.18, 0, 0]} castShadow>
            <boxGeometry args={[14.6, 0.45, 6.2]} />
            <meshStandardMaterial color="#ef4444" roughness={0.5} />
          </mesh>
          <mesh position={[-6.4, 3.4, 1.8]} castShadow>
            <cylinderGeometry args={[0.25, 0.25, 5.0, 8]} />
            <meshStandardMaterial color="#fef3c7" roughness={0.4} />
          </mesh>
          <mesh position={[6.4, 3.4, 1.8]} castShadow>
            <cylinderGeometry args={[0.25, 0.25, 5.0, 8]} />
            <meshStandardMaterial color="#fef3c7" roughness={0.4} />
          </mesh>
        </group>
      )}

      {kind === 'croissant_arch' && (
        <group>
          <mesh position={[-(trackWidth * 0.5 + 1.2), 3.6, 0]} castShadow>
            <cylinderGeometry args={[0.85, 1.05, 7.2, 14]} />
            <meshStandardMaterial color="#d97706" roughness={0.65} />
          </mesh>
          <mesh position={[trackWidth * 0.5 + 1.2, 3.6, 0]} castShadow>
            <cylinderGeometry args={[0.85, 1.05, 7.2, 14]} />
            <meshStandardMaterial color="#d97706" roughness={0.65} />
          </mesh>
          <mesh position={[0, 6.8, 0]} castShadow>
            <torusGeometry args={[trackWidth * 0.5 + 1.2, 1.15, 12, 24, Math.PI]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.55} />
          </mesh>
        </group>
      )}

      {kind === 'chevron_sign' && (
        <group>
          <mesh position={[0, 1.5, 0]} castShadow>
            <cylinderGeometry args={[0.16, 0.18, 3.0, 8]} />
            <meshStandardMaterial color="#52525b" roughness={0.5} />
          </mesh>
          <mesh position={[0, 2.8, 0]} castShadow>
            <boxGeometry args={[2.6, 1.5, 0.25]} />
            <meshStandardMaterial
              color="#fbbf24"
              emissive="#f59e0b"
              emissiveIntensity={0.35}
              roughness={0.4}
            />
          </mesh>
          <mesh position={[0, 2.8, 0.15]}>
            <boxGeometry args={[1.6, 0.45, 0.08]} />
            <meshStandardMaterial color="#18181b" roughness={0.5} />
          </mesh>
        </group>
      )}

      {kind === 'mug' && (
        <group>
          <mesh position={[0, 2.6, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[2.1, 1.9, 5.2, 18]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.25} />
          </mesh>
          <mesh position={[0, 5.0, 0]}>
            <cylinderGeometry args={[1.85, 1.85, 0.25, 16]} />
            <meshStandardMaterial color="#3b1f0e" roughness={0.2} />
          </mesh>
          <mesh position={[2.2, 2.8, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <torusGeometry args={[1.1, 0.28, 10, 16, Math.PI]} />
            <meshStandardMaterial color="#ef4444" roughness={0.3} />
          </mesh>
        </group>
      )}

      {kind === 'pancake' && (
        <group>
          <mesh position={[0, 0.3, 0]} receiveShadow castShadow>
            <cylinderGeometry args={[3.4, 2.8, 0.6, 20]} />
            <meshStandardMaterial color="#ffffff" roughness={0.25} />
          </mesh>
          {[1.0, 1.65, 2.3, 2.95].map((y, idx) => (
            <mesh key={idx} position={[0, y, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[2.4 - idx * 0.08, 2.45 - idx * 0.08, 0.55, 18]} />
              <meshStandardMaterial color={idx % 2 === 0 ? '#d97706' : '#f59e0b'} roughness={0.75} />
            </mesh>
          ))}
          <mesh position={[0, 3.55, 0]} rotation={[0, 0.4, 0]} castShadow>
            <boxGeometry args={[1.1, 0.5, 1.1]} />
            <meshStandardMaterial color="#fef08a" roughness={0.3} />
          </mesh>
        </group>
      )}

      {kind === 'cereal' && (
        <group>
          <mesh position={[0, 4.2, 0]} castShadow receiveShadow>
            <boxGeometry args={[3.4, 8.4, 1.6]} />
            <meshStandardMaterial color="#eab308" roughness={0.55} />
          </mesh>
          <mesh position={[0, 5.2, 0.85]}>
            <torusGeometry args={[0.95, 0.32, 10, 18]} />
            <meshStandardMaterial color="#dc2626" roughness={0.4} />
          </mesh>
          <mesh position={[0, 5.2, -0.85]}>
            <torusGeometry args={[0.95, 0.32, 10, 18]} />
            <meshStandardMaterial color="#dc2626" roughness={0.4} />
          </mesh>
        </group>
      )}

      {kind === 'pan' && (
        <group>
          <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[3.2, 2.8, 1.1, 20]} />
            <meshStandardMaterial color="#27272a" metalness={0.5} roughness={0.45} />
          </mesh>
          <mesh position={[4.8, 0.85, 0]} rotation={[0, 0, 0.12]} castShadow>
            <boxGeometry args={[3.8, 0.35, 0.6]} />
            <meshStandardMaterial color="#18181b" roughness={0.5} />
          </mesh>
          <mesh position={[0, 1.15, 0]}>
            <cylinderGeometry args={[1.9, 2.0, 0.2, 16]} />
            <meshStandardMaterial color="#ffffff" roughness={0.3} />
          </mesh>
          <mesh position={[0.2, 1.45, 0]}>
            <sphereGeometry args={[0.75, 14, 12]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.25} />
          </mesh>
        </group>
      )}

      {kind === 'toast' && (
        <group>
          <mesh position={[0, 2.7, 0]} castShadow receiveShadow>
            <boxGeometry args={[3.8, 5.4, 1.1]} />
            <meshStandardMaterial color="#92400e" roughness={0.85} />
          </mesh>
          <mesh position={[0, 2.7, 0]}>
            <boxGeometry args={[3.3, 4.9, 1.16]} />
            <meshStandardMaterial color="#fde68a" roughness={0.8} />
          </mesh>
        </group>
      )}

      {kind === 'milk' && (
        <group>
          <mesh position={[0, 3.2, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.8, 6.4, 2.8]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.4} />
          </mesh>
          <mesh position={[0, 4.2, 0]}>
            <boxGeometry args={[2.86, 1.6, 2.86]} />
            <meshStandardMaterial color="#0284c7" roughness={0.4} />
          </mesh>
          <mesh position={[0, 7.1, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[2.0, 1.8, 4]} />
            <meshStandardMaterial color="#e0f2fe" roughness={0.45} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/** Atmospheric Horizon Skirt & Soft Blend (grounded hills sit directly behind it) */
export function HazeWall({
  radius = 250,
  height = 60,
  color = '#bfe9ff',
}: {
  radius?: number;
  height?: number;
  color?: string;
}) {
  const texture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const gr = ctx.createLinearGradient(0, 256, 0, 0);
    const col = new THREE.Color(color);
    const r = Math.round(col.r * 255);
    const g = Math.round(col.g * 255);
    const b = Math.round(col.b * 255);
    gr.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.95)`);
    gr.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0)`);
    gr.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 16, 256);
    return new THREE.CanvasTexture(c);
  }, [color]);

  return (
    <mesh position={[0, height * 0.32, 0]}>
      <cylinderGeometry args={[radius, radius, height, 48, 1, true]} />
      <meshBasicMaterial
        map={texture}
        transparent
        side={THREE.DoubleSide}
        fog={false}
        depthWrite={false}
      />
    </mesh>
  );
}
