import { describe, expect, it } from 'vitest';
import { lettersOf, shorten } from '../src/tile/fit';

/** Where a name is cut. How wide a letter is only a browser knows: here each one is 10 wide. */

const cut = (name: string, room: number) => {
  const letters = lettersOf(name);
  return shorten(letters, {
    upTo: (n) => n * 10,
    from: (n) => (letters.length - n) * 10,
    dots: 10,
    room,
  });
};

describe('shorten', () => {
  it('takes the middle out, and as little as it can', () => {
    const name = 'quillbase-document-renderer-service';
    expect(cut(name, 220)).toBe('quillbase-doc…-service');
    // One letter more fits into ten more.
    for (let room = 90; room < 340; room += 10)
      expect(cut(name, room)).toHaveLength(room / 10);
  });

  it('leaves only the start when fewer than seven letters fit', () => {
    expect(cut('quillbase-service', 80)).toBe('quill…ce');
    expect(cut('quillbase-service', 70)).toBe('quillb…');
    expect(cut('quillbase-service', 20)).toBe('q…');
    // Without any room there is still something to see.
    expect(cut('quillbase-service', 0)).toBe('q…');
  });

  it('has no space next to the dots', () => {
    expect(cut('offline queue for uploads', 140)).not.toMatch(/ …|… /);
  });

  it('never cuts a letter in two', () => {
    const rockets = '🚀'.repeat(20);
    expect(cut(rockets, 100)).toBe(`${'🚀'.repeat(6)}…${'🚀'.repeat(3)}`);
    // One letter of several signs, and one with an accent of its own.
    const worker = '👩‍💻';
    expect(cut(worker.repeat(12), 90)).toBe(
      `${worker.repeat(5)}…${worker.repeat(3)}`
    );
    expect(cut('e\u0301'.repeat(12), 50)).toBe(`${'e\u0301'.repeat(4)}…`);
  });
});
