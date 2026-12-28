import type { APIRequestContext } from '@playwright/test';
import { ADMIN_KEY } from '../../playwright.config.ts';
import type { Audience, Me } from '../../shared/api.ts';
import { CONSENT, LIKENESS } from '../../shared/consent.ts';
import { silence } from '../silence.ts';
import { newHome } from './test.ts';

type Told = {
  story?: string;
  part?: number;
  secs?: number;
  /** 'none' has only captions, which costs almost nothing. The local database has a daily limit too. */
  voice?: 'none' | 'own' | 'bolbo';
  /** What they typed when the story asked them its question. */
  answer?: string;
  audience?: Audience;
};

const WORDS = 'तो दो भाई थे। बड़ा वाला हमेशा किताब लेकर बैठा रहता था। छोटा मौका मिलते ही भाग जाता।';

/** Someone who does things through the app's own API, with fake AI, before the test looks at a screen. */
export class Person {
  private readonly ip = newHome();

  /** `page.request` and `context.request` make them the person in that browser. */
  constructor(
    private readonly browser: APIRequestContext,
    private readonly home: string,
  ) {}

  private async send(method: string, path: string, data: object = {}) {
    const headers = {
      origin: this.home,
      'cf-connecting-ip': this.ip,
      ...(data instanceof Buffer && { 'content-type': 'audio/mpeg' }),
    };
    const reply = await this.browser.fetch(`${this.home}/api${path}`, { method, headers, data });
    if (!reply.ok()) throw new Error(`${method} ${path} was refused with ${reply.status()}`);
    return reply;
  }

  async join(name?: string): Promise<this> {
    await this.send('POST', '/me');
    if (name) await this.send('PATCH', '/me', { name });
    return this;
  }

  /** Makes them one of our AI storytellers. `ai` is a short name that no other test uses. */
  async joinAsAi(ai: string, name: string): Promise<this> {
    const headers = { origin: this.home, 'x-admin-key': ADMIN_KEY };
    const data = { name, voice: 'someone_hi_test' };
    const reply = await this.browser.put(`${this.home}/api/admin/tellers/${ai}`, { headers, data });
    if (!reply.ok()) throw new Error(`Nobody may be an AI storyteller: ${reply.status()}`);
    return this;
  }

  /** Tells a part, and shares it if `audience` says so. Returns its id. */
  async tell({
    story = 'bade-bhai-sahab',
    part = 1,
    secs = 3,
    voice = 'none',
    answer,
    audience = 'me',
  }: Told = {}): Promise<string> {
    const id = crypto.randomUUID();
    const telling = `/tellings/${id}`;
    const mp3 = Buffer.from(silence(secs));
    const told = { cuts: [], secs, loud: '', ...(answer && { answerAt: secs - 1, answerText: answer }) };
    await this.send('POST', '/tellings', { id, story, part, consent: CONSENT });
    if (voice === 'none') {
      await this.send('POST', `${telling}/make`, { ...told, pieces: 0, text: WORDS });
    } else {
      if (voice === 'bolbo') await this.send('POST', `${telling}/speak`, { text: WORDS });
      await this.send('PUT', `${telling}/pieces/0?at=0`, mp3);
      await this.send('POST', `${telling}/make`, { ...told, pieces: 1 });
    }
    await this.send('PUT', `${telling}/voice`, mp3);
    if (audience !== 'me') await this.send('PATCH', telling, { audience });
    return id;
  }

  /** Lets these speak other languages in a voice like theirs. */
  async allowVoice(...ids: string[]): Promise<void> {
    for (const id of ids) await this.send('PUT', `/tellings/${id}/likeness`, { version: LIKENESS });
  }

  async tap(what: 'heart' | 'ask', ...ids: string[]): Promise<void> {
    for (const id of ids) await this.send('PUT', `/tellings/${id}/${what}`);
  }

  me = async (): Promise<Me> => (await this.send('GET', '/me', undefined)).json();
}
