import { JSDOM } from 'jsdom';

export function makeDom(html = '<!doctype html><html><head></head><body></body></html>', url = 'https://claude.ai/') {
  const dom = new JSDOM(html, { url, pretendToBeVisual: true, runScripts: 'outside-only' });
  return { dom, win: dom.window, doc: dom.window.document };
}

export const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
