import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment } from '@react-three/drei';
import DJAvatar from './DJAvatar';

interface SceneProps {
  speaking: boolean;
}

export default function Scene({ speaking }: SceneProps) {
  return (
    <Canvas
      camera={{ position: [0, 0, 5], fov: 50 }}
      style={{ width: '100%', height: '100%' }}
    >
      {/* Lighting */}
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 10, 5]} intensity={1} />
      <pointLight position={[-10, -10, -5]} intensity={0.5} color="#ff9ff3" />

      {/* DJ Avatar */}
      <DJAvatar speaking={speaking} />

      {/* Environment */}
      <Environment preset="sunset" />

      {/* Controls - rotation only, no zoom/pan */}
      <OrbitControls
        enableZoom={false}
        enablePan={false}
        autoRotate={false}
        maxPolarAngle={Math.PI / 2}
        minPolarAngle={Math.PI / 2}
      />
    </Canvas>
  );
}
