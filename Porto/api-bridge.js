// Relie les appels /api/... du site à l’application Web Apps Script lorsque le site
// est publié en statique (GitHub Pages). En local (npm start), server.js répond directement.
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxjfjg5ishknRHAakcOD-y7-Cp6H9oYhpf43AY0qjjip_gLwcpr_PhvQtdtgpE6HGY7jw/exec';

(() => {
  const isLocalServer = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  if (isLocalServer) {
    return;
  }

  const apiActions = {
    '/api/roulette/status': 'status',
    '/api/roulette/participate': 'participate',
    '/api/contact': 'contact'
  };
  const nativeFetch = window.fetch.bind(window);

  window.fetch = async (input, options = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    const action = apiActions[url];
    if (!action) {
      return nativeFetch(input, options);
    }

    let payload = {};
    if (options.body) {
      try {
        payload = JSON.parse(options.body);
      } catch (_error) {
        throw new Error('Le contenu envoyé au service est invalide.');
      }
    }

    // text/plain évite la requête préalable CORS, que Apps Script ne gère pas.
    const response = action === 'status'
      ? await nativeFetch(`${APPS_SCRIPT_URL}?api=status`)
      : await nativeFetch(APPS_SCRIPT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action, payload })
        });
    if (!response.ok) {
      throw new Error('Le service est temporairement indisponible.');
    }

    // Apps Script répond toujours 200 : le vrai statut est dans le corps.
    const result = await response.json();
    return {
      ok: result.status >= 200 && result.status < 300,
      status: result.status,
      json: () => Promise.resolve(result.body)
    };
  };
})();
