export interface ContextSnapshot {
  localTime: string;
  timeOfDay: 'morning' | 'day' | 'evening' | 'night';
  weather?: {
    summary: string;
    temperatureC?: number;
  };
}

export interface TtsResult {
  text: string;
  audioUrl?: string;
  durationSeconds?: number;
  mode: 'audio' | 'text_only';
}
