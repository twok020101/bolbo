// Stands in for 105B: an answer of the right shape to every question about a book, and always the same one.
import { z } from 'zod';
import { aboutBook, type Shape } from '../worker/paid/fake.ts';
import type { AskModel } from '../worker/prompts/book.ts';

export const madeUpModel: AskModel = async (_, { answer, said }) =>
  answer.parse(aboutBook(z.toJSONSchema(answer) as Shape, JSON.stringify(said)));
