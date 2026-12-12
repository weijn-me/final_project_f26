/* HTTP uses the source JSON; direct-file previews use generated local scripts. */
(function () {
  'use strict';
  const resources = {
    countries: { json:'data/countries.json', script:'data/local/countries.js' },
    world: { json:'data/world-countries-50m.json', script:'data/local/world-countries-50m.js' }
  };
  const pending = new Map();

  function loadLocal(key, resource, signal) {
    if (signal?.aborted) return Promise.reject(new DOMException('Data loading was cancelled.', 'AbortError'));
    if (Object.hasOwn(window.DashboardLocalData || {}, key)) return Promise.resolve(window.DashboardLocalData[key]);
    if (pending.has(key)) return pending.get(key);
    const request = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      let timeout;
      function finish(error) {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', cancel);
        script.onload = script.onerror = null;
        script.remove();
        if (error) reject(error);
        else if (Object.hasOwn(window.DashboardLocalData || {}, key)) resolve(window.DashboardLocalData[key]);
        else reject(new Error('The local preview data is missing.'));
      }
      function cancel() { finish(new DOMException('Data loading was cancelled.', 'AbortError')); }
      script.src = resource.script;
      script.async = true;
      script.onload = () => finish();
      script.onerror = () => finish(new Error('The local preview data could not be loaded.'));
      timeout = window.setTimeout(cancel, 15000);
      signal?.addEventListener('abort', cancel, { once:true });
      document.head.append(script);
    }).finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  }

  window.DashboardData = {
    load(key, { signal } = {}) {
      const resource = resources[key];
      if (!resource) return Promise.reject(new Error('Unknown project data resource.'));
      if (location.protocol === 'file:') return loadLocal(key, resource, signal);
      return fetch(resource.json, { signal }).then(response => {
        if (!response.ok) throw new Error('Project data request failed.');
        return response.json();
      });
    }
  };
})();
