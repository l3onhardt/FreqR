import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useRadioStore } from '../../stores/radioStore';
import type { Track } from '../../services/types';
import PlayerCard from './PlayerCard';

const track: Track = {
  title: 'Memories',
  artist: 'TRASH',
  album: 'Memories',
  encryptedId: 'encrypted-memories',
  originalId: '1001',
  playable: true,
  source: 'daily',
  url: 'https://music.163.com/#/song?id=1001',
};

describe('PlayerCard controls', () => {
  beforeEach(() => {
    const store = useRadioStore.getState();
    store.setSession(null);
    store.updateDJMessage('');
    store.playTrack(track);
    store.setPlaying(true);
    store.setProgress(0.5);
    store.setConnectionState('connected');
    store.setSetupRequired(null);
    store.setLastError(null);
  });

  it('sends real host playback actions from every visible control', () => {
    const onQuickAction = vi.fn();

    render(<PlayerCard onQuickAction={onQuickAction} />);

    const previous = screen.getByTitle('Previous') as HTMLButtonElement;
    const next = screen.getByTitle('Next') as HTMLButtonElement;
    const volumeDown = screen.getByTitle('Volume down') as HTMLButtonElement;
    const volumeUp = screen.getByTitle('Volume up') as HTMLButtonElement;

    expect(previous.disabled).toBe(false);
    expect(next.disabled).toBe(false);
    expect(volumeDown.disabled).toBe(false);
    expect(volumeUp.disabled).toBe(false);

    fireEvent.click(previous);
    fireEvent.click(next);
    fireEvent.click(volumeDown);
    fireEvent.click(volumeUp);

    expect(onQuickAction).toHaveBeenNthCalledWith(1, 'previous');
    expect(onQuickAction).toHaveBeenNthCalledWith(2, 'skip');
    expect(onQuickAction).toHaveBeenNthCalledWith(3, 'volume_down');
    expect(onQuickAction).toHaveBeenNthCalledWith(4, 'volume_up');
  });

  it('updates the play/pause button immediately instead of waiting for the backend', () => {
    const onQuickAction = vi.fn();

    render(<PlayerCard onQuickAction={onQuickAction} />);

    fireEvent.click(screen.getByTitle('Pause'));

    expect(onQuickAction).toHaveBeenCalledWith('pause');
    expect(useRadioStore.getState().isPlaying).toBe(false);
    expect(screen.getByTitle('Resume')).toBeTruthy();
  });
});
