export const createMemoryCache = ({ maxEntries = 300 } = {}) => {
  const values = new Map();
  const pending = new Map();
  const failures = new Map();

  const touch = (key, entry) => {
    values.delete(key);
    values.set(key, entry);
  };

  const trim = () => {
    while (values.size > maxEntries) {
      const oldest = values.keys().next().value;
      if (oldest === undefined) break;
      values.delete(oldest);
    }

    while (failures.size > maxEntries) {
      const oldest = failures.keys().next().value;
      if (oldest === undefined) break;
      failures.delete(oldest);
    }
  };

  const refresh = (key, loader, ttlMs, staleMs) => {
    const existing = pending.get(key);
    if (existing) return existing;

    const task = Promise.resolve()
      .then(loader)
      .then((data) => {
        failures.delete(key);

        const now = Date.now();

        touch(key, {
          data,
          expiresAt: now + ttlMs,
          staleUntil: now + ttlMs + staleMs,
        });

        trim();
        return data;
      })
      .catch((error) => {
        const cooldownMs =
          error?.status === 429 ? 30_000 : 5_000;

        failures.delete(key);
        failures.set(key, {
          error,
          retryAt: Date.now() + cooldownMs,
        });

        trim();
        throw error;
      })
      .finally(() => {
        if (pending.get(key) === task) {
          pending.delete(key);
        }
      });

    pending.set(key, task);
    return task;
  };

  return {
    async getOrLoad(
      key,
      loader,
      { ttlMs = 60_000, staleMs = 5 * 60_000 } = {}
    ) {
      const now = Date.now();
      const existing = values.get(key);

      if (existing && now < existing.expiresAt) {
        touch(key, existing);
        return existing.data;
      }

      if (existing && now < existing.staleUntil) {
        touch(key, existing);

        const failure = failures.get(key);

        if (!failure || now >= failure.retryAt) {
          refresh(key, loader, ttlMs, staleMs).catch(() => {});
        }

        return existing.data;
      }

      if (existing) values.delete(key);

      const failure = failures.get(key);

      if (failure && now >= failure.retryAt) {
        failures.delete(key);
      }

      if (failure && now < failure.retryAt) {
        throw failure.error;
      }

      return refresh(key, loader, ttlMs, staleMs);
    },

    clear(prefix = "") {
      for (const key of values.keys()) {
        if (!prefix || key.startsWith(prefix)) {
          values.delete(key);
        }
      }

      for (const key of failures.keys()) {
        if (!prefix || key.startsWith(prefix)) {
          failures.delete(key);
        }
      }
    },

    stats() {
      return {
        entries: values.size,
        inFlight: pending.size,
      };
    },
  };
};