export const DEFAULT_LIGHT_STATUS_BAR_COLOR = '#FFFFFF';
export const DARK_ESPRESSO_STATUS_BAR_COLOR = '#2C150D';

function upsertMetaTag(name: string, content: string): void {
  if (typeof document === 'undefined') return;
  let meta = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', name);
    document.head.appendChild(meta);
  }
  if (meta.getAttribute('content') !== content) {
    meta.setAttribute('content', content);
  }
}

export function setNativeStatusBarColor(
  color: string,
  iosStyle?: 'default' | 'black-translucent' | 'black'
): void {
  upsertMetaTag('theme-color', color);
  if (iosStyle) {
    upsertMetaTag('apple-mobile-web-app-status-bar-style', iosStyle);
  }
}
