// Navigation partagée entre les vues (évite les imports circulaires avec app.js).
export const hooks = { showApp: () => {}, showOnboarding: () => {}, markSignOut: () => {} };
export const routeParams = () => new URLSearchParams(location.hash.split('?')[1] || '');
export function go(id, q = '') { location.hash = `#/${id}${q ? '?' + q : ''}`; }
