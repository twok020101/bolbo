import { TextButton } from '../design/parts/buttons.tsx';
import { Heading } from '../design/parts/heading.tsx';
import { Places } from '../design/parts/top.tsx';
import { go } from '../route.ts';
import { useLang } from '../session.ts';
import { shelf } from '../stories.ts';
import { words } from '../words.ts';

/** Every book there is. */
export function Shelf() {
  const lang = useLang();
  const { places } = words[lang];
  return (
    <section class="b-screen">
      <Places now="books" />
      <Heading>{places.books}</Heading>
      <div class="b-scroll">
        {shelf.map((book) => (
          <TextButton
            key={book.id}
            onClick={() => go({ at: 'read', story: book.id, part: book.sections[0]?.n ?? 1 })}
          >
            {book.title[lang]}
          </TextButton>
        ))}
      </div>
    </section>
  );
}
