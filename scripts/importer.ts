// The browser's own importer (web/book/) for scripts and tests, which run outside a browser.
import type { Page } from '@playwright/test';
import { build } from 'vite';
import type { OpenedBook, readEpub } from '../web/book/epub.ts';
import type { Reason } from '../web/book/refuse.ts';

type File = string | { name: string; mimeType: string; buffer: Buffer };
type Importer = { readEpub: typeof readEpub };

export type { OpenedBook };

let code: Promise<string> | undefined;

/** A file of the browser's own code as one script. What it exports is then in `globalThis[name]`. */
export async function bundle(entry: string, name: string): Promise<string> {
  const built = await build({
    configFile: false,
    logLevel: 'error',
    build: { write: false, lib: { entry, formats: ['iife'], name } },
  });
  const [first] = Array.isArray(built) ? built : [built];
  const file = first && 'output' in first ? first.output[0] : undefined;
  if (!file) throw new Error('Vite made nothing');
  // At the top of a script tag, `var` would do. This also works when the page checks its scripts.
  return `${file.code}; globalThis.${name} = ${name};`;
}

/** Puts the importer in this page, and returns a function that opens a book with it. */
export async function openImporter(page: Page) {
  code ??= bundle('web/book/epub.ts', 'importer');
  await page.setContent('<input type="file">');
  await page.addScriptTag({ content: await code });
  return async (file: File): Promise<{ book?: OpenedBook; refused?: Reason; ms: number }> => {
    await page.setInputFiles('input', file);
    return page.evaluate(async () => {
      const chosen = document.querySelector('input')?.files?.[0];
      if (!chosen) throw new Error('No file');
      const { importer } = globalThis as unknown as { importer: Importer };
      const from = performance.now();
      const time = () => Math.round(performance.now() - from);
      try {
        return { book: await importer.readEpub(chosen), ms: time() };
      } catch (error) {
        return { refused: (error as { reason: Reason }).reason, ms: time() };
      }
    });
  };
}
