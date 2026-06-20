import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshDistortMaterial } from '@react-three/drei';
import * as THREE from 'three';

interface DJAvatarProps {
  speaking: boolean;
}

export default function DJAvatar({ speaking }: DJAvatarProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<any>(null);

  useFrame((state) => {
    if (!materialRef.current) return;

    // Animate distortion based on speaking state
    const targetDistort = speaking ? 0.6 : 0.3;
    const targetSpeed = speaking ? 3.0 : 1.0;

    // Smooth interpolation
    materialRef.current.distort = THREE.MathUtils.lerp(
      materialRef.current.distort,
      targetDistort,
      0.1
    );

    materialRef.current.speed = THREE.MathUtils.lerp(
      materialRef.current.speed,
      targetSpeed,
      0.1
    );

    // Gentle rotation
    if (meshRef.current) {
      meshRef.current.rotation.y = state.clock.elapsedTime * 0.2;
    }
  });

  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[1, 64, 64]} />
      <MeshDistortMaterial
        ref={materialRef}
        color="#ff9ff3"
        attach="material"
        distort={0.3}
        speed={1.0}
        roughness={0.4}
        metalness={0.1}
      />
    </mesh>
  );
}
