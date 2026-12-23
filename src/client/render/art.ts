import { C } from './palette.ts';

/** Pixelbilder: X = Hauptfarbe, o = Zweitfarbe, g/w/k = Grün/Creme/Schwarz */
export const ART = {
  heart: ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'],
  diamond: ['...X...', '..XXX..', '.XXXXX.', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'],
  spade: ['...X...', '..XXX..', '.XXXXX.', 'XXXXXXX', 'XXXXXXX', 'XX.X.XX', '..XXX..'],
  club: ['..XXX..', '..XXX..', 'XX.X.XX', 'XXXXXXX', 'XX.X.XX', '...X...', '..XXX..'],
  crown: ['X....X....X', 'XX..XXX..XX', 'XXX.XXX.XXX', 'XXXXXXXXXXX', 'XoXXXoXXXoX', 'XXXXXXXXXXX', '...........', 'XXXXXXXXXXX'],
  rose: ['...XXXX...', '..XXooXX..', '.XXoXXoXX.', '.XXoXoXXX.', '..XXooXX..', '...XXXX...', '....gg.gg.', '.gg.ggggg.', '.ggggg....', '....gg....'],
  flame: ['.....X.....', '....XX.....', '...XXX..X..', '.X.XXXX.XX.', '.XXXXXXXXX.', 'XXXXoXXXXXX', 'XXXoooXXoXX', 'XXXoooooXXX', '.XXoooooXX.', '..XXoooXX..'],
  fresh: ['..XXXXX...X', '.XX...XX.XX', 'XX.....XXXX', 'X.......XXX', 'X......XXXX', 'X..........', 'X.........X', 'XX.......XX', '.XX.....XX.', '..XXXXXXX..'],
  pass: ['.....X.....', '.....XX....', 'XXXXXXXX...', 'XXXXXXXXX..', 'XXXXXXXXXX.', 'XXXXXXXXX..', 'XXXXXXXX...', '.....XX....', '.....X.....'],
  down: ['...XXXXX...', '...XXXXX...', '...XXXXX...', '...XXXXX...', 'XXXXXXXXXXX', '.XXXXXXXXX.', '..XXXXXXX..', '...XXXXX...', '....XXX....', '.....X.....'],
  skip: ['...XXXXXX.....', '..XXXXXXXX....', '.XXX....XXX...', 'XXX......XXX..', 'XX..oo....XX..', 'XX.oooo...XX..', 'XX.oooo.XXXXXX', '....oo...XXXX.', '...oooo...XX..', '..oooooo......', '..oooooo......'],
  eye: ['...XXXXX...', '.XXoooooXX.', 'XXooXXXooXX', 'XooXXoXXooX', 'XXooXXXooXX', '.XXoooooXX.', '...XXXXX...'],
  gear: ['....XXX....', '.XX.XXX.XX.', '.XXXXXXXXX.', '..XXXXXXX..', 'XXXX...XXXX', 'XXXX...XXXX', 'XXXX...XXXX', '..XXXXXXX..', '.XXXXXXXXX.', '.XX.XXX.XX.', '....XXX....'],
  mug: ['.XXXXXX...', 'XXXXXXXX..', 'XXXXXXXXXX', '.oooooo..X', '.oXoXoo..X', '.oXoXoo..X', '.oXoXoo.XX', '.oXoXooXX.', '.oooooo...', '.oooooo...'],
  head: ['.......XX.......', '......XXX.......', '......XXXX......', '....XXXXXXX.....', '...XoXXXXXXX....', '...XXXXXXXXX....', '..XXXXXXXXXXX...', '.XXwwXXXXwwXXX..', '.XXwkXXXXwkXXX..', '.XXXXXXXXXXXXX..', 'XXoXkkkkkkkXXXX.', 'XXXXXkwwwkXXXXX.', 'XXXXXXXXXXXXXXX.', '.XXXXXXXXXXXXX..']
} satisfies Record<string, string[]>;
export type ArtName = keyof typeof ART;
export const SUITS: ArtName[] = ['heart', 'diamond', 'spade', 'club'];

export function art(ctx: CanvasRenderingContext2D, name: ArtName, x: number, y: number, k: number, col: string, alt: string = C.cream): void {
  const map: Record<string, string> = { X: col, o: alt, g: C.green, w: C.cream, k: C.ink };
  ART[name].forEach((row, j) => [...row].forEach((ch, i) => { if (map[ch]) { ctx.fillStyle = map[ch]; ctx.fillRect(x + i * k, y + j * k, k, k); } }));
}
