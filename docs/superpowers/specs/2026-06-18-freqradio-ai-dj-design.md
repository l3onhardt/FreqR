# FreqRadio AI DJ 设计文档

**项目名称**: FreqRadio  
**版本**: v1.0  
**日期**: 2026-06-18  
**状态**: 设计阶段

---

## 1. 项目概述

### 1.1 产品定位

FreqRadio 是一个**智能AI电台主播应用**，通过云端Web服务为每个用户提供个性化的音乐电台体验。AI主播能够：
- 理解用户的音乐品味和即时需求
- 根据时间、天气、情境智能选歌
- 用自然语音与用户互动
- 自主推进播放流程，像真实电台DJ一样串场

### 1.2 核心特性

1. **智能品味分析**: 登录网易云后自动分析歌单和播放历史，生成个性化品味画像
2. **情境感知DJ**: 结合地理位置、实时天气、时间段做推荐
3. **自然语音交互**: 用户文字点歌，AI用语音回应和介绍歌曲
4. **自主播放循环**: DJ自动选歌、串场、控制节奏
5. **多租户云服务**: 每个用户独立账号、独立AI实例、独立电台

### 1.3 技术架构概览

```
用户浏览器 (React SPA)
    ↕ WebSocket + HTTP
API Gateway (Fastify + Socket.IO)
    ↕
[用户服务] [电台服务] [Agent管理层]
    ↕
PostgreSQL + Redis
    ↕
[Pi Agent + Skills]
    ↕
[网易云API] [MiMo TTS] [天气API]
```

---

## 2. 用户体验设计

### 2.1 界面风格：2026 霓虹温暖美学

**视觉方向**:
- 玻璃态毛玻璃效果 (Glassmorphism)
- 流动渐变背景：日落橙 → 樱花粉 → 薰衣草紫 (5分钟缓慢循环)
- 霓虹发光边缘
- 圆润柔和，大圆角 (32px)
- 轻盈悬浮感

**配色方案**:
```
背景渐变: #ff6b6b → #feca57 → #ff9ff3 → #a29bfe → #74b9ff
霓虹发光: #ff6b35 (橙), #ff9ff3 (粉), #a29bfe (紫), #ffd93d (金)
文字: #ffffff (主), rgba(255,255,255,0.7) (次)
```

### 2.2 页面布局

**主界面包含四个区域**:

1. **顶部导航栏** (毛玻璃效果)
   - 品牌 Logo "FREQ 🎙️"
   - 用户头像 + 名称
   - 菜单按钮

2. **DJ卡片** (悬浮玻璃态，霓虹粉色边缘)
   - 3D流体球AI头像 (Three.js渲染，说话时波纹动画)
   - DJ说话内容 (打字机效果逐字浮现)
   - 柔和发光效果

3. **播放卡片** (主视觉中心，霓虹橙色边缘)
   - 专辑封面 (圆角+软阴影，悬浮微旋转动画)
   - 歌曲信息 (歌名、艺术家)
   - 霓虹渐变进度条
   - 播放控制按钮 (⏮ ⏯ ⏭ 🔊)
   - 3D流动频谱波浪可视化

4. **输入区** (圆润胶囊状)
   - 输入框 (霓虹内发光，打字时脉冲)
   - 快捷按钮: [✨随便放] [⚡换一首] [🌙安静点] [❤️我的最爱]

5. **侧边栏** (可拖动浮动面板)
   - 播放历史
   - 情境信息 (地点、天气、温度、时间)
   - 音乐品味标签云 (霓虹标签，可交互)

### 2.3 核心动画

**流动背景**:
```css
background: linear-gradient(45deg, #ff6b6b, #feca57, #ff9ff3, #a29bfe, #74b9ff);
background-size: 400% 400%;
animation: gradient-flow 300s ease infinite;
```

**霓虹呼吸** (播放卡片):
```css
box-shadow: 
  0 0 10px rgba(255, 107, 53, 0.6),
  0 0 20px rgba(255, 107, 53, 0.4);
animation: neon-breathe 3s ease-in-out infinite;
```

**专辑封面悬浮**:
```css
animation: float 4s ease-in-out infinite;
/* 上下微浮动 + 轻微旋转 */
```

**3D AI头像**:
- Three.js 流体球体着色器
- 说话时表面波纹扩散
- 颜色随背景渐变同步

**频谱波浪**:
- Canvas/WebGL 渲染连续波浪 (非柱状图)
- 橙→粉→紫渐变
- 随音频实时起伏

---

## 3. 系统架构设计

### 3.1 技术栈选型

**前端**:
- 框架: React 18 + TypeScript
- 构建工具: Vite
- 状态管理: Zustand
- 动画: Framer Motion
- 3D渲染: Three.js
- 音频: Web Audio API
- 通信: axios (HTTP) + socket.io-client (WebSocket)
- 样式: CSS Modules

**后端**:
- 运行时: Node.js 20+
- 框架: Fastify
- WebSocket: Socket.IO
- ORM: Prisma
- 认证: JWT + httpOnly Cookie
- 任务队列: BullMQ (可选，用于长时间任务)

**数据库**:
- 主数据库: PostgreSQL 16
- 缓存/队列: Redis 7

**AI 层**:
- Agent 框架: Pi (earendil-works/pi)
  - `@pi/agent-core` - Agent 运行时
  - `@pi/ai` - 统一 LLM API
- LLM Provider: 可配置 (Anthropic/OpenAI/第三方兼容)
- TTS: 小米 MiMo v2.5 API

**外部服务**:
- 音乐数据: NeteaseCloudMusicApi (Node.js 子进程)
- 天气: Open-Meteo API (免费)
- 地理定位: IP-API (免费)

**部署**:
- 容器化: Docker + Docker Compose
- 反向代理: Nginx
- SSL: Let's Encrypt

### 3.2 整体架构图

```
┌─────────────────────────────────────────────────────────────┐
│                        用户浏览器                            │
│                      (React SPA)                            │
│  - Web Audio API 混音控制                                   │
│  - Socket.IO 客户端                                         │
│  - Three.js 3D渲染                                          │
└──────────────────────┬──────────────────────────────────────┘
                       │ HTTPS + WSS
                       ↓
┌─────────────────────────────────────────────────────────────┐
│                   Nginx (反向代理)                           │
│  - 静态文件托管                                              │
│  - SSL 终止                                                 │
│  - 负载均衡                                                 │
└──────────────────────┬──────────────────────────────────────┘
                       │
         ┌─────────────┴─────────────┐
         ↓                           ↓
┌──────────────────┐        ┌──────────────────┐
│  Node 后端实例 1  │        │  Node 后端实例 N  │
│  ┌──────────────┐│        │  ┌──────────────┐│
│  │ API Gateway  ││        │  │ API Gateway  ││
│  │  (Fastify)   ││        │  │  (Fastify)   ││
│  └──────┬───────┘│        │  └──────┬───────┘│
│  ┌──────┴───────┐│        │  ┌──────┴───────┐│
│  │UserService   ││        │  │UserService   ││
│  │RadioService  ││        │  │RadioService  ││
│  │AgentManager  ││        │  │AgentManager  ││
│  └──────────────┘│        │  └──────────────┘│
└──────────┬────────┘        └──────────┬────────┘
           │                            │
           └────────────┬───────────────┘
                        ↓
           ┌────────────────────────┐
           │   Redis (共享层)        │
           │  - Session 存储         │
           │  - Socket.IO adapter   │
           │  - TTS 音频缓存         │
           │  - BullMQ 任务队列      │
           └────────────┬────────────┘
                        │
                        ↓
           ┌────────────────────────┐
           │  PostgreSQL (主库)     │
           │  - users               │
           │  - netease_auth        │
           │  - taste_profiles      │
           │  - play_history        │
           │  - sessions            │
           └────────────────────────┘
```

### 3.3 Agent 架构

```
RadioService (用户会话管理)
    ↓
AgentManager (实例池)
    ↓ 每用户一个 Agent
┌───────────────────────────────────┐
│      Pi Agent Instance            │
│                                   │
│  System Prompt:                   │
│    - DJ 人格定义                  │
│    - 用户品味画像 (动态加载)      │
│    - 情境信息 (时间/天气)         │
│                                   │
│  Agent Loop:                      │
│    - 接收输入 (用户/定时触发)     │
│    - 推理决策                     │
│    - 调用 Skills                  │
│    - 返回结果                     │
└───────────┬───────────────────────┘
            │
            ↓
    ┌───────────────────┐
    │   Skills (工具层)  │
    ├───────────────────┤
    │ [netease]         │
    │  - login_qr       │
    │  - search         │
    │  - get_song_url   │
    │  - get_playlists  │
    │  - get_history    │
    │                   │
    │ [voice]           │
    │  - speak_tts      │
    │  - generate_intro │
    │                   │
    │ [context]         │
    │  - get_weather    │
    │  - get_location   │
    │  - get_time_info  │
    │                   │
    │ [taste]           │
    │  - distill_profile│
    │  - load_profile   │
    │  - update_prefs   │
    └───────────────────┘
```

### 3.4 多租户隔离设计

**RadioSession 对象** (每个在线用户一个实例):
```typescript
class RadioSession {
  userId: string;
  agent: PiAgentInstance;
  neteaseAuth: {cookie: string, uid: string};
  tasteProfile: TasteProfile;
  playQueue: Song[];
  currentSong: Song | null;
  wsConnection: SocketIO.Socket;
  lastActiveAt: number;
  context: {
    location: string;
    weather: WeatherInfo;
    timeZone: string;
  };
}
```

**AgentManager** (管理所有 Agent 实例):
```typescript
class AgentManager {
  private sessions: Map<userId, RadioSession>;
  
  getOrCreateSession(userId: string): RadioSession {
    // 创建或获取用户的 session
    // 懒加载 agent 和品味画像
  }
  
  cleanupIdleSessions() {
    // 定时清理闲置30分钟的 session
    // 优雅关闭 agent，保存状态
  }
}
```

---

## 4. 数据库设计

### 4.1 Schema 定义

```sql
-- 用户表
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  avatar_url TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 网易云认证表
CREATE TABLE netease_auth (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  netease_uid VARCHAR(50),
  cookie TEXT NOT NULL,
  expires_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 品味画像表
CREATE TABLE taste_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  profile JSONB NOT NULL,
  -- profile 结构:
  -- {
  --   "genres": ["rock", "folk", "jazz"],
  --   "artists": ["Pink Floyd", "Bob Dylan", ...],
  --   "eras": ["1970s", "1980s"],
  --   "moods": {
  --     "rainy": ["Radiohead", "Bon Iver"],
  --     "night": ["Pink Floyd", "Massive Attack"]
  --   },
  --   "language_pref": ["en", "zh"],
  --   "summary": "喜欢70-90年代的英美摇滚和民谣..."
  -- }
  last_distilled_at TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW()
);

-- 播放历史表
CREATE TABLE play_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  song_id VARCHAR(50) NOT NULL,
  song_name VARCHAR(255) NOT NULL,
  artist VARCHAR(255),
  album VARCHAR(255),
  played_at TIMESTAMP DEFAULT NOW(),
  context JSONB,
  -- context 结构:
  -- {
  --   "weather": "小雨",
  --   "temperature": 12,
  --   "time_of_day": "night",
  --   "user_requested": false
  -- }
  INDEX idx_user_played (user_id, played_at DESC)
);

-- 会话表
CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  started_at TIMESTAMP DEFAULT NOW(),
  ended_at TIMESTAMP,
  duration_seconds INT,
  INDEX idx_user_sessions (user_id, started_at DESC)
);
```

### 4.2 Prisma Schema

```prisma
model User {
  id            String         @id @default(uuid())
  username      String         @unique
  email         String         @unique
  passwordHash  String         @map("password_hash")
  avatarUrl     String?        @map("avatar_url")
  createdAt     DateTime       @default(now()) @map("created_at")
  updatedAt     DateTime       @updatedAt @map("updated_at")
  
  neteaseAuth   NeteaseAuth?
  tasteProfile  TasteProfile?
  playHistory   PlayHistory[]
  sessions      Session[]
  
  @@map("users")
}

model NeteaseAuth {
  userId      String    @id @map("user_id")
  neteaseUid  String?   @map("netease_uid")
  cookie      String
  expiresAt   DateTime? @map("expires_at")
  createdAt   DateTime  @default(now()) @map("created_at")
  updatedAt   DateTime  @updatedAt @map("updated_at")
  
  user        User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  
  @@map("netease_auth")
}

model TasteProfile {
  userId          String   @id @map("user_id")
  profile         Json
  lastDistilledAt DateTime @default(now()) @map("last_distilled_at")
  createdAt       DateTime @default(now()) @map("created_at")
  
  user            User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  
  @@map("taste_profiles")
}

model PlayHistory {
  id        String   @id @default(uuid())
  userId    String   @map("user_id")
  songId    String   @map("song_id")
  songName  String   @map("song_name")
  artist    String?
  album     String?
  playedAt  DateTime @default(now()) @map("played_at")
  context   Json?
  
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  
  @@index([userId, playedAt(sort: Desc)])
  @@map("play_history")
}

model Session {
  id              String    @id @default(uuid())
  userId          String    @map("user_id")
  startedAt       DateTime  @default(now()) @map("started_at")
  endedAt         DateTime? @map("ended_at")
  durationSeconds Int?      @map("duration_seconds")
  
  user            User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  
  @@index([userId, startedAt(sort: Desc)])
  @@map("sessions")
}
```

---

## 5. 核心流程设计

### 5.1 用户注册与网易云绑定

```
[前端] 用户访问 /register
  ↓ 填写邮箱/密码
[后端] POST /api/auth/register
  ↓ 创建 User 记录
  ↓ 返回 JWT token (httpOnly cookie)
  ↓
[前端] 跳转到 /bind-netease
  ↓ 请求二维码
[后端] GET /api/netease/qr
  ↓ 调用 NeteaseCloudMusicApi 生成二维码
  ↓ 返回 {qrUrl, qrKey}
  ↓
[前端] 显示二维码，轮询检查状态
  ↓ 每2秒: GET /api/netease/qr/check?key={qrKey}
[后端] 检查扫码状态
  ↓ 状态变为 'success'
  ↓ 获取 cookie，存入 netease_auth 表
  ↓ 触发后台任务: 品味蒸馏
  ↓
[后端] 品味蒸馏任务启动
  ↓ 拉取歌单 + 播放历史
  ↓ 调用 LLM 生成品味画像
  ↓ 存入 taste_profiles 表
  ↓ WebSocket 推送: {type: 'distill_complete'}
  ↓
[前端] 跳转到主界面
  ↓ 建立 WebSocket 连接
[后端] 创建 RadioSession
  ↓ 加载用户 agent
  ↓ DJ 开场白
```

### 5.2 品味蒸馏流程

**触发时机**:
- 首次绑定网易云账号
- 用户手动点击"刷新品味"按钮
- 定时任务: 每周自动刷新一次

**执行流程**:

```
1. 数据采集
   ↓ netease.get_playlists(userId) → 所有歌单
   ↓ netease.get_history(userId, limit=500) → 最近播放
   ↓ 整理成结构化数据

2. LLM 推理
   ↓ 构造提示词:
   """
   你是音乐品味分析师。根据用户的歌单和播放历史，生成品味画像。
   
   输出 JSON 格式:
   {
     "genres": [按偏好排序的风格, top10],
     "artists": [最喜欢的艺术家, top20],
     "eras": [偏好年代],
     "moods": {
       "rainy": [适合下雨天的艺术家/风格],
       "night": [适合夜晚的],
       "morning": [适合早晨的],
       ...
     },
     "language_pref": [语言偏好, 如 "en", "zh", "ja"],
     "summary": "一段150-200字的品味总结，用于DJ参考"
   }
   
   用户数据:
   <playlists>{JSON数据}</playlists>
   <recent_plays>{JSON数据}</recent_plays>
   """
   
   ↓ 调用 Pi Agent 的 taste.distill 工具
   ↓ Agent 返回结构化 JSON

3. 存储与通知
   ↓ 存入 taste_profiles 表
   ↓ WebSocket 推送: {type: 'distill_complete', profile}
   ↓ 前端更新侧边栏显示
```

**增量更新策略**:
- 每次播放后增量更新 `moods` 字段
- 轻量级推理: "根据新播放的歌曲，微调场景偏好"
- 不重新分析全部歌单，节省 token

### 5.3 自主 DJ 循环

**Agent Loop 伪代码**:

```typescript
async function djLoop(session: RadioSession) {
  while (session.isActive) {
    const status = await getPlaybackStatus(session.userId);
    
    // 当前歌曲播放到 85% 时，准备下一首
    if (status.progress > 0.85 && !status.nextPrepared) {
      // 1. 收集情境
      const context = {
        time: getCurrentTime(session.context.timeZone),
        weather: session.context.weather,
        taste: session.tasteProfile,
        recentPlays: await getRecentPlays(session.userId, 5),
        currentSong: status.currentSong
      };
      
      // 2. Agent 推理
      const decision = await session.agent.think({
        prompt: `
          现在是${context.time.formatted}，${context.weather.description}。
          用户品味: ${context.taste.summary}
          刚播放了: ${context.currentSong.name} - ${context.currentSong.artist}
          
          请选择下一首歌，并准备一段20-30秒的自然串场词。
          要求: 串场词要简短、自然、不刻意，像朋友聊天一样。
        `,
        tools: ['netease.search', 'netease.recommend']
      });
      
      // 3. 生成 TTS
      const ttsAudio = await generateTTS(decision.intro, {
        voice: 'mimo_default',
        speed: 1.0
      });
      
      // 4. 推送给前端
      session.wsConnection.emit('dj_intro', {
        text: decision.intro,
        audioUrl: ttsAudio.url,
        duration: ttsAudio.duration
      });
      
      // 5. 等待 TTS 播放完成
      await sleep(ttsAudio.duration * 1000);
      
      // 6. 推送下一首歌
      const songUrl = await netease.getSongUrl(decision.nextSong.id);
      session.wsConnection.emit('play_next', {
        song: decision.nextSong,
        url: songUrl
      });
      
      // 7. 记录播放历史
      await recordPlayHistory(session.userId, decision.nextSong, context);
      
      status.nextPrepared = true;
    }
    
    // 每 10 秒检查一次
    await sleep(10000);
  }
}
```

### 5.4 用户点歌流程

```
[前端] 用户输入: "放点 Pink Floyd"
  ↓ WebSocket emit: {type: 'user_request', text: '放点 Pink Floyd'}
  ↓
[后端] RadioService 接收消息
  ↓ 找到用户的 RadioSession
  ↓ 调用 session.agent.think({
      prompt: `
        用户说: "放点 Pink Floyd"
        用户品味: ${tasteProfile.summary}
        当前情境: ${context}
        
        理解用户意图，选择合适的歌曲并自然回应。
      `,
      tools: ['netease.search']
    })
  ↓
  ↓ Agent 推理:
  ↓   意图识别: "用户想听 Pink Floyd 乐队的歌"
  ↓   调用 netease.search('Pink Floyd')
  ↓   结合品味画像，选择一首 (如 Wish You Were Here)
  ↓   生成回应: "好的，给你放 Pink Floyd 的 Wish You Were Here"
  ↓
  ↓ 生成 TTS
  ↓ emit: {type: 'dj_response', text: ..., audioUrl: ...}
  ↓
[前端] 收到 dj_response
  ↓ 播放 TTS 音频
  ↓ 同时: Web Audio API 降低当前音乐音量到 30%
  ↓ TTS 播完后: 恢复音量到 100%
  ↓
[后端] TTS 播完后
  ↓ emit: {type: 'play_song', song: {...}, url: ...}
  ↓
[前端] 切换歌曲
  ↓ 淡出当前歌 (500ms)
  ↓ 播放新歌
  ↓ emit: {type: 'playback_status', playing: true, ...}
```

---

## 6. WebSocket 通信协议

### 6.1 客户端 → 服务端

```typescript
// 用户点歌请求
{
  type: 'user_request',
  text: string,
  timestamp: number
}

// 播放状态上报
{
  type: 'playback_status',
  playing: boolean,
  progress: number,        // 0-1
  currentSongId: string,
  volume: number,          // 0-1
  timestamp: number
}

// 心跳保活
{
  type: 'ping',
  timestamp: number
}

// 快捷指令
{
  type: 'quick_action',
  action: 'random' | 'skip' | 'quiet' | 'favorite'
}
```

### 6.2 服务端 → 客户端

```typescript
// DJ 说话
{
  type: 'dj_speak',
  text: string,
  audioUrl: string,
  duration: number         // 秒
}

// 播放歌曲
{
  type: 'play_song',
  song: {
    id: string,
    name: string,
    artist: string,
    album: string,
    coverUrl: string,
    url: string,
    duration: number
  }
}

// 品味蒸馏进度
{
  type: 'distill_progress',
  progress: number,        // 0-1
  message: string
}

// 品味蒸馏完成
{
  type: 'distill_complete',
  profile: TasteProfile
}

// 情境更新
{
  type: 'context_update',
  context: {
    location: string,
    weather: string,
    temperature: number,
    time: string,
    dayOfWeek: string
  }
}

// 认证过期
{
  type: 'auth_expired',
  message: string
}

// 心跳响应
{
  type: 'pong',
  timestamp: number
}
```

---

## 7. 错误处理与容错设计

### 7.1 网易云认证过期

**检测**: 后端调用网易云API返回 401

**处理**:
```
1. WebSocket 推送: {type: 'auth_expired'}
2. 前端显示温和提示: "需要重新登录网易云哦 🎵"
3. 显示新二维码
4. 重新扫码后自动恢复播放
5. 保留当前播放队列和状态
```

### 7.2 歌曲获取失败

**原因**: 版权限制、地区限制、VIP歌曲

**处理**:
```
1. Agent 捕获 netease.get_song_url 异常
2. 自动选择替代歌曲:
   - 同艺术家的其他歌曲
   - 相似风格的歌曲
3. DJ 说: "这首歌暂时放不了，给你换一首..."
4. 记录失败歌曲ID到黑名单 (Redis)
5. 后续推荐时自动过滤
```

### 7.3 TTS 服务异常

**检测**: MiMo API 超时或返回错误

**处理**:
```
1. 降级模式: DJ 不说话，直接播歌
2. 前端显示文字气泡: "[DJ想说但没声音] 接下来这首..."
3. 后台自动重试 3 次 (指数退避)
4. 成功后恢复语音模式
5. 如果持续失败，记录告警
```

### 7.4 LLM 推理超时

**场景**: 高峰期API慢、复杂推理任务

**处理**:
```
1. 设置 15 秒超时
2. 前端显示加载动画: "DJ正在想..." (带旋转图标)
3. 超时后 fallback:
   - 从品味画像的推荐列表随机选一首
   - 使用模板化串场词: "接下来这首你应该会喜欢"
4. 记录超时事件到日志
5. 如果频繁超时，触发告警
```

### 7.5 前端断线重连

**检测**: WebSocket 断开事件

**处理**:
```
1. 自动重连 (指数退避): 1s, 2s, 4s, 8s, 16s
2. 重连时显示: "正在重新连接..." (不打断播放)
3. 重连成功后:
   - 发送当前播放状态同步
   - 拉取未读的 DJ 消息
   - 恢复正常
4. 最多重试 5 次
5. 失败后提示: "连接断开，请刷新页面"
```

---

## 8. 性能优化策略

### 8.1 Agent 实例池管理

**策略**:
```typescript
class AgentPool {
  private pool: Map<userId, {
    agent: PiAgent,
    lastActive: number,
    memoryUsage: number
  }> = new Map();
  
  // 获取或创建 agent
  async getAgent(userId: string): Promise<PiAgent> {
    if (this.pool.has(userId)) {
      const item = this.pool.get(userId);
      item.lastActive = Date.now();
      return item.agent;
    }
    
    // 创建新 agent
    const agent = await this.createAgent(userId);
    this.pool.set(userId, {
      agent,
      lastActive: Date.now(),
      memoryUsage: 0
    });
    
    return agent;
  }
  
  // 定时清理闲置 agent (每 5 分钟)
  startCleanup() {
    setInterval(() => {
      const now = Date.now();
      const IDLE_TIMEOUT = 30 * 60 * 1000; // 30分钟
      
      for (const [userId, item] of this.pool) {
        if (now - item.lastActive > IDLE_TIMEOUT) {
          item.agent.destroy();
          this.pool.delete(userId);
          logger.info(`♻️ 回收用户 ${userId} 的 agent`);
        }
      }
    }, 5 * 60 * 1000);
  }
}
```

**指标**:
- 单个 agent 内存占用: ~50-100MB
- 服务器 4GB RAM 可支持: ~40 并发用户
- 闲置超过 30 分钟自动回收

### 8.2 TTS 音频缓存

**策略**:
```typescript
// Redis 缓存常见短语的 TTS 音频
const COMMON_PHRASES = [
  "好的",
  "换一首",
  "接下来这首是",
  "稍等一下",
  "这首歌你应该会喜欢"
];

async function getTTS(text: string, voice: string): Promise<string> {
  const cacheKey = `tts:${hash(text + voice)}`;
  
  // 先查缓存
  const cached = await redis.get(cacheKey);
  if (cached) return cached;
  
  // 生成新的
  const audioUrl = await mimoTTS.synthesize(text, voice);
  
  // 缓存 7 天
  await redis.setex(cacheKey, 7 * 24 * 3600, audioUrl);
  
  return audioUrl;
}
```

**预期收益**:
- 常见短语命中率: ~40%
- TTS API 调用减少 40%
- 响应延迟降低: 2s → 50ms

### 8.3 品味画像增量更新

**完全重新蒸馏**: 每周一次 (深夜定时任务)
- 拉取全部歌单 + 历史
- LLM 完整推理
- 耗时: 30-60秒
- Token消耗: 5000-10000

**增量更新**: 每次播放后
- 只分析最新播放的 3-5 首歌
- 轻量级推理: "微调场景偏好"
- 耗时: 3-5秒
- Token消耗: 500-1000

```typescript
async function incrementalUpdate(userId: string, newSongs: Song[]) {
  const profile = await loadTasteProfile(userId);
  
  const prompt = `
    用户品味画像: ${JSON.stringify(profile)}
    最新播放: ${JSON.stringify(newSongs)}
    
    根据新播放的歌曲，微调 moods 字段。
    只返回更新后的 moods 字段 JSON。
  `;
  
  const updatedMoods = await agent.think(prompt);
  
  await updateTasteProfile(userId, {
    ...profile,
    moods: updatedMoods
  });
}
```

### 8.4 前端性能优化

**音频频谱可视化**:
```typescript
// 使用 OffscreenCanvas 在 Worker 线程渲染
const worker = new Worker('spectrum-worker.js');
worker.postMessage({audioData: analyser.getFrequencyData()});

// 不阻塞主线程 UI
```

**大背景渐变**:
```css
/* 用 CSS 而非 Canvas，GPU 加速 */
background: linear-gradient(45deg, ...);
background-size: 400% 400%;
animation: gradient-flow 300s ease infinite;
will-change: background-position;
```

**专辑封面懒加载**:
```typescript
<img 
  src={coverUrl} 
  loading="lazy"
  decoding="async"
/>
```

**WebSocket 消息批量处理**:
```typescript
// 防止频繁更新导致卡顿
const messageBatch = [];
let rafId = null;

socket.on('message', (msg) => {
  messageBatch.push(msg);
  
  if (!rafId) {
    rafId = requestAnimationFrame(() => {
      processBatch(messageBatch);
      messageBatch.length = 0;
      rafId = null;
    });
  }
});
```

### 8.5 数据库查询优化

**索引**:
```sql
-- 播放历史按用户+时间查询
CREATE INDEX idx_user_played ON play_history(user_id, played_at DESC);

-- 会话记录按用户+时间查询
CREATE INDEX idx_user_sessions ON sessions(user_id, started_at DESC);
```

**查询优化**:
```typescript
// 拉取播放历史时限制数量
const recentPlays = await prisma.playHistory.findMany({
  where: { userId },
  orderBy: { playedAt: 'desc' },
  take: 50,  // 只取最近 50 首
  select: {
    songId: true,
    songName: true,
    artist: true,
    playedAt: true
  }
});
```

**连接池配置**:
```typescript
// Prisma 连接池
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
  pool_timeout = 20
  connection_limit = 20
}
```

---

## 9. 部署方案

### 9.1 Docker Compose 配置

```yaml
version: '3.8'

services:
  # 前端静态文件服务
  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./frontend/dist:/usr/share/nginx/html
      - ./nginx.conf:/etc/nginx/nginx.conf
      - ./ssl:/etc/nginx/ssl
    depends_on:
      - backend
    restart: unless-stopped

  # 后端服务 (可扩展多实例)
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    environment:
      - NODE_ENV=production
      - DATABASE_URL=postgresql://freqradio:${DB_PASSWORD}@postgres:5432/freqradio
      - REDIS_URL=redis://redis:6379
      - MIMO_API_KEY=${MIMO_API_KEY}
      - ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY}
      - OPENAI_API_KEY=${OPENAI_API_KEY}
      - JWT_SECRET=${JWT_SECRET}
    depends_on:
      - postgres
      - redis
    deploy:
      replicas: 2
      resources:
        limits:
          cpus: '2'
          memory: 4G
    restart: unless-stopped

  # PostgreSQL 数据库
  postgres:
    image: postgres:16-alpine
    volumes:
      - pgdata:/var/lib/postgresql/data
    environment:
      - POSTGRES_DB=freqradio
      - POSTGRES_USER=freqradio
      - POSTGRES_PASSWORD=${DB_PASSWORD}
    restart: unless-stopped

  # Redis 缓存与队列
  redis:
    image: redis:7-alpine
    volumes:
      - redisdata:/data
    command: redis-server --appendonly yes
    restart: unless-stopped

  # NeteaseCloudMusicApi 服务
  netease-api:
    build:
      context: ./services/netease-api
      dockerfile: Dockerfile
    ports:
      - "3001:3000"
    restart: unless-stopped

volumes:
  pgdata:
  redisdata:
```

### 9.2 Nginx 配置

```nginx
upstream backend {
    least_conn;
    server backend:3000;
}

server {
    listen 80;
    server_name freqradio.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name freqradio.example.com;

    ssl_certificate /etc/nginx/ssl/cert.pem;
    ssl_certificate_key /etc/nginx/ssl/key.pem;

    # 静态文件
    location / {
        root /usr/share/nginx/html;
        try_files $uri $uri/ /index.html;
        
        # 缓存策略
        location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2)$ {
            expires 1y;
            add_header Cache-Control "public, immutable";
        }
    }

    # API 代理
    location /api {
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # WebSocket 代理
    location /socket.io {
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        
        # WebSocket 超时
        proxy_connect_timeout 7d;
        proxy_send_timeout 7d;
        proxy_read_timeout 7d;
    }
}
```

### 9.3 环境变量配置

```bash
# .env.production
NODE_ENV=production

# 数据库
DATABASE_URL=postgresql://freqradio:xxx@postgres:5432/freqradio
DB_PASSWORD=xxx

# Redis
REDIS_URL=redis://redis:6379

# LLM API Keys
ANTHROPIC_API_KEY=sk-ant-xxx
OPENAI_API_KEY=sk-xxx

# TTS API
MIMO_API_KEY=xxx

# JWT
JWT_SECRET=xxx

# 外部服务
WEATHER_API_URL=https://api.open-meteo.com
IP_API_URL=http://ip-api.com/json

# 应用配置
PORT=3000
HOST=0.0.0.0
CORS_ORIGIN=https://freqradio.example.com
```

---

## 10. 测试策略

### 10.1 单元测试

**Skills 测试**:
```typescript
import { describe, test, expect } from 'vitest';
import { NeteaseSkill } from './skills/netease';

describe('NetEase Skill', () => {
  test('搜索歌曲返回结构化结果', async () => {
    const netease = new NeteaseSkill(mockAuth);
    const result = await netease.search('Pink Floyd');
    
    expect(result).toHaveProperty('songs');
    expect(result.songs.length).toBeGreaterThan(0);
    expect(result.songs[0]).toMatchObject({
      id: expect.any(String),
      name: expect.any(String),
      artist: expect.any(String)
    });
  });

  test('获取歌曲URL处理版权限制', async () => {
    const netease = new NeteaseSkill(mockAuth);
    
    // Mock 版权受限歌曲
    await expect(netease.getSongUrl('restricted-id'))
      .rejects.toThrow('版权限制');
  });
});

describe('Voice Skill', () => {
  test('TTS 生成返回音频URL', async () => {
    const voice = new VoiceSkill(mockConfig);
    const result = await voice.speakTTS('你好，这是测试');
    
    expect(result).toMatchObject({
      audioUrl: expect.stringContaining('https://'),
      duration: expect.any(Number)
    });
  });
});
```

**Agent 推理测试** (Mock LLM):
```typescript
describe('DJ Agent', () => {
  test('理解用户点歌意图', async () => {
    const agent = createMockAgent();
    const response = await agent.handleUserRequest('放点 Pink Floyd');
    
    expect(response.intent).toBe('play_artist');
    expect(response.artist).toBe('Pink Floyd');
  });

  test('根据天气调整推荐', async () => {
    const agent = createMockAgent();
    const context = { weather: '小雨', temperature: 12 };
    
    const decision = await agent.selectNextSong(context);
    
    // 应该推荐适合雨天的歌曲
    expect(decision.mood).toContain('rainy');
  });
});
```

### 10.2 集成测试

**端到端用户流程**:
```typescript
import { describe, test, beforeAll, afterAll } from 'vitest';
import { io } from 'socket.io-client';

describe('点歌流程', () => {
  let socket;
  let userId;

  beforeAll(async () => {
    // 创建测试用户并登录
    const res = await fetch('http://localhost:3000/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'test@example.com',
        password: 'test123'
      })
    });
    
    userId = res.data.userId;
    
    // 建立 WebSocket 连接
    socket = io('http://localhost:3000', {
      auth: { token: res.data.token }
    });
    
    await waitForConnection(socket);
  });

  test('用户输入 → Agent推理 → 播放歌曲', async () => {
    // 发送点歌请求
    socket.emit('user_request', { text: '放点摇滚' });
    
    // 等待 DJ 回应
    const djResponse = await waitForMessage(socket, 'dj_speak');
    expect(djResponse.text).toContain('摇滚');
    
    // 等待播放歌曲
    const playSong = await waitForMessage(socket, 'play_song');
    expect(playSong.song.genre).toContain('摇滚');
  });

  afterAll(() => {
    socket.disconnect();
  });
});
```

**数据库集成测试**:
```typescript
describe('品味画像存储', () => {
  test('蒸馏后正确存储到数据库', async () => {
    const userId = 'test-user-id';
    const profile = {
      genres: ['rock', 'folk'],
      artists: ['Pink Floyd', 'Bob Dylan'],
      summary: '喜欢70年代摇滚'
    };
    
    await saveTasteProfile(userId, profile);
    
    const loaded = await loadTasteProfile(userId);
    expect(loaded).toEqual(profile);
  });
});
```

### 10.3 性能测试

**负载测试** (Artillery):
```yaml
# load-test.yml
config:
  target: 'https://freqradio.example.com'
  phases:
    - duration: 60
      arrivalRate: 10
      name: "热身"
    - duration: 300
      arrivalRate: 50
      name: "正常负载"
    - duration: 120
      arrivalRate: 100
      name: "峰值负载"
  
scenarios:
  - name: "用户点歌流程"
    engine: socketio
    flow:
      - emit:
          channel: "user_request"
          data:
            text: "放点摇滚"
      - think: 2
      - emit:
          channel: "playback_status"
          data:
            playing: true
            progress: 0.5

```

**性能指标**:
```bash
# 运行负载测试
artillery run load-test.yml

# 关键指标:
# - Agent 响应时间: p50 < 1s, p95 < 3s
# - WebSocket 延迟: p95 < 200ms
# - 数据库查询: p95 < 50ms
# - TTS 生成: p95 < 2s
# - 并发用户: 支持 100+ 同时在线
```

### 10.4 前端测试

**组件测试** (Vitest + Testing Library):
```typescript
import { render, screen, fireEvent } from '@testing-library/react';
import { PlayerCard } from './PlayerCard';

describe('PlayerCard 组件', () => {
  test('显示专辑封面和歌曲信息', () => {
    const song = {
      name: 'Wish You Were Here',
      artist: 'Pink Floyd',
      coverUrl: 'https://...'
    };
    
    render(<PlayerCard song={song} />);
    
    expect(screen.getByText('Wish You Were Here')).toBeInTheDocument();
    expect(screen.getByText('Pink Floyd')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAttribute('src', song.coverUrl);
  });

  test('点击播放按钮触发回调', () => {
    const onPlay = vi.fn();
    render(<PlayerCard onPlay={onPlay} />);
    
    fireEvent.click(screen.getByRole('button', { name: /play/i }));
    expect(onPlay).toHaveBeenCalled();
  });
});
```

**E2E 测试** (Playwright):
```typescript
import { test, expect } from '@playwright/test';

test('完整点歌流程', async ({ page }) => {
  // 登录
  await page.goto('https://freqradio.example.com');
  await page.click('text=登录');
  await page.fill('input[type="email"]', 'test@example.com');
  await page.fill('input[type="password"]', 'test123');
  await page.click('button:has-text("登录")');
  
  // 等待主界面加载
  await expect(page.locator('.player-card')).toBeVisible();
  
  // 输入点歌请求
  await page.fill('input[placeholder*="告诉DJ"]', '放点 Pink Floyd');
  await page.press('input[placeholder*="告诉DJ"]', 'Enter');
  
  // 等待 DJ 回应
  await expect(page.locator('.dj-message')).toContainText('Pink Floyd', {
    timeout: 10000
  });
  
  // 等待歌曲开始播放
  await expect(page.locator('.album-cover')).toHaveAttribute('src', /.+/, {
    timeout: 10000
  });
});
```

---

## 11. 监控与日志

### 11.1 日志记录

**结构化日志** (Pino):
```typescript
import pino from 'pino';

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  transport: {
    target: 'pino-pretty',
    options: { colorize: true }
  }
});

// Agent 推理日志
logger.info({
  userId,
  intent: 'select_next_song',
  context: { weather: '小雨', time: '22:14' },
  decision: { songId: '12345', intro: '...' },
  latency: 1.5
}, 'Agent 完成推理');

// 错误日志
logger.error({
  userId,
  error: err.message,
  stack: err.stack,
  songId: '12345'
}, 'TTS 生成失败');
```

### 11.2 性能监控

**关键指标**:
```typescript
// Prometheus 指标
import { Registry, Counter, Histogram } from 'prom-client';

const registry = new Registry();

// Agent 推理延迟
const agentLatency = new Histogram({
  name: 'agent_inference_duration_seconds',
  help: 'Agent 推理耗时',
  labelNames: ['user_id', 'intent'],
  buckets: [0.1, 0.5, 1, 2, 5, 10]
});

// TTS 生成计数
const ttsCounter = new Counter({
  name: 'tts_requests_total',
  help: 'TTS 请求总数',
  labelNames: ['status']
});

// 使用
agentLatency.labels(userId, 'select_song').observe(latency);
ttsCounter.labels('success').inc();
```

### 11.3 告警规则

**关键告警**:
```yaml
# Prometheus 告警规则
groups:
  - name: freqradio
    rules:
      # Agent 推理延迟过高
      - alert: AgentLatencyHigh
        expr: histogram_quantile(0.95, agent_inference_duration_seconds) > 5
        for: 5m
        annotations:
          summary: "Agent 推理 p95 延迟超过 5 秒"
      
      # TTS 失败率过高
      - alert: TTSFailureRateHigh
        expr: rate(tts_requests_total{status="error"}[5m]) > 0.1
        for: 5m
        annotations:
          summary: "TTS 失败率超过 10%"
      
      # 数据库连接池耗尽
      - alert: DatabasePoolExhausted
        expr: pg_stat_activity_count > 18
        for: 2m
        annotations:
          summary: "PostgreSQL 连接池接近上限"
```

---

## 12. 安全设计

### 12.1 认证与授权

**JWT Token**:
```typescript
// 登录时生成
const token = jwt.sign(
  { userId, email },
  process.env.JWT_SECRET,
  { expiresIn: '7d' }
);

// 存储在 httpOnly cookie (防止 XSS)
res.cookie('auth_token', token, {
  httpOnly: true,
  secure: true,  // HTTPS only
  sameSite: 'strict',
  maxAge: 7 * 24 * 60 * 60 * 1000
});
```

**WebSocket 认证**:
```typescript
io.use(async (socket, next) => {
  const token = socket.handshake.auth.token;
  
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    socket.userId = decoded.userId;
    next();
  } catch (err) {
    next(new Error('认证失败'));
  }
});
```

### 12.2 数据保护

**敏感数据加密**:
```typescript
import crypto from 'crypto';

// 加密网易云 cookie
function encryptCookie(cookie: string): string {
  const cipher = crypto.createCipheriv(
    'aes-256-gcm',
    Buffer.from(process.env.ENCRYPTION_KEY, 'hex'),
    iv
  );
  
  return cipher.update(cookie, 'utf8', 'hex') + cipher.final('hex');
}
```

**SQL 注入防护**:
```typescript
// Prisma ORM 自动参数化查询
const user = await prisma.user.findUnique({
  where: { email }  // 自动转义
});
```

### 12.3 速率限制

**API 限流**:
```typescript
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,  // 15 分钟
  max: 100,  // 最多 100 次请求
  message: '请求过于频繁，请稍后再试'
});

app.use('/api/', limiter);
```

**用户级别限流**:
```typescript
// 防止单用户刷 LLM API
const userLimiter = new Map<userId, {count: number, resetAt: number}>();

async function checkUserLimit(userId: string) {
  const limit = userLimiter.get(userId);
  const now = Date.now();
  
  if (limit && now < limit.resetAt) {
    if (limit.count >= 50) {  // 每小时最多 50 次推理
      throw new Error('请求过于频繁');
    }
    limit.count++;
  } else {
    userLimiter.set(userId, {
      count: 1,
      resetAt: now + 3600 * 1000
    });
  }
}
```

---

## 13. 未来扩展方向

### 13.1 短期优化 (v1.1 - v1.3)

1. **语音输入** - 增加 ASR (如 Whisper API)，支持说话点歌
2. **歌词显示** - 同步滚动歌词，增强沉浸感
3. **每日推荐** - 早晨推送定制歌单
4. **分享功能** - 生成分享卡片，展示今日听歌统计
5. **黑胶模式** - 更复古的UI皮肤选项

### 13.2 中期功能 (v2.0)

1. **多DJ人格** - 用户可选择不同风格的DJ (热情/冷静/幽默)
2. **协同收听** - 好友一起听，DJ考虑双方品味
3. **心情日记** - 记录听歌时的情绪，反哺推荐
4. **播客支持** - DJ 不只放歌，还能播报新闻/讲故事
5. **音乐知识库** - DJ 能讲解音乐历史、艺术家轶事

### 13.3 长期愿景 (v3.0+)

1. **实时电台广播** - 多用户同时收听同一个公共频道
2. **UGC 电台** - 用户可创建自己的电台，分享给他人
3. **AI 歌曲生成** - 结合 Suno/Udio，DJ 现场创作音乐
4. **跨平台** - iOS/Android App，智能音箱集成
5. **商业化** - 音乐人推广、品牌电台、会员订阅

---

## 14. 项目里程碑

### Phase 1: MVP (4-6 周)

**Week 1-2: 基础架构**
- 搭建前后端脚手架
- 数据库设计与迁移
- Docker 开发环境
- 用户注册/登录功能

**Week 3-4: 核心功能**
- 网易云 `ncm-cli` 集成：后端调用本机 CLI，不直接接网易云 API
- NetEase skills 语义层：按官方 `NetEase/skills` 的 CLI/assistant 边界组织能力
- Pi Agent 调度：负责 DJ 决策、串场、选歌节奏，不保存网易云 App ID / Private Key
- 品味蒸馏流程
- WebSocket 通信层

**Week 5-6: UI 与交互**
- 前端界面实现 (2026 霓虹风格)
- Web Audio API 混音控制
- TTS 语音合成集成
- 自主 DJ 循环

**Week 6: 测试与部署**
- 集成测试
- 性能优化
- 云端部署
- Beta 测试

### Phase 2: 优化迭代 (2-3 周)

- 根据用户反馈调整 DJ 人格
- 优化品味蒸馏算法
- 增加错误处理
- 性能监控

### Phase 3: 扩展功能 (持续)

- 按优先级逐步实现 v1.1+ 功能
- 收集用户数据优化推荐
- 商业化探索

---

## 15. 技术风险与应对

### 15.1 LLM API 成本

**风险**: 高并发时 LLM 调用费用可能很高

**应对**:
- 缓存常见推理结果
- 限制用户推理频率
- 对简单场景用规则引擎 fallback
- 监控每用户成本，设置上限

### 15.2 网易云 API 稳定性

**风险**: 非官方 API，可能被封禁或变更

**应对**:
- 准备备用音乐源 (Spotify/Apple Music API)
- 实现适配器模式，快速切换数据源
- 监控 API 可用性，及时告警

### 15.3 Agent 内存占用

**风险**: 大量用户在线时内存可能不足

**应对**:
- 严格的闲置回收机制
- 监控内存使用，动态调整实例数
- 必要时迁移到无状态设计 (Agent 按需创建)

### 15.4 TTS 延迟

**风险**: MiMo API 响应慢影响体验

**应对**:
- 预生成常见短语
- 流式传输 TTS 音频块
- 降级方案: 纯文字显示

---

## 16. 总结

FreqRadio 是一个**智能 AI 电台主播**云端 Web 应用，核心价值在于：

1. **个性化**: 深度理解用户音乐品味
2. **智能化**: 情境感知，自主选歌和串场
3. **自然交互**: 语音+文字，像真实 DJ 一样陪伴
4. **现代美学**: 2026 霓虹温暖风格，流动的视觉体验

**技术栈**: React + Fastify + PostgreSQL + Pi Agent + 网易云 API + MiMo TTS

**架构**: 云端多租户，每用户独立 AI 实例，WebSocket 实时通信

**MVP 时间**: 4-6 周

这份设计文档涵盖了从产品定位、UI 设计、系统架构、数据库、核心流程、错误处理、性能优化到部署和测试的完整方案，可以直接作为开发蓝图。

---

**文档版本**: v1.0  
**最后更新**: 2026-06-18  
**作者**: Claude Code  
**审核状态**: 待用户审核
