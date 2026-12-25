import type { BrowserContext } from '@playwright/test';
import type { Audience, Me } from '../../shared/api.ts';
import { CONSENT } from '../../shared/consent.ts';
import { silence } from '../silence.ts';

/** Someone with a browser of their own, who does things through the app's own API before the test looks at a screen. */
export class Person {
  constructor(
    readonly context: BrowserContext,
    readonly home: string,
  ) {}

  private async send(method: string, path: string, data: object = {}) {
    const headers = { origin: this.home, ...(data instanceof Buffer && { 'content-type': 'audio/mpeg' }) };
    const reply = await this.context.request.fetch(`${this.home}/api${path}`, { method, headers, data });
    if (!reply.ok()) throw new Error(`${method} ${path} was refused with ${reply.status()}`);
    return reply;
  }

  async join(name?: string): Promise<Me> {
    const me = await this.send('POST', '/me');
    return (name ? await this.send('PATCH', '/me', { name }) : me).json();
  }

  /** A short typed telling with an answer, shared if `audience` says so. Returns its id. */
  async tell({ part = 1, audience }: { part?: number; audience?: Exclude<Audience, 'me'> }): Promise<string> {
    const id = crypto.randomUUID();
    const [secs, answerAt] = [4, 2.5];
    const text = 'तो दो भाई थे, बड़ा वाला हमेशा पढ़ता रहता था।';
    await this.send('POST', '/tellings', { id, story: 'bade-bhai-sahab', part, consent: CONSENT });
    const made = { pieces: 0, cuts: [], secs, loud: '', answerAt, answerText: 'पतंग', text };
    await this.send('POST', `/tellings/${id}/make`, made);
    await this.send('PUT', `/tellings/${id}/voice`, Buffer.from(silence(secs)));
    await this.send('POST', `/tellings/${id}/draw`);
    if (audience) await this.send('PATCH', `/tellings/${id}`, { audience });
    return id;
  }

  tap = (id: string, what: 'heart' | 'ask') => this.send('PUT', `/tellings/${id}/${what}`);
}
