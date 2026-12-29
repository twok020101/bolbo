import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Heard } from '../../shared/api.ts';
import type { Telling } from '../../shared/telling.ts';
import { ApiError, api } from '../../web/api.ts';
import type { Cleaner } from '../../web/audio/clean.ts';
import type { Take } from '../../web/audio/recorder.ts';
import { sendAnswer, sendTelling } from '../../web/audio/send.ts';

/** Stands in for the web worker: a telling makes two pieces, an answer makes one. */
const cleaner = vi.hoisted(() => ({
  add: vi.fn<Cleaner['add']>(),
  join: vi.fn<Cleaner['join']>(),
  silence: vi.fn<Cleaner['silence']>(),
  finish: vi.fn<Cleaner['finish']>(),
  close: vi.fn<Cleaner['close']>(),
}));
vi.mock('../../web/audio/clean.ts', () => ({ openCleaner: () => cleaner }));
vi.mock('../../web/api.ts', async (original) => ({
  ...(await original<typeof import('../../web/api.ts')>()),
  api: Object.fromEntries(
    ['join', 'start', 'answer', 'piece', 'speak', 'scenes', 'cast', 'make', 'voice', 'draw'].map((name) => [
      name,
      vi.fn(),
    ]),
  ),
}));

const mp3 = new Blob(['voice']);
const take: Take = { sound: new Float32Array(1), secs: 1, lostEnd: false, file: mp3, decodeMs: 0 };
const made: Telling = {
  v: 1,
  id: 'x',
  story: 'bade-bhai-sahab',
  part: 1,
  lang: 'hi-IN',
  by: '',
  audio: { url: '/api/media/x/voice', secs: 9, voice: 'own' },
  words: [],
  lines: [],
  thing: { said: 'पतंग', state: 'drawing' },
  look: { mood: 'funny', size: {} },
};
const heard = (w: string, s: number): Heard => ({ words: [{ w, s, e: s + 1 }], fillers: [[s + 1, s + 1.5]] });
const timings = { noise: 'removed', noiseMs: 0, cutMs: 0, mp3Ms: 0 } as const;

const onOffline = vi.fn();
const tell = (said: Take | string = take) =>
  sendTelling({ story: 'bade-bhai-sahab', part: 1, said, onOffline });

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  URL.createObjectURL = () => 'blob:own';
  URL.revokeObjectURL = () => undefined;
  cleaner.add
    .mockResolvedValueOnce([
      { at: 0, mp3 },
      { at: 24, mp3 },
    ])
    .mockResolvedValueOnce([{ at: 40, mp3 }]);
  cleaner.join
    .mockResolvedValueOnce({ cuts: [[1, 2]], startsAt: 0, ...timings })
    .mockResolvedValueOnce({ cuts: [[41, 42]], startsAt: 39, ...timings });
  cleaner.silence.mockResolvedValue(39);
  cleaner.finish.mockResolvedValue({ mp3, secs: 48, loud: '123' });
  vi.mocked(api.piece).mockImplementation(async (_, n, at) => heard(`word ${n}`, at));
  vi.mocked(api.scenes).mockResolvedValue();
  vi.mocked(api.cast).mockResolvedValue({ boy: '/own' });
  vi.mocked(api.make).mockResolvedValue(made);
  vi.mocked(api.draw).mockResolvedValue({ said: 'पतंग', state: 'ready', picture: '/p' });
});
afterEach(() => {
  vi.useRealTimers();
});

const piecesSent = () => vi.mocked(api.piece).mock.calls.map(([, n, at]) => [n, at]);

it('sends the telling, then the answer as piece 6, and joins both into one voice', async () => {
  const telling = tell();
  await vi.waitFor(() => expect(api.scenes).toHaveBeenCalledWith(telling.id, { pieces: 2 }));
  expect(api.make).not.toHaveBeenCalled();
  telling.answer(take);
  await telling.drawn;

  expect(piecesSent()).toEqual([
    [0, 0],
    [1, 24],
    [6, 40],
  ]);
  expect(cleaner.join.mock.calls.map(([words]) => words.map(({ w }) => w))).toEqual([
    ['word 0', 'word 1'],
    ['word 6'],
  ]);
  expect(cleaner.silence).toHaveBeenCalledExactlyOnceWith(4);
  expect(api.make).toHaveBeenCalledExactlyOnceWith(telling.id, {
    pieces: 2,
    cuts: [
      [1, 2],
      [41, 42],
    ],
    secs: 48,
    loud: '123',
    answerAt: 39,
  });
  expect(cleaner.close).toHaveBeenCalled();
});

it('plays its own copy without waiting for the upload or the drawing', async () => {
  vi.mocked(api.voice).mockReturnValue(new Promise(() => undefined));
  vi.mocked(api.draw).mockReturnValue(new Promise(() => undefined));
  const telling = tell();
  telling.answer();
  expect((await telling.finished).audio.url).toBe('blob:own');
  expect(vi.mocked(api.make).mock.calls[0]?.[1]).not.toHaveProperty('answerAt');
  expect(cleaner.silence).not.toHaveBeenCalled();
});

it("plays with the teller's own characters, drawn while they answer", async () => {
  const telling = tell();
  await vi.waitFor(() => expect(api.cast).toHaveBeenCalledExactlyOnceWith(telling.id, { pieces: 2 }));
  telling.answer();
  expect((await telling.finished).look).toEqual({ mood: 'funny', size: {}, cast: { boy: '/own' } });
});

it("doesn't wait long for them, and uploads the voice meanwhile", async () => {
  vi.mocked(api.cast).mockReturnValue(new Promise(() => undefined));
  const telling = tell();
  telling.answer();
  await telling.saved;
  const finished = vi.fn();
  void telling.finished.then(({ look }) => finished(look));
  await vi.advanceTimersByTimeAsync(11_000);
  expect(finished).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1000);
  expect(finished).toHaveBeenCalledExactlyOnceWith({ mood: 'funny', size: {}, cast: {} });
});

it('sends only the missing piece again when the connection drops, however long it takes', async () => {
  let connected = false;
  vi.mocked(api.piece).mockImplementation(async (_, n, at) => {
    if (n === 1 && !connected) throw new ApiError('offline');
    return heard(`word ${n}`, at);
  });
  const telling = tell();
  telling.answer();
  await vi.advanceTimersByTimeAsync(120_000);
  expect(onOffline.mock.calls).toEqual([[true]]);
  connected = true;
  await vi.advanceTimersByTimeAsync(8_000);
  await telling.saved;

  expect(onOffline.mock.calls).toEqual([[true], [false]]);
  expect(piecesSent().filter(([n]) => n === 0)).toHaveLength(1);
  expect(api.start).toHaveBeenCalledTimes(1);
  expect(api.make).toHaveBeenCalledTimes(1);
});

it('sends again at once when the phone says that it is connected', async () => {
  vi.mocked(api.start).mockRejectedValueOnce(new ApiError('offline'));
  tell();
  await vi.advanceTimersByTimeAsync(100);
  expect(api.start).toHaveBeenCalledTimes(1);
  dispatchEvent(new Event('online'));
  await vi.advanceTimersByTimeAsync(0);
  expect(api.start).toHaveBeenCalledTimes(2);
});

it.each(['failed', 'resting'] as const)(
  'still makes the video without words and drawing: %s',
  async (why) => {
    vi.mocked(api.piece).mockRejectedValue(new ApiError(why));
    vi.mocked(api.scenes).mockRejectedValue(new ApiError(why));
    vi.mocked(api.draw).mockRejectedValue(new ApiError(why));
    const telling = tell();
    telling.answer(take);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await telling.drawn).toEqual({ said: 'पतंग', state: 'word' });
    expect(cleaner.join.mock.calls).toEqual([
      [[], []],
      [[], []],
    ]);
  },
);

it('says at once when the tellings for today are used up, and sends nothing more', async () => {
  vi.mocked(api.start).mockRejectedValue(new ApiError('day'));
  const telling = tell();
  await expect(telling.finished).rejects.toMatchObject({ why: 'day' });
  await expect(telling.saved).rejects.toMatchObject({ why: 'day' });
  expect(api.piece).not.toHaveBeenCalled();
  expect(cleaner.close).toHaveBeenCalled();
});

it('makes captions and music when a typed telling cannot be read aloud', async () => {
  vi.mocked(api.speak).mockRejectedValue(new ApiError('failed'));
  const telling = tell('दो भाई थे');
  telling.answer('पतंग');
  await vi.advanceTimersByTimeAsync(20_000);
  await telling.finished;
  expect(cleaner.add).not.toHaveBeenCalled();
  expect(api.make).toHaveBeenCalledExactlyOnceWith(
    telling.id,
    expect.objectContaining({ pieces: 0, cuts: [], text: 'दो भाई थे', answerAt: 39, answerText: 'पतंग' }),
  );
});

it('sends a relative’s answer on its own', async () => {
  cleaner.add.mockReset().mockResolvedValue([{ at: 0, mp3 }]);
  const answer = sendAnswer({ to: 'their-telling', said: take, onOffline });
  await answer.saved;
  expect(api.answer).toHaveBeenCalledExactlyOnceWith(
    'their-telling',
    expect.objectContaining({ id: answer.id }),
  );
  expect(piecesSent()).toEqual([[6, 0]]);
  expect(api.make).toHaveBeenCalledExactlyOnceWith(
    answer.id,
    expect.objectContaining({ pieces: 0, answerAt: 0 }),
  );
});

it('stops asking when they leave', async () => {
  vi.mocked(api.piece).mockRejectedValue(new ApiError('offline'));
  const telling = tell();
  await vi.advanceTimersByTimeAsync(3_000);
  telling.cancel();
  await vi.advanceTimersByTimeAsync(20_000);
  const asked = vi.mocked(api.piece).mock.calls.length;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(api.piece).toHaveBeenCalledTimes(asked);
});
