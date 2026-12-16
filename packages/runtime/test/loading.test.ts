import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createPlayableLoading } from '../src/shell/create-playable-loading.js';

function createIndicator() {
  const element = {
    remove: vi.fn<() => void>(),
    style: { opacity: '', pointerEvents: '', transition: '' },
  };

  return { element, indicator: element };
}

describe('playable loading screen', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('removes the indicator at readiness with the ready policy', () => {
    const { element, indicator } = createIndicator();
    const controller = createPlayableLoading(indicator, 'ready');

    controller.handleReady();
    controller.loading.dismiss();
    vi.runAllTimers();

    expect(element.remove).toHaveBeenCalledOnce();
    expect(element.style.opacity).toBe('');
  });

  it('keeps a manual screen through readiness until the playable dismisses it', () => {
    const { element, indicator } = createIndicator();
    const controller = createPlayableLoading(indicator, 'manual');

    controller.handleReady();
    vi.runAllTimers();

    expect(element.remove).not.toHaveBeenCalled();

    controller.loading.dismiss();

    expect(element.style.opacity).toBe('0');
    expect(element.style.pointerEvents).toBe('none');
    expect(element.remove).not.toHaveBeenCalled();

    controller.loading.dismiss();
    vi.runAllTimers();

    expect(element.remove).toHaveBeenCalledOnce();
  });

  it('lets the playable dismiss a ready-policy screen before readiness', () => {
    const { element, indicator } = createIndicator();
    const controller = createPlayableLoading(indicator, 'ready');

    controller.loading.dismiss();
    controller.handleReady();
    vi.runAllTimers();

    expect(element.remove).toHaveBeenCalledOnce();
  });

  it('does nothing when the host network owns the loading indicator', () => {
    const controller = createPlayableLoading(undefined, 'manual');

    controller.handleReady();
    controller.loading.dismiss();

    expect(vi.getTimerCount()).toBe(0);
  });
});
