// Attentes de l'interface : le temps de réflexion affiché des robots, la pause
// sur un pli terminé, et les pauses du robot difficile pendant son calcul.

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Rend la main au navigateur le temps d'une tâche, pour qu'il dessine et
// réponde aux touchers. MessageChannel n'a pas le délai minimal de setTimeout,
// qui ralentirait beaucoup un calcul découpé en centaines de tranches.
export function yieldToUi(): Promise<void> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });
}
