// Stands in for 105B: an answer of the right shape to every question about a book, and always the same one.
import { z } from 'zod';
import type { AskModel } from '../worker/prompts/book.ts';

type Shape = {
  properties?: Record<string, Shape>;
  items?: Shape;
  enum?: string[];
};

/** The others get the first choice, or a few words. */
const ANSWERS: Record<string, string> = {
  readers: 'everyone',
  when: 'Someone goes out of the house and finds an old lamp there.',
  thing_in_english: 'old lamp',
  name_in_the_text: 'साहब',
  hindi: 'दीया, घर, रात, रास्ता',
  hindi_in_latin: 'diya, ghar, raat, raasta',
  start_english: 'So there was this house…',
  start_hindi: 'तो एक घर था…',
  question_english: 'What did you always carry in your pocket?',
  question_hindi: 'आपकी जेब में हमेशा क्या रहता था?',
};

function fill(shape: Shape, name: string): unknown {
  if (shape.properties) {
    return Object.fromEntries(
      Object.entries(shape.properties).map(([key, field]) => [key, fill(field, key)]),
    );
  }
  if (shape.items) return [fill(shape.items, name)];
  return ANSWERS[name] ?? shape.enum?.[0] ?? 'lamp, house, night, road';
}

export const madeUpModel: AskModel = async (_, { answer }) =>
  answer.parse(fill(z.toJSONSchema(answer) as Shape, ''));
