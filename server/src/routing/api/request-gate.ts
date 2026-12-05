export type GateTicket = {
  // Resolves true once the slot is held, false if the ticket was released while queued.
  ready: Promise<boolean>;
  // Idempotent: frees a held slot or leaves the queue.
  release: () => void;
};

// Serializes CPU-bound work so response buffers of queued requests never pile up.
// `acquire` returns undefined once `maxQueued` tickets already wait, so one client cannot grow the line.
export function createRequestGate({ maxQueued = Number.POSITIVE_INFINITY } = {}) {
  let busy = false;
  const queue: Array<() => void> = [];
  const next = () => {
    const grant = queue.shift();
    if (grant) {
      grant();
    } else {
      busy = false;
    }
  };

  return {
    acquire(): GateTicket | undefined {
      if (busy && queue.length >= maxQueued) {
        return undefined;
      }
      let state: 'queued' | 'held' | 'done' = 'queued';
      let settle!: (granted: boolean) => void;
      const ready = new Promise<boolean>((resolve) => (settle = resolve));
      const grant = () => {
        state = 'held';
        settle(true);
      };
      if (busy) {
        queue.push(grant);
      } else {
        busy = true;
        grant();
      }
      return {
        ready,
        release() {
          const previous = state;
          state = 'done';
          if (previous === 'held') {
            next();
          } else if (previous === 'queued') {
            queue.splice(queue.indexOf(grant), 1);
            settle(false);
          }
        },
      };
    },
  };
}
