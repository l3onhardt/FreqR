import { useRadioStore } from '../stores/radioStore';
import { wsUrl } from './apiBase';
import type { ServerRadioEvent, ClientRadioEvent } from './types';

interface RadioWebSocketCallbacks {
  onOpen?: () => void;
  onClose?: () => void;
  onError?: () => void;
}

export class RadioWebSocket {
  private ws: WebSocket | null = null;
  private sessionId: string | null = null;
  private callbacks: RadioWebSocketCallbacks = {};
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private heartbeatInterval: number | null = null;
  private reconnectTimeout: number | null = null;

  /**
   * 建立 WebSocket 连接
   * @param sessionId 电台会话 ID
   */
  connect(sessionId: string, callbacks: RadioWebSocketCallbacks = {}): void {
    this.sessionId = sessionId;
    this.callbacks = callbacks;
    useRadioStore.getState().setConnectionState('connecting');

    this.ws = new WebSocket(wsUrl(`/api/radio/live/${sessionId}`));

    this.ws.onopen = () => {
      console.log('✅ WebSocket connected');
      this.reconnectAttempts = 0;
      this.startHeartbeat();
      useRadioStore.getState().setConnectionState('connected');
      this.callbacks.onOpen?.();
    };

    this.ws.onmessage = (event) => {
      try {
        const message: ServerRadioEvent = JSON.parse(event.data);
        this.handleMessage(message);
      } catch (error) {
        console.error('❌ Failed to parse WebSocket message:', error);
      }
    };

    this.ws.onerror = (error) => {
      console.error('❌ WebSocket error:', error);
      const radioStore = useRadioStore.getState();
      radioStore.setConnectionState('error');
      radioStore.setLastError({
        code: 'websocket_error',
        message: 'WebSocket connection error.',
        recoverable: true,
      });
      this.callbacks.onError?.();
    };

    this.ws.onclose = () => {
      console.log('🔌 WebSocket closed');
      this.stopHeartbeat();
      useRadioStore.getState().setConnectionState(this.sessionId ? 'reconnecting' : 'disconnected');
      this.callbacks.onClose?.();
      this.reconnect();
    };
  }

  /**
   * 处理服务端消息，分发到 radioStore
   * @param message 服务端事件
   */
  private handleMessage(message: ServerRadioEvent): void {
    const radioStore = useRadioStore.getState();

    switch (message.type) {
      case 'session_snapshot':
        radioStore.setSession(message.session);
        break;

      case 'dj_speak':
        radioStore.updateDJMessage(message.text, message.audioUrl, message.source);
        break;

      case 'play_song':
        radioStore.playTrack(message.track);
        radioStore.updateQueue(message.queue);
        break;

      case 'queue_updated':
        radioStore.updateQueue(message.queue);
        break;

      case 'distill_progress':
        console.log(`📊 Distill progress: ${message.progress}% - ${message.message}`);
        break;

      case 'distill_complete':
        console.log('✅ Distill complete:', message.profile);
        break;

      case 'setup_required':
        console.warn(`⚠️ Setup required (${message.reason}): ${message.message}`);
        radioStore.setSetupRequired({
          reason: message.reason,
          message: message.message,
        });
        radioStore.updateDJMessage(message.message);
        break;

      case 'error':
        console.error(`❌ Server error [${message.code}]: ${message.message}`);
        radioStore.setLastError({
          code: message.code,
          message: message.message,
          recoverable: message.recoverable,
        });
        if (!message.recoverable) {
          // TODO: 显示错误提示并可能断开连接
        }
        break;

      case 'pong':
        // 心跳响应，无需处理
        break;

      default:
        console.warn('Unknown message type:', message);
    }
  }

  /**
   * 发送客户端消息
   * @param message 客户端事件
   */
  send(message: ClientRadioEvent): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    } else {
      console.warn('⚠️ WebSocket not connected, message not sent:', message);
    }
  }

  /**
   * 发送用户请求
   * @param text 用户输入的文本
   */
  sendUserRequest(text: string): void {
    this.send({
      type: 'user_request',
      text,
      timestamp: Date.now(),
    });
  }

  /**
   * 发送播放状态
   * @param playing 是否正在播放
   * @param progress 播放进度（秒）
   * @param currentTrackId 当前曲目 ID（可选）
   * @param volume 音量（默认 1）
   */
  sendPlaybackStatus(
    playing: boolean,
    progress: number,
    currentTrackId?: string,
    volume: number = 1
  ): void {
    this.send({
      type: 'playback_status',
      playing,
      progress,
      currentTrackId,
      volume,
      timestamp: Date.now(),
    });
  }

  /**
   * 发送快捷操作
   * @param action 操作类型
   */
  sendQuickAction(action: 'random' | 'skip' | 'quiet' | 'favorite' | 'pause' | 'resume'): void {
    this.send({
      type: 'quick_action',
      action,
      timestamp: Date.now(),
    });
  }

  /**
   * 开始心跳保活
   */
  private startHeartbeat(): void {
    this.stopHeartbeat(); // 确保没有重复的心跳
    this.heartbeatInterval = window.setInterval(() => {
      this.send({
        type: 'ping',
        timestamp: Date.now(),
      });
    }, 30000); // 每 30 秒发送一次心跳
  }

  /**
   * 停止心跳保活
   */
  private stopHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  /**
   * 自动重连（指数退避）
   */
  private reconnect(): void {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }

    if (this.reconnectAttempts < this.maxReconnectAttempts && this.sessionId) {
      const delay = Math.pow(2, this.reconnectAttempts) * 1000; // 1s, 2s, 4s, 8s, 16s
      console.log(`🔄 Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts + 1}/${this.maxReconnectAttempts})...`);

      this.reconnectTimeout = window.setTimeout(() => {
        this.reconnectAttempts++;
        useRadioStore.getState().setConnectionState('reconnecting');
        this.connect(this.sessionId!, this.callbacks);
      }, delay);
    } else if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      const radioStore = useRadioStore.getState();
      radioStore.setConnectionState('disconnected');
      radioStore.setLastError({
        code: 'websocket_reconnect_failed',
        message: 'WebSocket reconnect attempts exhausted.',
        recoverable: true,
      });
      console.error('❌ Max reconnect attempts reached');
      // TODO: 通知用户连接失败
    }
  }

  /**
   * 断开 WebSocket 连接
   */
  disconnect(): void {
    this.stopHeartbeat();

    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }

    this.sessionId = null;
    this.callbacks = {};
    this.reconnectAttempts = 0;

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    useRadioStore.getState().setConnectionState('disconnected');
  }

  /**
   * 获取当前连接状态
   */
  get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /**
   * 获取 WebSocket 状态
   */
  get readyState(): number | null {
    return this.ws?.readyState ?? null;
  }
}

// 导出单例实例
export const radioWS = new RadioWebSocket();
