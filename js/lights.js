// Pilotage des lumières : architecture à fournisseurs.
//
// Aujourd'hui : « shortcuts » — l'app lance un raccourci de l'app Raccourcis d'iOS, qui pilote
// une pièce ou une scène Hue via l'app Maison. L'app ne peut PAS connaître l'état des lampes :
// elle n'affiche jamais « allumé » ou « éteint », seulement « Raccourci lancé ».
//
// Plus tard : « hue-cloud » — API distante Philips Hue (OAuth2 + https://api.meethue.com/route/clip/v2/…).
// Il suffira d'implémenter HueCloudProvider (connexion, liste des pièces/scènes, commandes, état)
// et de choisir provider: 'hue-cloud' sur un bouton. Les boutons gardent la même forme :
// { name, icon, color, favorite, provider, shortcut (nom du raccourci) | target (id de pièce ou scène Hue) }.

export const ShortcutsProvider = {
  id: 'shortcuts',
  label: 'Raccourcis iOS',
  canReadState: false,
  /** Construit l'URL x-callback ; x-success ramène dans l'app après exécution. */
  url(button) {
    const back = (r) => { const u = new URL(location.href); u.hash = `#/maison?ran=${encodeURIComponent(button.id || '')}&r=${r}`; return u.toString(); };
    const p = new URLSearchParams({ name: button.shortcut || button.name, 'x-success': back('ok'), 'x-cancel': back('cancel'), 'x-error': back('error') });
    return `shortcuts://x-callback-url/run-shortcut?${p.toString().replace(/\+/g, '%20')}`;
  },
  run(button) {
    // La navigation vers shortcuts:// ouvre brièvement l'app Raccourcis puis revient ici.
    location.href = this.url(button);
    return { launched: true };
  },
};

export const HueCloudProvider = {
  id: 'hue-cloud',
  label: 'Philips Hue (cloud) — bientôt',
  canReadState: true,
  available: false,
  async connect() { throw new Error('Non implémenté : connexion OAuth Philips Hue.'); },
  async listTargets() { throw new Error('Non implémenté.'); },
  async run() { throw new Error('Non implémenté.'); },
  async state() { return null; },
};

export const PROVIDERS = { shortcuts: ShortcutsProvider, 'hue-cloud': HueCloudProvider };
export const providerFor = (button) => PROVIDERS[button.provider] || ShortcutsProvider;

export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const LIGHT_ICONS = ['bulb', 'sofa', 'bed', 'utensils', 'film', 'moon', 'sun', 'sunset', 'sparkle', 'power', 'home', 'heart', 'book', 'baby'];
