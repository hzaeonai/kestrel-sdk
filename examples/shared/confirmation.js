export const confirmationOptions = { apiBase: '/kestrel', scene: 'confirmation', locale: 'en-US' };
export const loadingConfirmation = { message: 'Loading verification…', busy: false, retry: '' };

export function createConfirmation(show) {
  let pending;
  let disposed = false;
  let finished = false;

  return {
    loaded() {
      if (!disposed && !pending && !finished) {
        show({ message: 'Complete the security check to confirm the action.', busy: false, retry: '' });
      }
    },
    async verified({ ticket }) {
      if (disposed || pending || finished || !ticket) return;

      pending = new AbortController();
      show({ message: 'Confirming action…', busy: true, retry: '' });
      try {
        const response = await fetch('/api/confirmation', {
          method: 'POST',
          headers: { 'X-Kestrel-Ticket': ticket },
          redirect: 'error',
          signal: pending.signal,
        });
        if (!response.ok || (await response.text()).trim() !== 'confirmed') {
          throw new Error('Confirmation rejected');
        }
        if (!disposed) show({ message: 'Action confirmed', busy: false, retry: 'Start over' });
      } catch {
        if (!disposed) show({ message: 'Could not confirm the action. Start a new verification to try again.',
          busy: false, retry: 'Try again' });
      } finally {
        finished = true;
        pending = undefined;
      }
    },
    error({ message }) {
      if (!disposed && !pending && !finished) {
        show({ message: message || 'Verification is unavailable', busy: false, retry: 'Try again' });
      }
    },
    restart() {
      finished = false;
      show(loadingConfirmation);
    },
    dispose() {
      disposed = true;
      pending?.abort();
    },
  };
}
