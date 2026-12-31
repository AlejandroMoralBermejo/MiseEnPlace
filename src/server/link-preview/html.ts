// A tag scanner for metadata, not a browser: nothing is executed or rendered. It walks the
// document once, so a hostile page cannot make it backtrack.

export interface Tag {
  name: string;
  attrs: Record<string, string>;
  /** Text right after the opening tag, up to the next one; the whole content for script and title. */
  text: string;
}

const RAW_TEXT = new Set(['script', 'style', 'title', 'textarea', 'noscript']);
const ATTRIBUTE = /[\s/]*([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/y;

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', euro: '€', pound: '£', dollar: '$',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü', ccedil: 'ç',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', Uuml: 'Ü', Ccedil: 'Ç',
  agrave: 'à', egrave: 'è', ograve: 'ò', iexcl: '¡', iquest: '¿', middot: '·', bull: '•', hellip: '…',
  ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»',
  ordm: 'º', ordf: 'ª', deg: '°', reg: '®', copy: '©', trade: '™', times: '×', frac12: '½',
};

/** One pass, so that `&amp;lt;` stays as `&lt;`. Unknown entities are left alone. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z0-9]{2,8});/g, (whole, entity: string) => {
    if (entity[0] !== '#') return Object.hasOwn(NAMED, entity) ? NAMED[entity] : whole;
    const hex = entity[1] === 'x' || entity[1] === 'X';
    const code = parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
    return code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : whole;
  });
}

export function scanTags(html: string): Tag[] {
  const tags: Tag[] = [];
  const opening = /<(!--|[a-zA-Z][a-zA-Z0-9:-]*)/g;

  for (let match = opening.exec(html); match; match = opening.exec(html)) {
    if (match[1] === '!--') {
      const end = html.indexOf('-->', opening.lastIndex);
      opening.lastIndex = end === -1 ? html.length : end + 3;
      continue;
    }
    const name = match[1].toLowerCase();
    const attrs: Record<string, string> = Object.create(null);
    let position = opening.lastIndex;
    for (;;) {
      ATTRIBUTE.lastIndex = position;
      const attribute = ATTRIBUTE.exec(html);
      if (!attribute) break;
      const key = attribute[1].toLowerCase();
      attrs[key] ??= decodeEntities(attribute[2] ?? attribute[3] ?? attribute[4] ?? '');
      position = ATTRIBUTE.lastIndex;
    }

    const close = html.indexOf('>', position);
    const start = close === -1 ? html.length : close + 1;
    let end: number;
    if (RAW_TEXT.has(name)) {
      const closing = new RegExp(`</${name}`, 'gi');
      closing.lastIndex = start;
      end = closing.exec(html)?.index ?? html.length;
      opening.lastIndex = end;
    } else {
      const next = html.indexOf('<', start);
      end = next === -1 ? html.length : next;
      opening.lastIndex = start;
    }
    tags.push({ name, attrs, text: html.slice(start, end) });
  }
  return tags;
}
