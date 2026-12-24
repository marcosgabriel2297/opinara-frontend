/**
 * Salidas del browser que la app necesita provocar.
 *
 * Están detrás de un objeto para poder espiarlas en los tests: `window.location` no se puede
 * reemplazar en jsdom sin romperle el prototipo.
 */
export const browser = {
  /** Saca al usuario de la SPA: se usa para mandarlo al consentimiento de Google. */
  redirectTo(url: string): void {
    window.location.assign(url);
  },
  /** Igual, pero sin dejar esta página en el historial: se usa para el salto del QR a Google. */
  replaceWith(url: string): void {
    window.location.replace(url);
  },
  /** iPhone o iPad (también los iPad que se presentan como Mac). */
  isAppleMobile(): boolean {
    return (
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
    );
  },
  /** Qué navegador es, en un iPhone o iPad: el botón Compartir no está en el mismo lugar en todos. */
  appleBrowser(): 'safari' | 'chrome' | 'other' {
    const ua = navigator.userAgent;
    if (ua.includes('CriOS')) return 'chrome';
    // `Version/` lo pone Safari; Edge también, y los navegadores de Instagram o Facebook no.
    return ua.includes('Version/') && ua.includes('Safari/') && !ua.includes('EdgiOS') ? 'safari' : 'other';
  },
  isAndroid(): boolean {
    return navigator.userAgent.includes('Android');
  },
  /** Abierta desde el ícono de la pantalla de inicio, sin la barra del navegador. */
  isStandalone(): boolean {
    return (
      // Con `?.`: jsdom no tiene `matchMedia`. `navigator.standalone` es de Safari en iOS.
      (window.matchMedia as typeof window.matchMedia | undefined)?.('(display-mode: standalone)').matches === true ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  },
  /** Vuelve a cargar la página: se usa cuando un deploy dejó obsoletos los chunks de esta pestaña. */
  reload(): void {
    window.location.reload();
  },
};
