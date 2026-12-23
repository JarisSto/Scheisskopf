import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';

const read = (path: string) => Bun.file(`${import.meta.dir}/../${path}`).text();
const PAGES = ['', 'regeln/', 'impressum/', 'datenschutz/'];

test('CSP erlaubt genau das Inline-Skript aus index.html', async () => {
  const inline = [...(await read('src/client/index.html')).matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]!);
  expect(inline).toHaveLength(1);
  const hash = createHash('sha256').update(inline[0]!).digest('base64');
  expect(await read('docker/headers.conf')).toContain(`script-src 'self' 'sha256-${hash}';`);
});

test('jede Seite hat Metadaten, Pflichtlinks und steht in der Sitemap', async () => {
  const sitemap = await read('src/client/static/sitemap.xml'), titles = new Set<string>();
  for (const page of PAGES) {
    const html = await read(`src/client/${page}index.html`), url = `https://scheisskopf.de/${page}`;
    titles.add(/<title>(.+?)<\/title>/.exec(html)![1]!);
    expect(/name="description" content="(.+?)"/.exec(html)![1]!.length).toBeLessThanOrEqual(160);
    expect(html).toContain(`<link rel="canonical" href="${url}">`);
    expect(html).toContain('href="/impressum/"');
    expect(html).toContain('href="/datenschutz/"');
    expect(sitemap).toContain(`<loc>${url}</loc>`);
  }
  expect(titles.size).toBe(PAGES.length);
});

test('strukturierte Daten sind gültiges JSON', async () => {
  const json = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(await read('src/client/index.html'))![1]!;
  expect(JSON.parse(json)['@context']).toBe('https://schema.org');
});

test('keine Seite lädt etwas von fremden Servern', async () => {
  for (const page of PAGES) {
    const html = await read(`src/client/${page}index.html`);
    expect(html).not.toMatch(/<(script|img|iframe|video|audio)[^>]+src="(https?:)?\/\//);
    expect(html).not.toMatch(/<link rel="(?!canonical)[^>]+href="(https?:)?\/\//);
  }
});

test('Impressum und Datenschutz nennen eine E-Mail-Adresse, alle Speichereinträge sind erklärt', async () => {
  const privacy = await read('src/client/datenschutz/index.html');
  for (const html of [privacy, await read('src/client/impressum/index.html')]) expect(html).toMatch(/href="mailto:[^"@]+@[^"@]+"/);
  const code = await read('src/client/net/online.ts') + await read('src/client/settings.ts');
  const keys = [...code.matchAll(/'(sk\.(?!tabs)\w+|scheisskopf-\w+)'/g)].map(m => m[1]!);
  expect(keys).toHaveLength(4);
  for (const key of keys) expect(privacy).toContain(`<code>${key}</code>`);
});

test('verlinkte Icons, Manifest und Vorschaubild gibt es', async () => {
  const files = new Set<string>((JSON.parse(await read('src/client/static/site.webmanifest')) as { icons: { src: string }[] }).icons.map(i => i.src.slice(1)));
  for (const page of PAGES) {
    const html = await read(`src/client/${page}index.html`);
    for (const m of html.matchAll(/(?:<link rel="(?:icon|apple-touch-icon|manifest)" href="\.\.?\/static\/|og:image" content="https:\/\/scheisskopf\.de\/)([^"]+)"/g)) files.add(m[1]!);
  }
  expect(files.size).toBe(8);
  for (const f of files) expect(await Bun.file(`${import.meta.dir}/../src/client/static/${f}`).exists()).toBe(true);
});
