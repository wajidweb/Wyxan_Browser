import type { SafeNode, ViewSnapshot } from './navigation';

type SiteSnapshot = Extract<ViewSnapshot, { kind: 'site' }>;

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function serializeSafeNodes(nodes: SafeNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') return escapeHtml(node.text);
      if (node.type === 'link') {
        return `<a role="link" tabindex="0" data-address="${escapeHtml(node.address)}">${serializeSafeNodes(node.children)}</a>`;
      }
      if (node.tag === 'br') return '<br>';
      return `<${node.tag}>${serializeSafeNodes(node.children)}</${node.tag}>`;
    })
    .join('');
}

function plainText(nodes: SafeNode[]): string {
  return nodes
    .map((node) =>
      node.type === 'text' ? node.text : plainText(node.children),
    )
    .join('');
}

function hasTitleHeading(nodes: SafeNode[], title: string): boolean {
  return nodes.some((node) => {
    if (node.type === 'text') return false;
    if (
      node.type === 'element' &&
      /^h[1-6]$/.test(node.tag) &&
      plainText(node.children).replace(/\s+/g, ' ').trim() === title
    ) {
      return true;
    }
    return hasTitleHeading(node.children, title);
  });
}

export function createViewerDocument(entryId: string, snapshot: SiteSnapshot): string {
  const marker = escapeHtml(entryId);
  const title = escapeHtml(snapshot.title);
  const address = escapeHtml(snapshot.address);
  const author = escapeHtml(snapshot.author.displayName);
  const titleHeading = hasTitleHeading(snapshot.body, snapshot.title)
    ? ''
    : `<h1>${title}</h1>`;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="wyxan-viewer-entry" content="${marker}">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
    <title>${title}</title><style>
      * { box-sizing: border-box; }
      html { min-height: 100%; background: #e9e4d8; }
      body { min-height: 100vh; margin: 0; padding: 48px 20px; color: #171915; font-family: Georgia, 'Times New Roman', serif; }
      main { max-width: 760px; min-height: calc(100vh - 96px); margin: 0 auto; padding: 48px 64px; background: #fffdf7; border: 1px solid #c9c2b2; box-shadow: 0 12px 30px rgba(61,55,43,.12); }
      .eyebrow { margin: 0; color: #5d6555; font: 13px 'Courier New', monospace; letter-spacing: .12em; text-transform: uppercase; }
      h1 { margin: 10px 0 28px; font-size: clamp(38px, 7vw, 72px); line-height: .98; letter-spacing: -.04em; }
      h2, h3, h4, h5, h6 { margin-top: 1.8em; }
      p, li, blockquote { max-width: 620px; font-size: 21px; line-height: 1.75; }
      blockquote { margin-inline: 0; padding-left: 20px; border-left: 3px solid #a68f69; }
      pre, code { font-family: 'Courier New', monospace; white-space: pre-wrap; }
      a { color: #36573d; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
      a:focus-visible { outline: 3px solid #a15a36; outline-offset: 3px; }
      @media (max-width: 700px) { body { padding: 16px 10px; } main { min-height: calc(100vh - 32px); padding: 36px 24px; } }
    </style></head><body><main>
      <p class="eyebrow">${address} · by ${author}</p>${titleHeading}
      ${serializeSafeNodes(snapshot.body)}
    </main></body></html>`;
}
