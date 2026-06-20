# FreqRadio 前端设计文档

**项目名称**: FreqRadio Frontend  
**版本**: v1.0  
**日期**: 2026-06-20  
**状态**: 设计阶段  
**后端契约**: `docs/frontend-handoff/freqradio-backend-contract.md`

---

## 1. 项目概述

### 1.1 目标

构建 FreqRadio 的完整前端体验，实现：
- 2026 霓虹温暖美学的视觉设计
- AI DJ 实时交互界面
- 沉浸式音频播放体验
- WebSocket 实时通信
- 3D 视觉效果（DJ 头像 + 频谱可视化）

### 1.2 技术方案

**方案选择**: 现代 React 生态全家桶

**技术栈**:
- **框架**: React 18 + TypeScript + Vite
- **状态管理**: Zustand
- **UI动画**: Framer Motion
- **3D渲染**: React Three Fiber + @react-three/drei
- **样式**: CSS Modules + CSS Variables
- **音频**: Howler.js
- **WebSocket**: Native WebSocket API

### 1.3 设计原则

1. **严格遵循后端契约** - 不实现任何后端功能
2. **性能优先** - 60fps 流畅体验
3. **渐进增强** - 核心功能优先，视觉效果其次
4. **类型安全** - 全面的 TypeScript 类型定义
5. **响应式设计** - 适配桌面端（主要）和移动端

---

## 2. 架构设计

### 2.1 整体架构

```
┌─────────────────────────────────────────────────────────┐
│                    浏览器层                              │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │
│  │  React 18   │  │  Three.js   │  │ Web Audio   │    │
│  │  Component  │  │  3D Render  │  │  Context    │    │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘    │
│         │                │                │             │
│  ┌──────┴────────────────┴────────────────┴──────┐    │
│  │         Zustand Store (全局状态)              │    │
│  │  - auth      - player    - radio              │    │
│  │  - session   - taste     - context            │    │
│  └──────┬────────────────────────────────────────┘    │
│         │                                              │
│  ┌──────┴──────────────────────────────────────┐     │
│  │          通信层                              │     │
│  │  ┌──────────┐         ┌──────────┐         │     │
│  │  │  HTTP    │         │WebSocket │         │     │
│  │  │  Client  │         │  Client  │         │     │
│  │  └──────────┘         └──────────┘         │     │
│  └─────────────────────────────────────────────┘     │
└───────────────────┬─────────────────────────────────┘
                    │ /api proxy
                    ▼
        ┌─────────────────────────┐
        │   FreqRadio Backend     │
        │   (localhost:3000)      │
        └─────────────────────────┘
```

### 2.2 目录结构

```
frontend/
├── src/
│   ├── components/          # React 组件
│   │   ├── auth/           # 认证相关组件
│   │   │   ├── LoginForm.tsx
│   │   │   └── RegisterForm.tsx
│   │   ├── radio/          # 电台主界面组件
│   │   │   ├── DJCard.tsx
│   │   │   ├── PlayerCard.tsx
│   │   │   ├── SpectrumVisualizer.tsx
│   │   │   ├── InputArea.tsx
│   │   │   └── Sidebar.tsx
│   │   ├── common/         # 通用组件
│   │   │   ├── GlassCard.tsx
│   │   │   ├── NeonButton.tsx
│   │   │   └── LoadingSpinner.tsx
│   │   └── three/          # 3D 组件
│   │       ├── DJAvatar.tsx
│   │       ├── Scene.tsx
│   │       └── shaders/
│   │           └── waveShader.ts
│   ├── stores/             # Zustand 状态管理
│   │   ├── authStore.ts
│   │   ├── radioStore.ts
│   │   ├── playerStore.ts
│   │   └── wsStore.ts
│   ├── services/           # 业务逻辑层
│   │   ├── api.ts         # HTTP 客户端
│   │   ├── websocket.ts   # WebSocket 管理
│   │   ├── audio.ts       # 音频播放引擎
│   │   └── types.ts       # 共享类型定义
│   ├── pages/              # 页面组件
│   │   ├── LoginPage.tsx
│   │   ├── RegisterPage.tsx
│   │   ├── RadioPage.tsx
│   │   └── SetupPage.tsx
│   ├── hooks/              # 自定义 Hooks
│   │   ├── useWebSocket.ts
│   │   ├── useAudioPlayer.ts
│   │   └── useRadioSession.ts
│   ├── styles/             # 全局样式
│   │   ├── globals.css
│   │   ├── variables.css
│   │   └── animations.css
│   ├── App.tsx
│   └── main.tsx
├── public/
│   └── vite.svg
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 3. 核心功能模块

### 3.1 认证模块

**路由**: `/login`, `/register`

**功能**:
- 用户注册（用户名、邮箱、密码）
- 用户登录
- JWT Token 存储（httpOnly cookie）
- 自动登录检查

**API 调用**:
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`

**状态管理**:
```typescript
interface AuthStore {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
}
```

### 3.2 设置检查模块

**路由**: `/setup`

**功能**:
- 检查 `ncm-cli` 安装状态
- 显示设置提示信息
- 引导用户完成宿主机配置

**API 调用**:
- `GET /api/music/status`

**UI 状态**:
- ✅ Ready: 跳转到电台主界面
- ⚠️ Setup Required: 显示友好的设置引导

### 3.3 电台主界面

**路由**: `/radio`

**核心组件**:

#### 3.3.1 DJ 卡片
- 3D 流体球头像（React Three Fiber）
- DJ 说话内容显示（打字机效果）
- TTS 音频播放
- 霓虹粉色边缘

#### 3.3.2 播放器卡片
- 专辑封面（悬浮动画）
- 歌曲信息（歌名、艺术家）
- 播放控制按钮
- 霓虹渐变进度条
- 频谱可视化

#### 3.3.3 输入区域
- 点歌文本框
- 快捷按钮: [✨随便放] [⚡换一首] [🌙安静点] [❤️我的最爱]

#### 3.3.4 侧边栏
- 播放历史
- 情境信息（天气、时间）
- 品味标签云

---

## 4. 视觉设计实现

### 4.1 2026 霓虹温暖美学

**设计特征**:
1. 玻璃态毛玻璃效果
2. 流动渐变背景（5 分钟循环）
3. 霓虹发光边缘
4. 大圆角（32px）
5. 悬浮感动画

**配色方案**:

```css
:root {
  /* 背景渐变 */
  --gradient-1: #ff6b6b;  /* 日落橙 */
  --gradient-2: #feca57;  /* 金黄 */
  --gradient-3: #ff9ff3;  /* 樱花粉 */
  --gradient-4: #a29bfe;  /* 薰衣草紫 */
  --gradient-5: #74b9ff;  /* 天空蓝 */
  
  /* 霓虹发光 */
  --neon-orange: #ff6b35;
  --neon-pink: #ff9ff3;
  --neon-purple: #a29bfe;
  --neon-gold: #ffd93d;
  
  /* 文字 */
  --text-primary: #ffffff;
  --text-secondary: rgba(255, 255, 255, 0.7);
  
  /* 玻璃态 */
  --glass-bg: rgba(255, 255, 255, 0.1);
  --glass-border: rgba(255, 255, 255, 0.2);
}
```

### 4.2 关键动画

#### 流动背景渐变
```css
.gradient-background {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: linear-gradient(
    45deg,
    var(--gradient-1),
    var(--gradient-2),
    var(--gradient-3),
    var(--gradient-4),
    var(--gradient-5)
  );
  background-size: 400% 400%;
  animation: gradient-flow 300s ease infinite;
  z-index: -1;
}

@keyframes gradient-flow {
  0%, 100% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
}
```

#### 玻璃态卡片
```css
.glass-card {
  background: var(--glass-bg);
  backdrop-filter: blur(20px);
  border: 1px solid var(--glass-border);
  border-radius: 32px;
  box-shadow: 
    0 8px 32px rgba(0, 0, 0, 0.1),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
}
```

#### 霓虹呼吸
```css
.neon-card {
  box-shadow: 
    0 0 10px rgba(255, 107, 53, 0.6),
    0 0 20px rgba(255, 107, 53, 0.4),
    0 0 30px rgba(255, 107, 53, 0.2);
  animation: neon-breathe 3s ease-in-out infinite;
}

@keyframes neon-breathe {
  0%, 100% { 
    box-shadow: 
      0 0 10px rgba(255, 107, 53, 0.6),
      0 0 20px rgba(255, 107, 53, 0.4);
  }
  50% { 
    box-shadow: 
      0 0 20px rgba(255, 107, 53, 0.8),
      0 0 40px rgba(255, 107, 53, 0.6),
      0 0 60px rgba(255, 107, 53, 0.4);
  }
}
```

#### 专辑封面悬浮
```css
.album-cover {
  animation: float 4s ease-in-out infinite;
  transform-origin: center center;
}

@keyframes float {
  0%, 100% { 
    transform: translateY(0px) rotate(0deg); 
  }
  50% { 
    transform: translateY(-10px) rotate(2deg); 
  }
}
```

---

## 5. 状态管理设计

### 5.1 Zustand Store 架构

#### authStore.ts
```typescript
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface User {
  id: string;
  username: string;
  email: string;
}

interface AuthStore {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  
  login: (email: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      
      login: async (email, password) => {
        set({ isLoading: true });
        try {
          const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
            credentials: 'include',
          });
          
          if (response.ok) {
            const data = await response.json();
            set({ 
              user: data.user, 
              isAuthenticated: true,
              isLoading: false 
            });
          }
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },
      
      logout: async () => {
        await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'include',
        });
        set({ user: null, isAuthenticated: false });
      },
      
      checkAuth: async () => {
        try {
          const response = await fetch('/api/auth/me', {
            credentials: 'include',
          });
          
          if (response.ok) {
            const data = await response.json();
            set({ user: data.user, isAuthenticated: true });
          }
        } catch (error) {
          set({ user: null, isAuthenticated: false });
        }
      },
    }),
    { name: 'auth-storage' }
  )
);
```

#### radioStore.ts
```typescript
import { create } from 'zustand';

interface Track {
  title: string;
  artist: string;
  album?: string;
  encryptedId: string;
  originalId: string;
  coverUrl?: string;
  url: string;
}

interface RadioSession {
  id: string;
  userId: string;
  status: string;
  mode: string;
  queue: Track[];
}

interface RadioStore {
  session: RadioSession | null;
  djMessage: string;
  djAudioUrl: string | null;
  currentTrack: Track | null;
  queue: Track[];
  isPlaying: boolean;
  progress: number;
  
  setSession: (session: RadioSession) => void;
  updateDJMessage: (message: string, audioUrl?: string) => void;
  playTrack: (track: Track) => void;
  updateQueue: (queue: Track[]) => void;
  setPlaying: (playing: boolean) => void;
  setProgress: (progress: number) => void;
}

export const useRadioStore = create<RadioStore>((set) => ({
  session: null,
  djMessage: '',
  djAudioUrl: null,
  currentTrack: null,
  queue: [],
  isPlaying: false,
  progress: 0,
  
  setSession: (session) => set({ session }),
  updateDJMessage: (message, audioUrl) => set({ 
    djMessage: message, 
    djAudioUrl: audioUrl || null 
  }),
  playTrack: (track) => set({ 
    currentTrack: track, 
    isPlaying: true,
    progress: 0
  }),
  updateQueue: (queue) => set({ queue }),
  setPlaying: (playing) => set({ isPlaying: playing }),
  setProgress: (progress) => set({ progress }),
}));
```

---

## 6. WebSocket 通信实现

### 6.1 WebSocket 客户端

```typescript
// services/websocket.ts
import { useRadioStore } from '../stores/radioStore';

export class RadioWebSocket {
  private ws: WebSocket | null = null;
  private sessionId: string | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private heartbeatInterval: number | null = null;
  
  connect(sessionId: string) {
    this.sessionId = sessionId;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    
    this.ws = new WebSocket(`${protocol}//${host}/api/radio/live/${sessionId}`);
    
    this.ws.onopen = () => {
      console.log('✅ WebSocket connected');
      this.reconnectAttempts = 0;
      this.startHeartbeat();
    };
    
    this.ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      this.handleMessage(message);
    };
    
    this.ws.onerror = (error) => {
      console.error('❌ WebSocket error:', error);
    };
    
    this.ws.onclose = () => {
      console.log('🔌 WebSocket closed');
      this.stopHeartbeat();
      this.reconnect();
    };
  }
  
  private handleMessage(message: any) {
    const { type } = message;
    const radioStore = useRadioStore.getState();
    
    switch (type) {
      case 'session_snapshot':
        radioStore.setSession(message.session);
        break;
        
      case 'dj_speak':
        radioStore.updateDJMessage(message.text, message.audioUrl);
        break;
        
      case 'play_song':
        radioStore.playTrack(message.track);
        radioStore.updateQueue(message.queue);
        break;
        
      case 'queue_updated':
        radioStore.updateQueue(message.queue);
        break;
        
      case 'setup_required':
        // 显示设置提示
        break;
        
      case 'pong':
        // 心跳响应
        break;
        
      default:
        console.warn('Unknown message type:', type);
    }
  }
  
  send(message: any) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }
  
  sendUserRequest(text: string) {
    this.send({
      type: 'user_request',
      text,
      timestamp: Date.now(),
    });
  }
  
  sendPlaybackStatus(playing: boolean, progress: number) {
    this.send({
      type: 'playback_status',
      playing,
      progress,
      volume: 1,
      timestamp: Date.now(),
    });
  }
  
  sendQuickAction(action: string) {
    this.send({
      type: 'quick_action',
      action,
      timestamp: Date.now(),
    });
  }
  
  private startHeartbeat() {
    this.heartbeatInterval = window.setInterval(() => {
      this.send({ type: 'ping', timestamp: Date.now() });
    }, 30000); // 每 30 秒一次心跳
  }
  
  private stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }
  
  private reconnect() {
    if (this.reconnectAttempts < this.maxReconnectAttempts && this.sessionId) {
      const delay = Math.pow(2, this.reconnectAttempts) * 1000;
      console.log(`🔄 Reconnecting in ${delay}ms...`);
      
      setTimeout(() => {
        this.reconnectAttempts++;
        this.connect(this.sessionId!);
      }, delay);
    } else {
      console.error('❌ Max reconnect attempts reached');
    }
  }
  
  disconnect() {
    this.stopHeartbeat();
    this.ws?.close();
    this.ws = null;
  }
}

export const radioWS = new RadioWebSocket();
```

---

## 7. 音频播放引擎

### 7.1 Howler.js 封装

```typescript
// services/audio.ts
import { Howl } from 'howler';
import { useRadioStore } from '../stores/radioStore';

class AudioPlayer {
  private musicHowl: Howl | null = null;
  private ttsHowl: Howl | null = null;
  private progressInterval: number | null = null;
  
  playMusic(url: string) {
    // 停止当前音乐
    if (this.musicHowl) {
      this.musicHowl.fade(1, 0, 500);
      setTimeout(() => {
        this.musicHowl?.stop();
        this.musicHowl?.unload();
      }, 500);
    }
    
    // 创建新的音乐实例
    this.musicHowl = new Howl({
      src: [url],
      html5: true,
      volume: 1,
      onplay: () => {
        useRadioStore.getState().setPlaying(true);
        this.startProgressTracking();
      },
      onpause: () => {
        useRadioStore.getState().setPlaying(false);
        this.stopProgressTracking();
      },
      onend: () => {
        useRadioStore.getState().setPlaying(false);
        this.stopProgressTracking();
      },
    });
    
    // 淡入播放
    this.musicHowl.play();
    this.musicHowl.fade(0, 1, 500);
  }
  
  playTTS(url: string, onEnd?: () => void) {
    // 降低音乐音量
    if (this.musicHowl && this.musicHowl.playing()) {
      this.musicHowl.fade(1, 0.3, 300);
    }
    
    this.ttsHowl = new Howl({
      src: [url],
      html5: true,
      volume: 1,
      onend: () => {
        // 恢复音乐音量
        if (this.musicHowl && this.musicHowl.playing()) {
          this.musicHowl.fade(0.3, 1, 300);
        }
        onEnd?.();
      },
    });
    
    this.ttsHowl.play();
  }
  
  pause() {
    this.musicHowl?.pause();
  }
  
  resume() {
    this.musicHowl?.play();
  }
  
  private startProgressTracking() {
    this.progressInterval = window.setInterval(() => {
      if (this.musicHowl && this.musicHowl.playing()) {
        const seek = this.musicHowl.seek();
        const duration = this.musicHowl.duration();
        const progress = seek / duration;
        
        useRadioStore.getState().setProgress(progress);
        
        // 上报进度给后端
        if (progress > 0.85) {
          // TODO: 通知后端准备下一首
        }
      }
    }, 1000);
  }
  
  private stopProgressTracking() {
    if (this.progressInterval) {
      clearInterval(this.progressInterval);
      this.progressInterval = null;
    }
  }
  
  destroy() {
    this.stopProgressTracking();
    this.musicHowl?.unload();
    this.ttsHowl?.unload();
  }
}

export const audioPlayer = new AudioPlayer();
```

---

## 8. 3D 渲染实现

### 8.1 DJ 头像（React Three Fiber）

```typescript
// components/three/DJAvatar.tsx
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshDistortMaterial } from '@react-three/drei';
import * as THREE from 'three';

interface DJAvatarProps {
  speaking: boolean;
}

export function DJAvatar({ speaking }: DJAvatarProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  
  useFrame((state) => {
    if (meshRef.current) {
      const material = meshRef.current.material as any;
      
      if (speaking) {
        // 说话时波纹扩散
        material.distort = 0.4 + Math.sin(state.clock.elapsedTime * 3) * 0.2;
        material.speed = 2 + Math.sin(state.clock.elapsedTime * 2) * 0.5;
      } else {
        // 平静状态
        material.distort = 0.3;
        material.speed = 1;
      }
      
      // 轻微旋转
      meshRef.current.rotation.y = state.clock.elapsedTime * 0.1;
    }
  });
  
  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[1, 64, 64]} />
      <MeshDistortMaterial
        color="#ff9ff3"
        attach="material"
        distort={0.3}
        speed={1}
        roughness={0.2}
        metalness={0.8}
      />
    </mesh>
  );
}
```

### 8.2 Three.js 场景容器

```typescript
// components/three/Scene.tsx
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment } from '@react-three/drei';
import { DJAvatar } from './DJAvatar';

interface SceneProps {
  speaking: boolean;
}

export function Scene({ speaking }: SceneProps) {
  return (
    <Canvas
      camera={{ position: [0, 0, 3], fov: 50 }}
      style={{ width: '100%', height: '100%' }}
    >
      <ambientLight intensity={0.5} />
      <pointLight position={[10, 10, 10]} intensity={1} />
      
      <DJAvatar speaking={speaking} />
      
      <OrbitControls
        enableZoom={false}
        enablePan={false}
        autoRotate={false}
      />
      
      <Environment preset="sunset" />
    </Canvas>
  );
}
```

### 8.3 频谱波浪着色器

```typescript
// components/three/shaders/waveShader.ts
export const waveVertexShader = `
  uniform float time;
  uniform float amplitude;
  varying vec2 vUv;
  
  void main() {
    vUv = uv;
    vec3 pos = position;
    
    // 波浪动画
    float wave = sin(pos.x * 2.0 + time) * amplitude;
    wave += sin(pos.x * 3.0 - time * 0.5) * amplitude * 0.5;
    pos.y += wave;
    
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

export const waveFragmentShader = `
  uniform vec3 colorStart;
  uniform vec3 colorEnd;
  varying vec2 vUv;
  
  void main() {
    // 渐变色
    vec3 color = mix(colorStart, colorEnd, vUv.x);
    gl_FragColor = vec4(color, 1.0);
  }
`;
```

```typescript
// components/radio/SpectrumVisualizer.tsx
import { useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { waveVertexShader, waveFragmentShader } from '../three/shaders/waveShader';

export function SpectrumVisualizer() {
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  
  useFrame((state) => {
    if (materialRef.current) {
      materialRef.current.uniforms.time.value = state.clock.elapsedTime;
      // TODO: 从音频分析器获取振幅数据
      materialRef.current.uniforms.amplitude.value = 0.2;
    }
  });
  
  return (
    <mesh ref={meshRef} position={[0, -1, 0]}>
      <planeGeometry args={[10, 2, 100, 20]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={waveVertexShader}
        fragmentShader={waveFragmentShader}
        uniforms={{
          time: { value: 0 },
          amplitude: { value: 0.2 },
          colorStart: { value: new THREE.Color('#ff6b35') },
          colorEnd: { value: new THREE.Color('#a29bfe') },
        }}
      />
    </mesh>
  );
}
```

---

## 9. 核心组件实现

### 9.1 DJ 卡片

```typescript
// components/radio/DJCard.tsx
import { useEffect, useState } from 'react';
import { Scene } from '../three/Scene';
import { useRadioStore } from '../../stores/radioStore';
import { audioPlayer } from '../../services/audio';
import styles from './DJCard.module.css';

export function DJCard() {
  const { djMessage, djAudioUrl } = useRadioStore();
  const [speaking, setSpeaking] = useState(false);
  
  useEffect(() => {
    if (djAudioUrl) {
      setSpeaking(true);
      audioPlayer.playTTS(djAudioUrl, () => {
        setSpeaking(false);
      });
    }
  }, [djAudioUrl]);
  
  return (
    <div className={styles.djCard}>
      <div className={styles.avatarContainer}>
        <Scene speaking={speaking} />
      </div>
      
      <div className={styles.messageContainer}>
        {djMessage && (
          <p className={styles.message}>
            {djMessage}
          </p>
        )}
      </div>
    </div>
  );
}
```

```css
/* components/radio/DJCard.module.css */
.djCard {
  position: relative;
  background: var(--glass-bg);
  backdrop-filter: blur(20px);
  border: 1px solid var(--glass-border);
  border-radius: 32px;
  padding: 2rem;
  box-shadow: 
    0 0 10px rgba(255, 159, 243, 0.6),
    0 0 20px rgba(255, 159, 243, 0.4);
  animation: neon-breathe-pink 3s ease-in-out infinite;
}

.avatarContainer {
  width: 200px;
  height: 200px;
  margin: 0 auto;
}

.messageContainer {
  margin-top: 1.5rem;
  text-align: center;
}

.message {
  color: var(--text-primary);
  font-size: 1.125rem;
  line-height: 1.6;
  animation: typewriter 0.5s steps(40);
}

@keyframes neon-breathe-pink {
  0%, 100% { 
    box-shadow: 
      0 0 10px rgba(255, 159, 243, 0.6),
      0 0 20px rgba(255, 159, 243, 0.4);
  }
  50% { 
    box-shadow: 
      0 0 20px rgba(255, 159, 243, 0.8),
      0 0 40px rgba(255, 159, 243, 0.6);
  }
}

@keyframes typewriter {
  from { opacity: 0; }
  to { opacity: 1; }
}
```

### 9.2 播放器卡片

```typescript
// components/radio/PlayerCard.tsx
import { useRadioStore } from '../../stores/radioStore';
import { audioPlayer } from '../../services/audio';
import styles from './PlayerCard.module.css';

export function PlayerCard() {
  const { currentTrack, isPlaying, progress } = useRadioStore();
  
  const handlePlayPause = () => {
    if (isPlaying) {
      audioPlayer.pause();
    } else {
      audioPlayer.resume();
    }
  };
  
  if (!currentTrack) {
    return (
      <div className={styles.playerCard}>
        <p className={styles.placeholder}>等待 DJ 开始播放...</p>
      </div>
    );
  }
  
  return (
    <div className={styles.playerCard}>
      <div className={styles.albumCover}>
        <img 
          src={currentTrack.coverUrl || '/placeholder-album.png'} 
          alt={currentTrack.title}
          className={styles.coverImage}
        />
      </div>
      
      <div className={styles.trackInfo}>
        <h2 className={styles.title}>{currentTrack.title}</h2>
        <p className={styles.artist}>{currentTrack.artist}</p>
      </div>
      
      <div className={styles.progressBar}>
        <div 
          className={styles.progressFill} 
          style={{ width: `${progress * 100}%` }}
        />
      </div>
      
      <div className={styles.controls}>
        <button className={styles.controlBtn}>⏮</button>
        <button 
          className={styles.controlBtn} 
          onClick={handlePlayPause}
        >
          {isPlaying ? '⏸' : '▶️'}
        </button>
        <button className={styles.controlBtn}>⏭</button>
        <button className={styles.controlBtn}>🔊</button>
      </div>
    </div>
  );
}
```

```css
/* components/radio/PlayerCard.module.css */
.playerCard {
  background: var(--glass-bg);
  backdrop-filter: blur(20px);
  border: 1px solid var(--glass-border);
  border-radius: 32px;
  padding: 2rem;
  box-shadow: 
    0 0 10px rgba(255, 107, 53, 0.6),
    0 0 20px rgba(255, 107, 53, 0.4);
  animation: neon-breathe-orange 3s ease-in-out infinite;
}

.albumCover {
  width: 300px;
  height: 300px;
  margin: 0 auto;
  border-radius: 24px;
  overflow: hidden;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.coverImage {
  width: 100%;
  height: 100%;
  object-fit: cover;
  animation: float 4s ease-in-out infinite;
}

.trackInfo {
  margin-top: 2rem;
  text-align: center;
}

.title {
  font-size: 1.5rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
}

.artist {
  font-size: 1.125rem;
  color: var(--text-secondary);
  margin: 0.5rem 0 0;
}

.progressBar {
  width: 100%;
  height: 6px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 999px;
  margin: 1.5rem 0;
  overflow: hidden;
}

.progressFill {
  height: 100%;
  background: linear-gradient(90deg, #ff6b35, #ff9ff3, #a29bfe);
  border-radius: 999px;
  transition: width 0.3s ease;
}

.controls {
  display: flex;
  justify-content: center;
  gap: 1rem;
  margin-top: 1.5rem;
}

.controlBtn {
  width: 48px;
  height: 48px;
  border: none;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 50%;
  font-size: 1.25rem;
  cursor: pointer;
  transition: all 0.3s ease;
}

.controlBtn:hover {
  background: rgba(255, 255, 255, 0.2);
  transform: scale(1.1);
}

@keyframes neon-breathe-orange {
  0%, 100% { 
    box-shadow: 
      0 0 10px rgba(255, 107, 53, 0.6),
      0 0 20px rgba(255, 107, 53, 0.4);
  }
  50% { 
    box-shadow: 
      0 0 20px rgba(255, 107, 53, 0.8),
      0 0 40px rgba(255, 107, 53, 0.6);
  }
}
```

---

## 10. 页面路由设计

```typescript
// App.tsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuthStore } from './stores/authStore';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import SetupPage from './pages/SetupPage';
import RadioPage from './pages/RadioPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuthStore();
  
  if (isLoading) {
    return <div>Loading...</div>;
  }
  
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" />;
}

export default function App() {
  const { checkAuth } = useAuthStore();
  
  useEffect(() => {
    checkAuth();
  }, []);
  
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route
          path="/setup"
          element={
            <ProtectedRoute>
              <SetupPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/radio"
          element={
            <ProtectedRoute>
              <RadioPage />
            </ProtectedRoute>
          }
        />
        <Route path="/" element={<Navigate to="/radio" />} />
      </Routes>
    </BrowserRouter>
  );
}
```

---

## 11. 性能优化策略

### 11.1 代码分割

```typescript
// 懒加载页面组件
import { lazy, Suspense } from 'react';

const RadioPage = lazy(() => import('./pages/RadioPage'));
const SetupPage = lazy(() => import('./pages/SetupPage'));

function App() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <Routes>
        <Route path="/radio" element={<RadioPage />} />
        <Route path="/setup" element={<SetupPage />} />
      </Routes>
    </Suspense>
  );
}
```

### 11.2 Three.js 性能优化

```typescript
// 降低设备像素比
<Canvas dpr={[1, 2]} />

// 限制帧率
<Canvas frameloop="demand" />

// 使用 LOD（细节层次）
import { Lod } from '@react-three/drei';
```

### 11.3 音频预加载

```typescript
// 预加载常见 TTS 短语
const COMMON_PHRASES = [
  '好的',
  '换一首',
  '接下来这首是',
];

COMMON_PHRASES.forEach(phrase => {
  // 预加载逻辑
});
```

### 11.4 WebSocket 消息批量处理

```typescript
const messageQueue: any[] = [];
let rafId: number | null = null;

function queueMessage(message: any) {
  messageQueue.push(message);
  
  if (!rafId) {
    rafId = requestAnimationFrame(() => {
      processBatch(messageQueue);
      messageQueue.length = 0;
      rafId = null;
    });
  }
}
```

---

## 12. 错误处理

### 12.1 全局错误边界

```typescript
// components/common/ErrorBoundary.tsx
import { Component, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  
  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }
  
  componentDidCatch(error: Error, errorInfo: any) {
    console.error('❌ Error caught by boundary:', error, errorInfo);
  }
  
  render() {
    if (this.state.hasError) {
      return (
        <div className="error-container">
          <h1>出错了 😢</h1>
          <p>{this.state.error?.message}</p>
          <button onClick={() => window.location.reload()}>
            刷新页面
          </button>
        </div>
      );
    }
    
    return this.props.children;
  }
}
```

### 12.2 API 错误处理

```typescript
// services/api.ts
export async function apiCall<T>(
  url: string, 
  options?: RequestInit
): Promise<T> {
  try {
    const response = await fetch(url, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });
    
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'API request failed');
    }
    
    return await response.json();
  } catch (error) {
    console.error('API Error:', error);
    throw error;
  }
}
```

---

## 13. 测试策略

### 13.1 组件测试（Vitest + Testing Library）

```typescript
// components/radio/PlayerCard.test.tsx
import { render, screen, fireEvent } from '@testing-library/react';
import { PlayerCard } from './PlayerCard';
import { useRadioStore } from '../../stores/radioStore';

describe('PlayerCard', () => {
  it('displays track information', () => {
    useRadioStore.setState({
      currentTrack: {
        title: 'Wish You Were Here',
        artist: 'Pink Floyd',
        encryptedId: 'xxx',
        originalId: '1002',
        url: 'https://...',
      },
    });
    
    render(<PlayerCard />);
    
    expect(screen.getByText('Wish You Were Here')).toBeInTheDocument();
    expect(screen.getByText('Pink Floyd')).toBeInTheDocument();
  });
  
  it('toggles play/pause on button click', () => {
    render(<PlayerCard />);
    
    const playButton = screen.getByRole('button', { name: /play/i });
    fireEvent.click(playButton);
    
    expect(playButton).toHaveTextContent('⏸');
  });
});
```

### 13.2 Store 测试

```typescript
// stores/authStore.test.ts
import { useAuthStore } from './authStore';

describe('authStore', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
    });
  });
  
  it('logs in successfully', async () => {
    await useAuthStore.getState().login('test@example.com', 'password123');
    
    const { isAuthenticated, user } = useAuthStore.getState();
    expect(isAuthenticated).toBe(true);
    expect(user).toBeTruthy();
  });
});
```

### 13.3 E2E 测试（Playwright）

```typescript
// e2e/radio.spec.ts
import { test, expect } from '@playwright/test';

test('complete user flow', async ({ page }) => {
  // 登录
  await page.goto('http://localhost:5173/login');
  await page.fill('input[type="email"]', 'test@example.com');
  await page.fill('input[type="password"]', 'password123');
  await page.click('button:has-text("登录")');
  
  // 等待电台主界面
  await expect(page.locator('.player-card')).toBeVisible();
  
  // 点歌
  await page.fill('input[placeholder*="告诉DJ"]', '放点 Pink Floyd');
  await page.press('input[placeholder*="告诉DJ"]', 'Enter');
  
  // 等待 DJ 回应
  await expect(page.locator('.dj-message')).toContainText('Pink Floyd', {
    timeout: 10000,
  });
  
  // 验证歌曲开始播放
  await expect(page.locator('.album-cover img')).toHaveAttribute('src', /.+/);
});
```

---

## 14. 部署配置

### 14.1 Vite 构建配置

```typescript
// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor': ['react', 'react-dom'],
          'three': ['three', '@react-three/fiber', '@react-three/drei'],
          'audio': ['howler'],
        },
      },
    },
  },
});
```

### 14.2 环境变量

```bash
# .env.development
VITE_API_URL=http://localhost:3000
VITE_WS_URL=ws://localhost:3000

# .env.production
VITE_API_URL=https://api.freqradio.com
VITE_WS_URL=wss://api.freqradio.com
```

### 14.3 Docker 配置

```dockerfile
# frontend/Dockerfile
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM nginx:alpine

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
```

---

## 15. 开发流程

### 15.1 本地开发

```bash
# 1. 安装依赖
cd frontend
npm install

# 2. 启动开发服务器
npm run dev

# 3. 访问
open http://localhost:5173
```

### 15.2 构建生产版本

```bash
# 构建
npm run build

# 预览
npm run preview
```

### 15.3 代码质量检查

```bash
# 类型检查
npm run type-check

# Lint
npm run lint

# 格式化
npm run format

# 测试
npm run test
```

---

## 16. 技术风险与应对

### 16.1 Three.js 性能问题

**风险**: 低端设备 3D 渲染卡顿

**应对**:
- 检测设备性能，动态降级
- 提供"性能模式"关闭 3D 效果
- 使用简化着色器

### 16.2 音频播放兼容性

**风险**: 部分浏览器音频 API 限制

**应对**:
- 使用 Howler.js 处理兼容性
- 提供播放失败提示
- 降级到 HTML5 `<audio>` 标签

### 16.3 WebSocket 连接不稳定

**风险**: 网络波动导致断线

**应对**:
- 实现指数退避重连
- 本地队列缓存未发送消息
- 显示连接状态提示

### 16.4 大文件打包体积

**风险**: 首屏加载慢

**应对**:
- 代码分割（React.lazy）
- 按需加载 Three.js 模块
- 使用 CDN 加载静态资源
- Gzip/Brotli 压缩

---

## 17. 未来优化方向

### 17.1 短期（v1.1）

1. 移动端适配
2. PWA 支持（离线可用）
3. 键盘快捷键
4. 歌词滚动显示
5. 分享功能

### 17.2 中期（v2.0）

1. 主题切换（多套配色）
2. 自定义 DJ 头像
3. 音频均衡器
4. 播放列表管理
5. 好友协同收听

### 17.3 长期（v3.0+）

1. 原生 App（React Native）
2. 语音输入点歌
3. AR/VR 沉浸体验
4. AI 生成音乐可视化
5. 跨平台同步

---

## 18. 总结

本设计文档详细规划了 FreqRadio 前端的完整实现方案：

**核心价值**:
- ✨ 2026 霓虹温暖美学的视觉体验
- 🎵 流畅的音频播放和 WebSocket 实时交互
- 🎨 3D DJ 头像和频谱可视化
- 🚀 现代化技术栈和工程实践

**技术栈**:
- React 18 + TypeScript + Vite
- Zustand + Framer Motion
- React Three Fiber + Howler.js
- Native WebSocket

**预计工期**: 1-2 周

**文件位置**: 
- 设计文档: `docs/superpowers/specs/2026-06-20-freqradio-frontend-design.md`
- 后端契约: `docs/frontend-handoff/freqradio-backend-contract.md`

---

**文档版本**: v1.0  
**最后更新**: 2026-06-20  
**作者**: Claude Code  
**审核状态**: 待用户审核
