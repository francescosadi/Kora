// La prochaine donne arrive à minuit UTC. Le compte à rebours et l'heure
// locale du joueur se calculent ici.

const HOUR_MS = 60 * 60 * 1000;

// Minuit UTC qui suit l'instant donné, en millisecondes.
export function nextDealAt(nowMs: number): number {
  const now = new Date(nowMs);
  return Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

// Le temps restant, écrit « 03:12:05 ».
export function formatCountdown(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor((seconds * 1000) / HOUR_MS);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds % 60)}`;
}

// L'heure de la prochaine donne, dans le fuseau du joueur.
export function formatLocalTime(locale: string, atMs: number): string {
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(atMs));
}
