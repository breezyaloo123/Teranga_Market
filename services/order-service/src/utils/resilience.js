'use strict';
const { HttpError } = require('./HttpError');

class UpstreamError extends Error {}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Circuit breaker : closed -> open (trop d'échecs) -> half-open (un essai) -> closed
class CircuitBreaker {
  constructor({ name, failureThreshold = 5, resetMs = 10000, onChange = () => {} }) {
    Object.assign(this, { name, failureThreshold, resetMs, onChange });
    this.state = 'closed';
    this.failures = 0;
    this.openedAt = 0;
  }
  _set(state) {
    if (this.state !== state) {
      this.state = state;
      this.onChange(this.name, state);
    }
  }
  async exec(fn) {
    if (this.state === 'open') {
      if (Date.now() - this.openedAt < this.resetMs) {
        throw new HttpError(503, 'circuit_open', `Service ${this.name} indisponible (circuit ouvert)`);
      }
      this._set('half-open');
    }
    try {
      const result = await fn();
      this.failures = 0;
      this._set('closed');
      return result;
    } catch (e) {
      this.failures += 1;
      if (this.state === 'half-open' || this.failures >= this.failureThreshold) {
        this.openedAt = Date.now();
        this._set('open');
      }
      throw e;
    }
  }
}

// Client HTTP résilient : timeout + retry (backoff) + circuit breaker + bulkhead.
// Seules les pannes (réseau, timeout, 5xx) comptent pour le breaker ; un 4xx est un résultat métier.
function createClient({
  name, baseUrl, headers = {}, timeoutMs = 2000, retries = 2, backoffMs = 100,
  maxConcurrent = 20, failureThreshold = 5, resetMs = 10000, logger,
}) {
  const breaker = new CircuitBreaker({
    name, failureThreshold, resetMs,
    onChange: (n, s) => logger && logger.warn({ upstream: n, state: s }, 'circuit breaker'),
  });
  let inflight = 0;

  async function attempt(method, path, body, extra) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(baseUrl + path, {
        method,
        headers: { 'content-type': 'application/json', ...headers, ...extra },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: ctrl.signal,
      });
      const text = await res.text();
      const data = text ? JSON.parse(text) : null;
      if (res.status >= 500) throw new UpstreamError(`${name} a répondu ${res.status}`);
      return { status: res.status, data };
    } catch (e) {
      throw e instanceof UpstreamError ? e : new UpstreamError(`${name} injoignable : ${e.message}`);
    } finally {
      clearTimeout(timer);
    }
  }

  async function withRetry(method, path, body, extra) {
    let last;
    for (let i = 0; i <= retries; i += 1) {
      try {
        return await attempt(method, path, body, extra);
      } catch (e) {
        last = e;
        if (i < retries) await sleep(backoffMs * 2 ** i);
      }
    }
    throw last;
  }

  async function request(method, path, body, extra = {}) {
    if (inflight >= maxConcurrent) throw new HttpError(503, 'bulkhead_full', `Trop d'appels simultanés vers ${name}`);
    inflight += 1;
    try {
      return await breaker.exec(() => withRetry(method, path, body, extra));
    } catch (e) {
      if (e instanceof UpstreamError) throw new HttpError(503, 'upstream_unavailable', e.message);
      throw e;
    } finally {
      inflight -= 1;
    }
  }

  return { request, breaker };
}

module.exports = { CircuitBreaker, createClient };
