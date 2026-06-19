import type { ContextSnapshot } from '../types/context.js';

type WeatherSnapshot = NonNullable<ContextSnapshot['weather']>;
type WeatherProvider = () => Promise<WeatherSnapshot>;

interface ContextServiceOptions {
  now?: () => Date;
  weather?: WeatherProvider;
}

export class ContextService {
  private cachedWeather?: WeatherSnapshot;

  constructor(private readonly options: ContextServiceOptions = {}) {}

  async getSnapshot(): Promise<ContextSnapshot> {
    const now = this.options.now ? this.options.now() : new Date();
    const weather = await this.getWeather();

    return {
      localTime: now.toISOString(),
      timeOfDay: classifyTimeOfDay(now),
      ...(weather ? { weather } : {}),
    };
  }

  private async getWeather(): Promise<WeatherSnapshot | undefined> {
    if (!this.options.weather) {
      return this.cachedWeather;
    }

    try {
      this.cachedWeather = await this.options.weather();
    } catch {
      return this.cachedWeather;
    }

    return this.cachedWeather;
  }
}

function classifyTimeOfDay(date: Date): ContextSnapshot['timeOfDay'] {
  const hour = date.getUTCHours();

  if (hour >= 5 && hour < 10) return 'morning';
  if (hour >= 10 && hour < 18) return 'day';
  if (hour >= 18 && hour < 22) return 'evening';

  return 'night';
}
