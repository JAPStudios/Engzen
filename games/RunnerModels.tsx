import {useFrame} from '@react-three/fiber';
import React, {useMemo, useRef} from 'react';
import * as THREE from 'three';
import {HumanoidCharacter} from './components/HumanoidCharacter';
import {
  type CostumeDef,
  type CourseTileKind,
  type DisciplineDef,
  type DisciplineId,
} from './constants';

export function HazeWall({
  radius = 220,
  height = 65,
  color = '#dbeafe',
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
    gr.addColorStop(0, `rgba(${r}, ${g}, ${b}, 1)`);
    gr.addColorStop(0.62, `rgba(${r}, ${g}, ${b}, 0)`);
    gr.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 16, 256);
    return new THREE.CanvasTexture(c);
  }, [color]);

  return (
    <mesh position={[0, height * 0.36, 0]}>
      <cylinderGeometry args={[radius, radius, height, 40, 1, true]} />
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

export function createTrackSurfaceTexture(discipline: DisciplineDef): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = discipline.trackColor;
  ctx.fillRect(0, 0, 512, 512);

  // Fine surface micro-texture for strong motion feedback
  for (let i = 0; i < 5500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = Math.random() * 2.4 + 1;
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.09)';
    ctx.fillRect(x, y, s, s);
  }

  // Bold side rails / curbs
  ctx.fillStyle = discipline.accentColor;
  ctx.fillRect(0, 0, 28, 512);
  ctx.fillRect(484, 0, 28, 512);

  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(28, 0, 5, 512);
  ctx.fillRect(479, 0, 5, 512);

  // Three crisp lane dividers
  ctx.fillStyle = discipline.laneStripeColor;
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(168, y, 10, 38);
    ctx.fillRect(334, y, 10, 38);
  }

  // Forward speed chevrons in the center lane
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 5;
  for (let y = 64; y < 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(222, y + 18);
    ctx.lineTo(256, y);
    ctx.lineTo(290, y + 18);
    ctx.stroke();
  }

  if (discipline.id === 'street_run') {
    // Urban road sleepers / crosswalk accents
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (let y = 0; y < 512; y += 64) {
      ctx.fillRect(38, y, 436, 4);
    }
  } else if (discipline.id === 'figure_skate') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 20; i++) {
      const sx = 40 + Math.random() * 432;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.bezierCurveTo(sx + 25, 170, sx - 25, 340, sx, 512);
      ctx.stroke();
    }
  } else if (discipline.id === 'gymnastics') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 4;
    for (let y = 0; y < 512; y += 128) {
      ctx.beginPath();
      ctx.moveTo(30, y);
      ctx.lineTo(482, y);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 24);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createShoulderTexture(discipline: DisciplineDef): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = discipline.shoulderColor;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3400; i++) {
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 40);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Multi-joint articulated athlete with genuine sprint knee-drive, bent elbows,
 * forward sprint lean (-X rotation), low parkour slide duck, and sport stances.
 * Faces -Z, feet resting cleanly at y = 0.
 */
function ArticulatedAthlete({
  discipline,
  costume,
  isAirborne,
  isDucking,
}: {
  discipline: DisciplineId;
  costume: CostumeDef;
  isAirborne: boolean;
  isDucking: boolean;
}) {
  const bodyRootRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const leftHipRef = useRef<THREE.Group>(null);
  const rightHipRef = useRef<THREE.Group>(null);
  const leftKneeRef = useRef<THREE.Group>(null);
  const rightKneeRef = useRef<THREE.Group>(null);
  const leftShoulderRef = useRef<THREE.Group>(null);
  const rightShoulderRef = useRef<THREE.Group>(null);
  const leftElbowRef = useRef<THREE.Group>(null);
  const rightElbowRef = useRef<THREE.Group>(null);

  useFrame(({clock}) => {
    const t = clock.getElapsedTime();
    const root = bodyRootRef.current;
    const torso = torsoRef.current;
    const lHip = leftHipRef.current;
    const rHip = rightHipRef.current;
    const lKnee = leftKneeRef.current;
    const rKnee = rightKneeRef.current;
    const lSh = leftShoulderRef.current;
    const rSh = rightShoulderRef.current;
    const lEl = leftElbowRef.current;
    const rEl = rightElbowRef.current;
    if (
      !root ||
      !torso ||
      !lHip ||
      !rHip ||
      !lKnee ||
      !rKnee ||
      !lSh ||
      !rSh ||
      !lEl ||
      !rEl
    ) {
      return;
    }

    if (isDucking) {
      // Low aerodynamic parkour slide / tuck clearly under y = 1.05m
      root.position.y = -0.34;
      root.rotation.set(-0.98, 0.25, 0);
      torso.rotation.set(-0.22, 0, 0);
      lHip.rotation.set(1.25, 0, 0);
      rHip.rotation.set(0.65, 0, 0);
      lKnee.rotation.set(-1.5, 0, 0);
      rKnee.rotation.set(-1.3, 0, 0);
      lSh.rotation.set(-0.7, 0, -0.35);
      rSh.rotation.set(-0.7, 0, 0.35);
      lEl.rotation.set(1.1, 0, 0);
      rEl.rotation.set(1.1, 0, 0);
      return;
    }

    if (isAirborne) {
      // Mid-air athletic leap pose (front knee driven up, forward lean toward -Z)
      root.position.y = 0.04;
      root.rotation.set(-0.18, 0, 0);
      torso.rotation.set(-0.14, 0, 0);
      lHip.rotation.set(1.05, 0, 0);
      lKnee.rotation.set(-1.25, 0, 0);
      rHip.rotation.set(-0.55, 0, 0);
      rKnee.rotation.set(-0.95, 0, 0);
      lSh.rotation.set(-0.85, 0, -0.28);
      rSh.rotation.set(0.75, 0, 0.28);
      lEl.rotation.set(1.3, 0, 0);
      rEl.rotation.set(1.1, 0, 0);
      return;
    }

    if (discipline === 'snowboard' || discipline === 'skateboard') {
      // Dynamic carving crouch with knees bent & arms balanced
      const carve = Math.sin(t * 5.2);
      const bob = Math.abs(Math.sin(t * 5.2)) * 0.06;
      root.position.y = -0.08 + bob;
      root.rotation.set(-0.08, 0, carve * 0.09);
      torso.rotation.set(-0.18, carve * 0.14, 0);
      lHip.rotation.set(0.58, 0, 0);
      rHip.rotation.set(0.58, 0, 0);
      lKnee.rotation.set(-1.0, 0, 0);
      rKnee.rotation.set(-1.0, 0, 0);
      lSh.rotation.set(-0.15 + carve * 0.25, 0, -0.62);
      rSh.rotation.set(-0.15 - carve * 0.25, 0, 0.62);
      lEl.rotation.set(0.55, 0, 0);
      rEl.rotation.set(0.55, 0, 0);
      return;
    }

    if (discipline === 'figure_skate') {
      // Graceful long-stride ice skating push-off leaning forward (-X)
      const phase = t * 7.2;
      const stride = Math.sin(phase);
      const bob = Math.abs(Math.cos(phase)) * 0.07;
      root.position.y = bob - 0.04;
      root.rotation.set(-0.16, 0, stride * 0.09);
      torso.rotation.set(-0.18, -stride * 0.15, 0);
      lHip.rotation.set(stride * 0.65 + 0.15, 0, 0.12);
      rHip.rotation.set(-stride * 0.65 + 0.15, 0, -0.12);
      lKnee.rotation.set(-0.35 - Math.max(0, -stride) * 0.65, 0, 0);
      rKnee.rotation.set(-0.35 - Math.max(0, stride) * 0.65, 0, 0);
      lSh.rotation.set(-stride * 0.45, 0, -0.6);
      rSh.rotation.set(stride * 0.45, 0, 0.6);
      lEl.rotation.set(0.45, 0, 0);
      rEl.rotation.set(0.45, 0, 0);
      return;
    }

    // Street Sprint & Gymnastics: high-cadence sprinting stride leaning FORWARD (-Z)!
    const phase = t * 15.5;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const bounce = Math.abs(s) * 0.13;
    root.position.y = bounce;
    root.rotation.set(-0.22, 0, 0); // Forward athletic sprint lean toward -Z!
    torso.rotation.set(-0.08, -s * 0.18, 0);

    lHip.rotation.set(s * 0.92 + 0.15, 0, 0);
    rHip.rotation.set(-s * 0.92 + 0.15, 0, 0);

    const lBend = Math.max(0, -c) * 1.15 + Math.max(0, -s) * 0.35 + 0.22;
    const rBend = Math.max(0, c) * 1.15 + Math.max(0, s) * 0.35 + 0.22;
    lKnee.rotation.set(-lBend, 0, 0);
    rKnee.rotation.set(-rBend, 0, 0);

    lSh.rotation.set(-s * 0.95 + 0.1, 0, -0.14);
    rSh.rotation.set(s * 0.95 + 0.1, 0, 0.14);
    lEl.rotation.set(1.55 + Math.max(0, -s) * 0.35, 0, 0);
    rEl.rotation.set(1.55 + Math.max(0, s) * 0.35, 0, 0);
  });

  const hasHelmet =
    discipline === 'snowboard' || discipline === 'skateboard';

  return (
    <group ref={bodyRootRef}>
      <group ref={torsoRef} position={[0, 0.84, 0]}>
        <mesh position={[0, 0.04, 0]} castShadow>
          <boxGeometry args={[0.42, 0.2, 0.26]} />
          <meshStandardMaterial color={costume.pantsColor} roughness={0.6} />
        </mesh>

        <mesh position={[0, 0.36, 0]} castShadow>
          <boxGeometry args={[0.48, 0.54, 0.28]} />
          <meshStandardMaterial color={costume.clothesColor} roughness={0.5} />
        </mesh>

        <mesh position={[0, 0.36, 0]} castShadow>
          <boxGeometry args={[0.14, 0.55, 0.3]} />
          <meshStandardMaterial color={costume.auraColor} roughness={0.35} />
        </mesh>

        {/* Head + Visor/Headband facing -Z */}
        <group position={[0, 0.83, -0.02]}>
          <mesh castShadow>
            <sphereGeometry args={[0.21, 14, 14]} />
            <meshStandardMaterial color={costume.skinColor} roughness={0.6} />
          </mesh>
          {hasHelmet ? (
            <group>
              <mesh position={[0, 0.04, 0]} castShadow>
                <sphereGeometry args={[0.24, 14, 14]} />
                <meshStandardMaterial color={costume.auraColor} roughness={0.3} />
              </mesh>
              <mesh position={[0, 0.01, -0.19]}>
                <boxGeometry args={[0.26, 0.1, 0.12]} />
                <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.2} />
              </mesh>
            </group>
          ) : (
            <group>
              <mesh position={[0, 0.08, 0.02]} castShadow>
                <sphereGeometry args={[0.215, 12, 12, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
                <meshStandardMaterial color="#1e293b" roughness={0.8} />
              </mesh>
              <mesh position={[0, 0.05, 0]}>
                <cylinderGeometry args={[0.22, 0.22, 0.06, 14]} />
                <meshStandardMaterial color={costume.auraColor} roughness={0.4} />
              </mesh>
            </group>
          )}
        </group>

        {/* Left Arm */}
        <group ref={leftShoulderRef} position={[-0.31, 0.56, 0]}>
          <mesh position={[0, -0.15, 0]} castShadow>
            <cylinderGeometry args={[0.075, 0.065, 0.32, 8]} />
            <meshStandardMaterial color={costume.clothesColor} roughness={0.55} />
          </mesh>
          <group ref={leftElbowRef} position={[0, -0.31, 0]}>
            <mesh position={[0, -0.15, 0]} castShadow>
              <cylinderGeometry args={[0.06, 0.055, 0.3, 8]} />
              <meshStandardMaterial color={costume.skinColor} roughness={0.6} />
            </mesh>
            <mesh position={[0, -0.31, 0]} castShadow>
              <sphereGeometry args={[0.065, 8, 8]} />
              <meshStandardMaterial color={costume.auraColor} roughness={0.4} />
            </mesh>
          </group>
        </group>

        {/* Right Arm */}
        <group ref={rightShoulderRef} position={[0.31, 0.56, 0]}>
          <mesh position={[0, -0.15, 0]} castShadow>
            <cylinderGeometry args={[0.075, 0.065, 0.32, 8]} />
            <meshStandardMaterial color={costume.clothesColor} roughness={0.55} />
          </mesh>
          <group ref={rightElbowRef} position={[0, -0.31, 0]}>
            <mesh position={[0, -0.15, 0]} castShadow>
              <cylinderGeometry args={[0.06, 0.055, 0.3, 8]} />
              <meshStandardMaterial color={costume.skinColor} roughness={0.6} />
            </mesh>
            <mesh position={[0, -0.31, 0]} castShadow>
              <sphereGeometry args={[0.065, 8, 8]} />
              <meshStandardMaterial color={costume.auraColor} roughness={0.4} />
            </mesh>
          </group>
        </group>
      </group>

      {/* Left Leg */}
      <group ref={leftHipRef} position={[-0.13, 0.84, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <cylinderGeometry args={[0.095, 0.08, 0.42, 8]} />
          <meshStandardMaterial color={costume.pantsColor} roughness={0.65} />
        </mesh>
        <group ref={leftKneeRef} position={[0, -0.42, 0]}>
          <mesh position={[0, -0.18, 0]} castShadow>
            <cylinderGeometry args={[0.078, 0.065, 0.36, 8]} />
            <meshStandardMaterial color={costume.pantsColor} roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.37, -0.07]} castShadow>
            <boxGeometry args={[0.16, 0.11, 0.32]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.4} />
          </mesh>
          <mesh position={[0, -0.36, -0.08]}>
            <boxGeometry args={[0.17, 0.04, 0.33]} />
            <meshStandardMaterial color={costume.auraColor} roughness={0.35} />
          </mesh>
        </group>
      </group>

      {/* Right Leg */}
      <group ref={rightHipRef} position={[0.13, 0.84, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <cylinderGeometry args={[0.095, 0.08, 0.42, 8]} />
          <meshStandardMaterial color={costume.pantsColor} roughness={0.65} />
        </mesh>
        <group ref={rightKneeRef} position={[0, -0.42, 0]}>
          <mesh position={[0, -0.18, 0]} castShadow>
            <cylinderGeometry args={[0.078, 0.065, 0.36, 8]} />
            <meshStandardMaterial color={costume.pantsColor} roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.37, -0.07]} castShadow>
            <boxGeometry args={[0.16, 0.11, 0.32]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.4} />
          </mesh>
          <mesh position={[0, -0.36, -0.08]}>
            <boxGeometry args={[0.17, 0.04, 0.33]} />
            <meshStandardMaterial color={costume.auraColor} roughness={0.35} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/**
 * Animated rival street skater popping ollies & board flips as a dynamic hazard.
 */
function AnimatedStreetSkater({hazardColor}: {hazardColor: string}) {
  const skaterRef = useRef<THREE.Group>(null);
  const boardRef = useRef<THREE.Group>(null);

  useFrame(({clock}) => {
    const t = clock.getElapsedTime();
    const cycle = (t * 1.65) % (Math.PI * 2);
    const hop = Math.max(0, Math.sin(cycle)) * 0.95;
    if (skaterRef.current) {
      skaterRef.current.position.y = hop;
      skaterRef.current.rotation.y = 0.4 + Math.sin(cycle) * 0.65;
    }
    if (boardRef.current) {
      boardRef.current.rotation.z = hop > 0.15 ? cycle * 2.2 : 0;
    }
  });

  return (
    <group>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.68, 14]} />
        <meshBasicMaterial color="#0f172a" transparent opacity={0.35} />
      </mesh>
      <group ref={skaterRef}>
        <group ref={boardRef} position={[0, 0.14, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.45, 0.08, 1.5]} />
            <meshStandardMaterial color="#f43f5e" roughness={0.4} />
          </mesh>
        </group>
        <group position={[0, 0.2, 0]}>
          <HumanoidCharacter
            state="action"
            clothesColor="#ef4444"
            pantsColor="#1e293b"
          />
        </group>
        <mesh position={[0, 2.45, 0]}>
          <octahedronGeometry args={[0.28, 0]} />
          <meshBasicMaterial color={hazardColor} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Athlete mesh facing -Z with feet resting at y = 0 (or atop board/skates).
 * Landing shadow is rendered separately on the ground plane in Game.tsx.
 */
export function AthleteVisual({
  discipline,
  costume,
  isAirborne,
  isDucking,
  hasShield,
  hasMagnet,
  isSlowMo,
}: {
  discipline: DisciplineId;
  costume: CostumeDef;
  isAirborne: boolean;
  isDucking: boolean;
  hasShield: boolean;
  hasMagnet: boolean;
  isSlowMo: boolean;
}) {
  const shieldRef = useRef<THREE.Mesh>(null);
  const magnetRef = useRef<THREE.Mesh>(null);

  useFrame(({clock}) => {
    const t = clock.getElapsedTime();
    if (shieldRef.current) {
      shieldRef.current.rotation.y = t * 1.4;
      shieldRef.current.scale.setScalar(1 + Math.sin(t * 4) * 0.04);
    }
    if (magnetRef.current) {
      magnetRef.current.rotation.z = t * 2.4;
    }
  });

  const boardLift =
    discipline === 'snowboard' ? 0.09 : discipline === 'skateboard' ? 0.2 : 0;

  return (
    <group>
      <group>
        {discipline === 'snowboard' && (
          <group position={[0, 0.05, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.42, 0.07, 1.85]} />
              <meshStandardMaterial
                color={costume.auraColor}
                roughness={0.3}
                metalness={0.15}
              />
            </mesh>
            <mesh position={[0, 0.05, -0.9]} rotation={[-0.3, 0, 0]}>
              <boxGeometry args={[0.42, 0.06, 0.26]} />
              <meshStandardMaterial color="#0f172a" roughness={0.4} />
            </mesh>
          </group>
        )}

        {discipline === 'skateboard' && (
          <group position={[0, 0.14, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.36, 0.07, 1.45]} />
              <meshStandardMaterial color={costume.auraColor} roughness={0.45} />
            </mesh>
            {[
              [-0.17, -0.07, -0.45],
              [0.17, -0.07, -0.45],
              [-0.17, -0.07, 0.45],
              [0.17, -0.07, 0.45],
            ].map((pos, idx) => (
              <mesh
                key={idx}
                position={pos as [number, number, number]}
                rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.07, 0.07, 0.08, 10]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.35} />
              </mesh>
            ))}
          </group>
        )}

        {discipline === 'figure_skate' && (
          <group position={[0, 0.03, 0]}>
            <mesh position={[-0.14, 0, -0.06]} castShadow>
              <boxGeometry args={[0.06, 0.05, 0.42]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.15} />
            </mesh>
            <mesh position={[0.14, 0, -0.06]} castShadow>
              <boxGeometry args={[0.06, 0.05, 0.42]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.15} />
            </mesh>
          </group>
        )}

        <group
          position={[0, boardLift, 0]}
          rotation={[
            0,
            discipline === 'snowboard' || discipline === 'skateboard' ? 0.42 : 0,
            0,
          ]}>
          <ArticulatedAthlete
            discipline={discipline}
            costume={costume}
            isAirborne={isAirborne}
            isDucking={isDucking}
          />
        </group>

        {hasShield && (
          <mesh ref={shieldRef} position={[0, 1.05, 0]}>
            <icosahedronGeometry args={[1.25, 1]} />
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#22d3ee"
              emissiveIntensity={0.7}
              transparent
              opacity={0.3}
              wireframe
            />
          </mesh>
        )}

        {hasMagnet && (
          <mesh
            ref={magnetRef}
            position={[0, 0.25, 0]}
            rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.1, 0.06, 8, 24]} />
            <meshBasicMaterial color="#fde047" />
          </mesh>
        )}

        {isSlowMo && (
          <mesh position={[0, 1.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.35, 0.05, 8, 24]} />
            <meshBasicMaterial color="#c084fc" />
          </mesh>
        )}
      </group>
    </group>
  );
}

/**
 * Renders each discipline-specific obstacle or trick ramp.
 * All geometries rest cleanly at y = 0.
 */
export function ObstacleVisual({
  discipline,
  kind,
  hazardColor,
  rampColor,
}: {
  discipline: DisciplineId;
  kind: Exclude<CourseTileKind, 'empty' | 'coins'>;
  hazardColor: string;
  rampColor: string;
}) {
  if (kind === 'ramp') {
    return (
      <group>
        <mesh position={[0, 0.45, 0]} rotation={[0.35, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.5, 0.18, 2.8]} />
          <meshStandardMaterial
            color={rampColor}
            emissive={rampColor}
            emissiveIntensity={0.55}
            roughness={0.25}
          />
        </mesh>
        <mesh position={[0, 0.22, -1.1]} castShadow>
          <boxGeometry args={[2.5, 0.44, 0.6]} />
          <meshStandardMaterial color="#0f172a" roughness={0.6} />
        </mesh>
        <mesh position={[0, 2.2, -1.2]}>
          <torusGeometry args={[0.98, 0.11, 10, 24]} />
          <meshStandardMaterial
            color="#fde047"
            emissive="#fbbf24"
            emissiveIntensity={1.0}
          />
        </mesh>
      </group>
    );
  }

  if (kind === 'high') {
    if (discipline === 'gymnastics') {
      // Championship Gymnastics Uneven Bars (duck cleanly underneath!)
      return (
        <group>
          <mesh position={[-1.22, 1.45, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.12, 2.9, 10]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.5} roughness={0.35} />
          </mesh>
          <mesh position={[1.22, 1.45, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.12, 2.9, 10]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.5} roughness={0.35} />
          </mesh>
          {/* Wooden Gymnastics Bar */}
          <mesh position={[0, 1.56, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.13, 0.13, 2.65, 12]} />
            <meshStandardMaterial color="#d97706" roughness={0.65} />
          </mesh>
          {/* Upper Banner Bar */}
          <mesh position={[0, 2.28, 0]} castShadow>
            <boxGeometry args={[2.65, 0.44, 0.22]} />
            <meshStandardMaterial
              color={hazardColor}
              emissive={hazardColor}
              emissiveIntensity={0.35}
              roughness={0.4}
            />
          </mesh>
        </group>
      );
    }

    if (discipline === 'figure_skate') {
      // Illuminated Crystal Ice Sculpture Arch
      return (
        <group>
          <mesh position={[-1.22, 1.4, 0]} castShadow>
            <octahedronGeometry args={[0.35, 0]} />
            <meshStandardMaterial color="#38bdf8" roughness={0.2} metalness={0.3} />
          </mesh>
          <mesh position={[-1.22, 1.35, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.2, 2.7, 8]} />
            <meshStandardMaterial color="#7dd3fc" roughness={0.25} />
          </mesh>
          <mesh position={[1.22, 1.35, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.2, 2.7, 8]} />
            <meshStandardMaterial color="#7dd3fc" roughness={0.25} />
          </mesh>
          <mesh position={[0, 1.92, 0]} castShadow>
            <boxGeometry args={[2.75, 0.88, 0.36]} />
            <meshStandardMaterial
              color={hazardColor}
              emissive={hazardColor}
              emissiveIntensity={0.42}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, 1.48, 0.2]}>
            <boxGeometry args={[2.5, 0.14, 0.04]} />
            <meshBasicMaterial color="#e0f2fe" />
          </mesh>
        </group>
      );
    }

    // High overhead gate — bottom clearance at y = 1.38m so sliding/ducking passes cleanly under!
    return (
      <group>
        <mesh position={[-1.22, 1.4, 0]} castShadow>
          <cylinderGeometry args={[0.12, 0.14, 2.8, 10]} />
          <meshStandardMaterial color="#1e293b" roughness={0.5} />
        </mesh>
        <mesh position={[1.22, 1.4, 0]} castShadow>
          <cylinderGeometry args={[0.12, 0.14, 2.8, 10]} />
          <meshStandardMaterial color="#1e293b" roughness={0.5} />
        </mesh>
        <mesh position={[0, 1.9, 0]} castShadow>
          <boxGeometry args={[2.7, 0.96, 0.38]} />
          <meshStandardMaterial
            color={hazardColor}
            emissive={hazardColor}
            emissiveIntensity={0.4}
            roughness={0.45}
          />
        </mesh>
        <mesh position={[0, 1.45, 0.2]}>
          <boxGeometry args={[2.5, 0.16, 0.04]} />
          <meshBasicMaterial color="#fef08a" />
        </mesh>
      </group>
    );
  }

  if (kind === 'low') {
    if (discipline === 'street_run') {
      return (
        <group>
          <mesh position={[-0.95, 0.45, 0]} castShadow>
            <boxGeometry args={[0.18, 0.9, 0.36]} />
            <meshStandardMaterial color="#1e293b" roughness={0.5} />
          </mesh>
          <mesh position={[0.95, 0.45, 0]} castShadow>
            <boxGeometry args={[0.18, 0.9, 0.36]} />
            <meshStandardMaterial color="#1e293b" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.72, 0]} castShadow>
            <boxGeometry args={[2.35, 0.38, 0.28]} />
            <meshStandardMaterial color={hazardColor} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.72, 0.15]}>
            <boxGeometry args={[2.2, 0.14, 0.04]} />
            <meshBasicMaterial color="#fef08a" />
          </mesh>
        </group>
      );
    }
    if (discipline === 'snowboard') {
      return (
        <group>
          <mesh position={[0, 0.48, 0]} rotation={[0.15, 0.2, 0.08]} castShadow>
            <icosahedronGeometry args={[0.85, 0]} />
            <meshStandardMaterial color="#64748b" roughness={0.85} flatShading />
          </mesh>
          <mesh position={[0, 0.92, 0]}>
            <torusGeometry args={[0.72, 0.08, 8, 16]} />
            <meshBasicMaterial color={hazardColor} />
          </mesh>
        </group>
      );
    }
    if (discipline === 'skateboard') {
      return (
        <group>
          <mesh position={[0, 0.45, 0]} castShadow>
            <boxGeometry args={[2.3, 0.9, 0.48]} />
            <meshStandardMaterial color={hazardColor} roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.72, 0.25]}>
            <boxGeometry args={[2.1, 0.18, 0.04]} />
            <meshBasicMaterial color="#fef08a" />
          </mesh>
        </group>
      );
    }
    if (discipline === 'figure_skate') {
      return (
        <group>
          <mesh position={[0, 0.42, 0]} castShadow>
            <boxGeometry args={[2.2, 0.84, 0.65]} />
            <meshStandardMaterial color="#f43f5e" roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.88, 0]}>
            <boxGeometry args={[2.25, 0.1, 0.7]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.2} />
          </mesh>
        </group>
      );
    }
    return (
      <group>
        <mesh position={[-0.75, 0.35, 0]} castShadow>
          <cylinderGeometry args={[0.1, 0.12, 0.7, 8]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
        <mesh position={[0.75, 0.35, 0]} castShadow>
          <cylinderGeometry args={[0.1, 0.12, 0.7, 8]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
        <mesh position={[0, 0.78, 0]} castShadow>
          <boxGeometry args={[2.1, 0.45, 0.72]} />
          <meshStandardMaterial color="#b45309" roughness={0.6} />
        </mesh>
        <mesh position={[0, 1.03, 0]}>
          <boxGeometry args={[1.9, 0.08, 0.68]} />
          <meshBasicMaterial color={hazardColor} />
        </mesh>
      </group>
    );
  }

  // kind === 'tall' -> Must switch lanes around!
  if (discipline === 'street_run') {
    return (
      <group>
        <mesh position={[0, 1.55, 0]} castShadow>
          <boxGeometry args={[2.25, 3.1, 2.8]} />
          <meshStandardMaterial color="#dc2626" roughness={0.4} />
        </mesh>
        <mesh position={[0, 3.12, 0]}>
          <boxGeometry args={[2.32, 0.22, 2.86]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.35} />
        </mesh>
        <mesh position={[0, 2.25, 1.42]}>
          <boxGeometry args={[1.8, 0.78, 0.06]} />
          <meshStandardMaterial color="#bae6fd" emissive="#38bdf8" emissiveIntensity={0.35} roughness={0.2} />
        </mesh>
        <mesh position={[-0.7, 0.7, 1.42]}>
          <sphereGeometry args={[0.18, 8, 8]} />
          <meshBasicMaterial color="#fef08a" />
        </mesh>
        <mesh position={[0.7, 0.7, 1.42]}>
          <sphereGeometry args={[0.18, 8, 8]} />
          <meshBasicMaterial color="#fef08a" />
        </mesh>
      </group>
    );
  }

  if (discipline === 'snowboard') {
    return (
      <group>
        <mesh position={[0, 1.1, 0]} castShadow>
          <cylinderGeometry args={[0.22, 0.34, 2.2, 8]} />
          <meshStandardMaterial color="#5c4033" roughness={0.9} />
        </mesh>
        <mesh position={[0, 2.3, 0]} castShadow>
          <coneGeometry args={[1.2, 2.1, 7]} />
          <meshStandardMaterial color="#15803d" roughness={0.85} flatShading />
        </mesh>
        <mesh position={[0, 3.4, 0]} castShadow>
          <coneGeometry args={[0.9, 1.8, 7]} />
          <meshStandardMaterial color="#16a34a" roughness={0.85} flatShading />
        </mesh>
        <mesh position={[0, 4.3, 0]} castShadow>
          <coneGeometry args={[0.55, 1.2, 7]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.7} flatShading />
        </mesh>
      </group>
    );
  }

  if (discipline === 'skateboard') {
    return <AnimatedStreetSkater hazardColor={hazardColor} />;
  }

  if (discipline === 'figure_skate') {
    return (
      <group>
        <mesh position={[0, 1.65, 0]} castShadow>
          <octahedronGeometry args={[1.05, 0]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#6366f1"
            emissiveIntensity={0.35}
            roughness={0.15}
            metalness={0.2}
          />
        </mesh>
        <mesh position={[0, 0.35, 0]} castShadow>
          <cylinderGeometry args={[0.85, 1.0, 0.7, 8]} />
          <meshStandardMaterial color={hazardColor} roughness={0.35} />
        </mesh>
      </group>
    );
  }

  // Gymnastics Tall Blocker: Championship Still-Rings Frame & Mat Stack
  return (
    <group>
      <mesh position={[-0.95, 1.65, 0]} castShadow>
        <cylinderGeometry args={[0.11, 0.13, 3.3, 10]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[0.95, 1.65, 0]} castShadow>
        <cylinderGeometry args={[0.11, 0.13, 3.3, 10]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[0, 3.25, 0]} castShadow>
        <boxGeometry args={[2.1, 0.22, 0.26]} />
        <meshStandardMaterial color={hazardColor} roughness={0.45} />
      </mesh>
      {/* Stacked Blue/Red Safety Mats blocking the lane */}
      <mesh position={[0, 0.9, 0]} castShadow>
        <boxGeometry args={[1.65, 1.8, 1.1]} />
        <meshStandardMaterial color="#dc2626" roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.9, 0]}>
        <boxGeometry args={[1.7, 0.22, 1.15]} />
        <meshBasicMaterial color="#fef08a" />
      </mesh>
    </group>
  );
}

/**
 * Flanking scenic biome landmarks along the left and right edges of the endless course.
 */
export function SceneryProp({
  discipline,
  variant,
}: {
  discipline: DisciplineId;
  variant: number;
}) {
  if (discipline === 'street_run') {
    const colors = ['#38bdf8', '#fb7185', '#fbbf24', '#34d399'];
    const col = colors[variant % colors.length];
    const h = 7 + (variant % 3) * 3.5;
    return (
      <group>
        <mesh position={[0, h * 0.5, 0]} castShadow>
          <boxGeometry args={[4.4, h, 4.6]} />
          <meshStandardMaterial color="#1e293b" roughness={0.75} />
        </mesh>
        <mesh position={[0, h * 0.7, 0]}>
          <boxGeometry args={[4.55, 0.45, 4.75]} />
          <meshBasicMaterial color={col} />
        </mesh>
        <mesh position={[0, h * 0.4, 0]}>
          <boxGeometry args={[4.55, 0.35, 4.75]} />
          <meshBasicMaterial color="#e0f2fe" />
        </mesh>
      </group>
    );
  }

  if (discipline === 'snowboard') {
    return variant % 2 === 0 ? (
      <group>
        <mesh position={[0, 1.3, 0]} castShadow>
          <cylinderGeometry args={[0.25, 0.4, 2.6, 7]} />
          <meshStandardMaterial color="#4b3621" roughness={0.95} />
        </mesh>
        <mesh position={[0, 3.0, 0]} castShadow>
          <coneGeometry args={[1.6, 3.2, 7]} />
          <meshStandardMaterial color="#166534" roughness={0.85} flatShading />
        </mesh>
        <mesh position={[0, 4.4, 0]} castShadow>
          <coneGeometry args={[1.1, 2.2, 7]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.7} flatShading />
        </mesh>
      </group>
    ) : (
      <group>
        <mesh position={[0, 2.6, 0]} castShadow>
          <coneGeometry args={[4.2, 6.2, 5]} />
          <meshStandardMaterial color="#64748b" roughness={0.9} flatShading />
        </mesh>
        <mesh position={[0, 4.6, 0]}>
          <coneGeometry args={[1.9, 2.6, 5]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.75} flatShading />
        </mesh>
      </group>
    );
  }

  if (discipline === 'skateboard') {
    const colors = ['#f97316', '#06b6d4', '#eab308', '#ec4899'];
    const col = colors[variant % colors.length];
    return (
      <group>
        <mesh position={[0, 3.5, 0]} castShadow>
          <boxGeometry args={[4.2, 7.0, 4.2]} />
          <meshStandardMaterial color={col} roughness={0.75} />
        </mesh>
        <mesh position={[0, 7.2, 0]}>
          <boxGeometry args={[4.5, 0.5, 4.5]} />
          <meshStandardMaterial color="#1e293b" roughness={0.5} />
        </mesh>
      </group>
    );
  }

  if (discipline === 'figure_skate') {
    return (
      <group>
        <mesh position={[0, 3.0, 0]} castShadow>
          <cylinderGeometry args={[0.28, 0.35, 6.0, 10]} />
          <meshStandardMaterial color="#4338ca" roughness={0.4} metalness={0.4} />
        </mesh>
        <mesh position={[0, 6.2, 0]}>
          <sphereGeometry args={[0.65, 12, 12]} />
          <meshStandardMaterial
            color="#e0e7ff"
            emissive="#a78bfa"
            emissiveIntensity={1.2}
          />
        </mesh>
      </group>
    );
  }

  return (
    <group>
      <mesh position={[0, 2.4, 0]} castShadow>
        <boxGeometry args={[3.5, 4.8, 4.5]} />
        <meshStandardMaterial color="#1e3a8a" roughness={0.7} />
      </mesh>
      <mesh position={[0, 5.0, 0]}>
        <boxGeometry args={[3.7, 0.5, 4.7]} />
        <meshStandardMaterial color="#fbbf24" roughness={0.4} />
      </mesh>
    </group>
  );
}
