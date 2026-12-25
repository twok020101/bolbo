import { z } from 'zod';
import { asJson, fromBase64, send, type Ticket } from './ticket.ts';

const Pictures = z.object({
  data: z.tuple(
    [
      z.object({
        b64_json: z.string().min(1),
        media_type: z.enum(['image/jpeg', 'image/png']).default('image/jpeg'),
      }),
    ],
    z.unknown(),
  ),
});

export type Picture = { file: ArrayBuffer; type: string };

/** FLUX draws one square picture. */
export async function draw(ticket: Ticket, prompt: string): Promise<Picture> {
  const body = asJson(
    { authorization: `Bearer ${ticket.key}` },
    {
      model: 'black-forest-labs/flux-3-image-klein',
      prompt,
      resolution: '768',
      aspect_ratio: '1:1',
      output_format: 'jpeg',
      response_format: 'b64_json',
    },
  );
  const { data } = await send(ticket, 'https://openrouter.ai/api/v1/images', body, Pictures);
  return { file: fromBase64(data[0].b64_json), type: data[0].media_type };
}
