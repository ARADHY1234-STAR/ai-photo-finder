"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Float, RoundedBox } from "@react-three/drei";

interface CardSpec {
  id: number;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  textureIndex: number;
  isHighlighted: boolean;
  floatSpeed: number;
  floatIntensity: number;
}

const CARD_SPECS: CardSpec[] = [
  { id: 0, position: [-4.2, 1.8, -1.5], rotation: [0.08, 0.25, -0.05], scale: 1.05, textureIndex: 0, isHighlighted: true, floatSpeed: 1.4, floatIntensity: 0.45 },
  { id: 1, position: [3.8, 1.6, -2.2], rotation: [-0.06, -0.28, 0.04], scale: 1.1, textureIndex: 1, isHighlighted: false, floatSpeed: 1.2, floatIntensity: 0.4 },
  { id: 2, position: [-1.4, 2.3, -4.2], rotation: [0.1, 0.12, 0.02], scale: 0.95, textureIndex: 2, isHighlighted: false, floatSpeed: 1.5, floatIntensity: 0.5 },
  { id: 3, position: [1.6, -1.7, -1.0], rotation: [-0.05, -0.18, -0.03], scale: 1.0, textureIndex: 3, isHighlighted: true, floatSpeed: 1.3, floatIntensity: 0.35 },
  { id: 4, position: [-3.1, -1.6, -2.8], rotation: [0.04, 0.22, 0.06], scale: 0.92, textureIndex: 4, isHighlighted: false, floatSpeed: 1.1, floatIntensity: 0.4 },
  { id: 5, position: [4.5, -0.9, -3.5], rotation: [-0.08, -0.32, -0.04], scale: 1.0, textureIndex: 0, isHighlighted: false, floatSpeed: 1.6, floatIntensity: 0.5 },
  { id: 6, position: [0.2, 0.5, -4.8], rotation: [0.02, 0.05, 0.0], scale: 1.15, textureIndex: 1, isHighlighted: true, floatSpeed: 1.25, floatIntensity: 0.38 },
  { id: 7, position: [-5.3, -0.2, -3.8], rotation: [0.06, 0.34, 0.03], scale: 0.9, textureIndex: 2, isHighlighted: false, floatSpeed: 1.45, floatIntensity: 0.42 },
  { id: 8, position: [2.5, 2.5, -5.2], rotation: [-0.1, -0.15, 0.05], scale: 0.88, textureIndex: 3, isHighlighted: false, floatSpeed: 1.35, floatIntensity: 0.45 },
  { id: 9, position: [-2.1, -2.5, -5.5], rotation: [0.09, 0.14, -0.06], scale: 0.85, textureIndex: 4, isHighlighted: false, floatSpeed: 1.15, floatIntensity: 0.35 },
  { id: 10, position: [5.4, 1.9, -5.6], rotation: [-0.05, -0.3, 0.02], scale: 0.86, textureIndex: 0, isHighlighted: false, floatSpeed: 1.5, floatIntensity: 0.4 },
  { id: 11, position: [-0.6, -1.2, 0.9], rotation: [-0.04, 0.08, 0.03], scale: 0.82, textureIndex: 1, isHighlighted: false, floatSpeed: 1.3, floatIntensity: 0.32 },
  { id: 12, position: [2.8, 0.2, 0.6], rotation: [0.05, -0.22, -0.04], scale: 0.84, textureIndex: 2, isHighlighted: false, floatSpeed: 1.4, floatIntensity: 0.35 },
  { id: 13, position: [-4.8, 2.4, -5.8], rotation: [0.08, 0.26, 0.04], scale: 0.9, textureIndex: 3, isHighlighted: false, floatSpeed: 1.2, floatIntensity: 0.4 },
];

const PALETTES: Array<[string, string, string]> = [
  ["#1d4ed8", "#0f172a", "#10b981"],
  ["#2563eb", "#1e1b4b", "#38bdf8"],
  ["#059669", "#0f172a", "#3b82f6"],
  ["#4338ca", "#09090b", "#34d399"],
  ["#0284c7", "#111827", "#6366f1"],
];

function createCardTexture(paletteIndex: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const [top, bottom, accent] = PALETTES[paletteIndex % PALETTES.length];
    const grad = ctx.createLinearGradient(0, 0, 256, 320);
    grad.addColorStop(0, top);
    grad.addColorStop(1, bottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 320);

    // Soft ambient glow behind abstract silhouette
    const glow = ctx.createRadialGradient(128, 120, 10, 128, 120, 110);
    glow.addColorStop(0, `${accent}55`);
    glow.addColorStop(1, "transparent");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 256, 320);

    // Abstract head & shoulders silhouette (no real people)
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    ctx.beginPath();
    ctx.arc(128, 112, 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(128, 224, 68, 56, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Subtle glass frame line
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 236, 300);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function CornerBrackets({
  opacityRef,
}: {
  opacityRef: React.MutableRefObject<number>;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial | null>(null);

  const bracketMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#10b981",
        transparent: true,
        opacity: 0,
      }),
    []
  );

  useEffect(() => {
    materialRef.current = bracketMat;
    return () => {
      bracketMat.dispose();
    };
  }, [bracketMat]);

  useFrame(() => {
    if (materialRef.current) {
      materialRef.current.opacity = opacityRef.current;
    }
    if (groupRef.current) {
      groupRef.current.visible = opacityRef.current > 0.02;
    }
  });

  const corners: Array<{ x: number; y: number; sx: number; sy: number }> = [
    { x: -0.56, y: 0.72, sx: 1, sy: -1 },
    { x: 0.56, y: 0.72, sx: -1, sy: -1 },
    { x: -0.56, y: -0.72, sx: 1, sy: 1 },
    { x: 0.56, y: -0.72, sx: -1, sy: 1 },
  ];

  return (
    <group ref={groupRef} position={[0, 0, 0.055]}>
      {corners.map((c, idx) => (
        <group key={idx} position={[c.x, c.y, 0]}>
          <mesh position={[c.sx * 0.08, 0, 0]} material={bracketMat}>
            <boxGeometry args={[0.18, 0.024, 0.01]} />
          </mesh>
          <mesh position={[0, c.sy * 0.08, 0]} material={bracketMat}>
            <boxGeometry args={[0.024, 0.18, 0.01]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function PhotoCard({
  spec,
  texture,
  beamXRef,
}: {
  spec: CardSpec;
  texture: THREE.CanvasTexture;
  beamXRef: React.MutableRefObject<number>;
}) {
  const matRef = useRef<THREE.MeshPhysicalMaterial | null>(null);
  const highlightOpacity = useRef(0);

  useFrame((_, delta) => {
    if (!spec.isHighlighted) return;
    const dist = Math.abs(beamXRef.current - spec.position[0]);
    const target = dist < 2.2 ? 1 - dist / 2.2 : 0;
    highlightOpacity.current = THREE.MathUtils.lerp(
      highlightOpacity.current,
      target,
      Math.min(1, delta * 6)
    );
    if (matRef.current) {
      matRef.current.emissiveIntensity = highlightOpacity.current * 0.7;
    }
  });

  return (
    <Float
      speed={spec.floatSpeed}
      rotationIntensity={0.22}
      floatIntensity={spec.floatIntensity}
    >
      <group
        position={spec.position}
        rotation={spec.rotation}
        scale={spec.scale}
      >
        <RoundedBox args={[1.25, 1.56, 0.07]} radius={0.07} smoothness={3}>
          <meshPhysicalMaterial
            ref={matRef}
            map={texture}
            clearcoat={0.7}
            clearcoatRoughness={0.25}
            roughness={0.3}
            metalness={0.06}
            transparent
            opacity={0.92}
            emissive="#10b981"
            emissiveIntensity={0}
          />
        </RoundedBox>
        {spec.isHighlighted && <CornerBrackets opacityRef={highlightOpacity} />}
      </group>
    </Float>
  );
}

function SceneContent({
  isMobile,
  isDark,
}: {
  isMobile: boolean;
  isDark: boolean;
}) {
  const { camera } = useThree();
  const pointerRef = useRef({ x: 0, y: 0 });
  const beamXRef = useRef(-8);
  const beamMeshRef = useRef<THREE.Mesh | null>(null);

  const textures = useMemo(() => {
    return PALETTES.map((_, idx) => createCardTexture(idx));
  }, []);

  useEffect(() => {
    return () => {
      textures.forEach((tex) => tex.dispose());
    };
  }, [textures]);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      pointerRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerRef.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", onPointerMove);
  }, []);

  const visibleCards = useMemo(
    () => (isMobile ? CARD_SPECS.slice(0, 8) : CARD_SPECS),
    [isMobile]
  );

  useFrame((state, delta) => {
    const targetX = pointerRef.current.x * 0.65;
    const targetY = pointerRef.current.y * 0.4;
    camera.position.x = THREE.MathUtils.lerp(
      camera.position.x,
      targetX,
      Math.min(1, delta * 3)
    );
    camera.position.y = THREE.MathUtils.lerp(
      camera.position.y,
      targetY,
      Math.min(1, delta * 3)
    );
    camera.lookAt(0, 0, -2.5);

    // Emerald scan beam sweeps left -> right every ~6s
    const cycle = (state.clock.getElapsedTime() % 6) / 6;
    const beamX = -7.5 + cycle * 15;
    beamXRef.current = beamX;
    if (beamMeshRef.current) {
      beamMeshRef.current.position.x = beamX;
    }
  });

  return (
    <>
      <hemisphereLight
        intensity={isDark ? 0.85 : 1.25}
        color={isDark ? "#93c5fd" : "#ffffff"}
        groundColor={isDark ? "#09090b" : "#cbd5e1"}
      />
      <pointLight
        position={[-5, 3, 3]}
        intensity={isDark ? 28 : 18}
        color="#3b82f6"
        distance={22}
      />
      <pointLight
        position={[5, -2, 2]}
        intensity={isDark ? 24 : 16}
        color="#10b981"
        distance={22}
      />

      {visibleCards.map((spec) => (
        <PhotoCard
          key={spec.id}
          spec={spec}
          texture={textures[spec.textureIndex]}
          beamXRef={beamXRef}
        />
      ))}

      {/* Sweeping emerald scan beam */}
      <mesh ref={beamMeshRef} position={[-7.5, 0, 1.4]}>
        <planeGeometry args={[0.14, 11]} />
        <meshBasicMaterial
          color="#10b981"
          transparent
          opacity={0.35}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </>
  );
}

export interface HeroSceneProps {
  paused?: boolean;
  isMobile?: boolean;
  isDark?: boolean;
  onReady?: () => void;
}

export default function HeroScene({
  paused = false,
  isMobile = false,
  isDark = true,
  onReady,
}: HeroSceneProps) {
  return (
    <Canvas
      dpr={isMobile ? 1 : [1, 1.5]}
      frameloop={paused ? "never" : "always"}
      camera={{ position: [0, 0, 6.2], fov: 46, near: 0.1, far: 40 }}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      onCreated={() => {
        onReady?.();
      }}
      className="h-full w-full pointer-events-none"
    >
      <SceneContent isMobile={isMobile} isDark={isDark} />
    </Canvas>
  );
}
