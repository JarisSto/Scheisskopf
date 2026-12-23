/** Die Grundfarben des Spiels */
export const C = {
  ink: '#14101f', plum: '#33243f', pine: '#16332f', green: '#2b6048', leaf: '#6ba05a', cream: '#f4e6c1',
  sand: '#cdb58a', amber: '#eda63a', copper: '#b8602a', brown: '#63302a', red: '#d03a40', wine: '#7a1f3d',
  blue: '#3f6fa8', teal: '#8fc7c9', mauve: '#86748c', skin: '#e2a27c', lilac: '#b9a0e6'
} as const;

const cache = new Map<string, string>();
/** Farbe aufhellen (k > 0) oder abdunkeln (k < 0), k von -1 bis 1 */
export function shade(hex: string, k: number): string {
  const key = hex + k, hit = cache.get(key);
  if (hit) return hit;
  const to = k > 0 ? 255 : 0, a = Math.abs(k);
  const out = '#' + [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(v + (to - v) * a).toString(16).padStart(2, '0'); }).join('');
  cache.set(key, out);
  return out;
}
