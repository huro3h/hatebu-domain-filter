(function (root) {
  'use strict';

  const STORAGE_KEY = 'hatebuDomainFilterData';

  function defaultData() {
    return {
      enabled: true,
      domains: [],
    };
  }

  function genId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function normalizeDomain(input) {
    const raw = String(input || '').trim().toLowerCase();
    if (!raw) return null;

    let host = null;
    try {
      host = new URL(/^[a-z][a-z0-9+.-]*:\/\//.test(raw) ? raw : `http://${raw}`).hostname;
    } catch (e) {
      return null;
    }

    host = host.replace(/\.$/, '');

    if (!host || host.length > 253) return null;
    if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host)) return null;

    return host;
  }

  function getData() {
    return new Promise((resolve) => {
      chrome.storage.local.get(STORAGE_KEY, (result) => {
        const data = result[STORAGE_KEY];
        if (!data || !Array.isArray(data.domains)) {
          resolve(defaultData());
          return;
        }
        if (typeof data.enabled !== 'boolean') data.enabled = true;
        resolve(data);
      });
    });
  }

  function setData(data) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [STORAGE_KEY]: data }, resolve);
    });
  }

  async function addDomain(value) {
    const host = normalizeDomain(value);
    if (!host) return { data: await getData(), added: null, reason: 'invalid' };

    const data = await getData();
    if (data.domains.some((d) => d.value === host)) {
      return { data, added: null, reason: 'duplicate' };
    }

    const entry = { id: genId(), value: host, createdAt: Date.now() };
    data.domains.push(entry);
    await setData(data);
    return { data, added: entry, reason: null };
  }

  async function removeDomain(id) {
    const data = await getData();
    data.domains = data.domains.filter((d) => d.id !== id);
    await setData(data);
    return data;
  }

  async function removeDomainByValue(value) {
    const host = normalizeDomain(value);
    if (!host) return getData();
    const data = await getData();
    data.domains = data.domains.filter((d) => d.value !== host);
    await setData(data);
    return data;
  }

  async function setEnabled(enabled) {
    const data = await getData();
    data.enabled = !!enabled;
    await setData(data);
    return data;
  }

  async function replaceDomainsFromText(text) {
    const data = await getData();
    const previous = new Map(data.domains.map((d) => [d.value, d]));
    const seen = new Set();
    const invalid = [];
    const next = [];

    for (const line of String(text || '').split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const host = normalizeDomain(trimmed);
      if (!host) {
        invalid.push(trimmed);
        continue;
      }
      if (seen.has(host)) continue;
      seen.add(host);
      next.push(previous.get(host) || { id: genId(), value: host, createdAt: Date.now() });
    }

    data.domains = next;
    await setData(data);
    return { data, invalid };
  }

  function compile(data) {
    const enabled = !!data.enabled;
    return {
      enabled,
      blocked: enabled ? new Set(data.domains.map((d) => d.value)) : new Set(),
    };
  }

  root.DomainStore = {
    STORAGE_KEY,
    defaultData,
    normalizeDomain,
    getData,
    setData,
    addDomain,
    removeDomain,
    removeDomainByValue,
    setEnabled,
    replaceDomainsFromText,
    compile,
  };
})(typeof window !== 'undefined' ? window : self);
