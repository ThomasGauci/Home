// Valeurs publiques (la clé privée VAPID est un secret : VAPID_PRIVATE_KEY).
export const VAPID_PUBLIC_KEY = 'BAimvL5fbuTzn9JChlw5tt488tir2G1AMlXyjPPhuXO92DJeEImjwGH17YaEejseCn8cZeFRs5x6ZTE8d_XeQXo';
// Contact exigé par le protocole Web Push : l'adresse de l'app suffit.
export const VAPID_SUBJECT = 'https://thomasgauci.github.io/Home/';
// Origines autorisées à appeler les fonctions depuis le navigateur.
export const ALLOWED_ORIGINS = ['https://thomasgauci.github.io', 'http://localhost:5173', 'http://127.0.0.1:5173'];
