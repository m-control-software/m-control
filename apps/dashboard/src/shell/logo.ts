import { Component, input } from '@angular/core';

const SYMBOL =
  'M0 236V70Q0 66 3 63L63 3Q66 0 70 0H130Q133 0 136 3L184 51 232 3Q235 0 238 0H298Q302 0 305 3L365 63Q368 66 368 70V236H300V87L279 66H252L218 100V164H150V100L116 66H89L68 87V236Z';
const SPOT = 'M150 180H218V236H150Z';
/** `at`: some letters are moved to their place. */
const LETTERS: { d: string; at?: string }[] = [
  {
    d: 'M0 63H37V76C45 66 57 61 73 61C91 61 103 68 110 82C120 68 134 61 152 61C181 61 196 78 196 107V185H159V115C159 101 152 94 139 94C124 94 116.5 102 116.5 117V185H79.5V115C79.5 101 72.5 94 59.5 94C44.5 94 37 102 37 117V185H0Z',
  },
  { d: 'M211 105H274V136H211Z' },
  {
    d: 'M406 101L372.5 106C371 97 364 92 351 92H347C330 92 324 100 324 118V130C324 148 330 156 347 156H351C364 156 371 151 372.5 141L406 146C403 173 385 187 354 187H344C305 187 287 168 287 130V118C287 80 305 61 344 61H354C385 61 403 75 406 101Z',
  },
  {
    d: 'M58 0H70C110 0 128 19 128 57V69C128 107 110 126 70 126H58C18 126 0 107 0 69V57C0 19 18 0 58 0ZM61 31C44 31 37 39 37 57V69C37 87 44 95 61 95H67C84 95 91 87 91 69V57C91 39 84 31 67 31Z',
    at: 'translate(415 61)',
  },
  {
    d: 'M559 63H596V76C604 66 617 61 635 61C666 61 682 78 682 107V185H645V116C645 101 637 94 622 94C605 94 596 102 596 118V185H559Z',
  },
  {
    d: 'M707 33H744V63H776V93H744V141C744 151 749 155 760 155C766 155 772 154 777 153V184C770 186 762 187 752 187C722 187 707 174 707 146V93H691V63H707Z',
  },
  {
    d: 'M792 63H829V77C837 66 850 61 866 61C869 61 872 61 875 61.5V96C870 95 864 95 858 95C839 95 829 103 829 122V185H792Z',
  },
  {
    d: 'M58 0H70C110 0 128 19 128 57V69C128 107 110 126 70 126H58C18 126 0 107 0 69V57C0 19 18 0 58 0ZM61 31C44 31 37 39 37 57V69C37 87 44 95 61 95H67C84 95 91 87 91 69V57C91 39 84 31 67 31Z',
    at: 'translate(880 61)',
  },
  { d: 'M1024 17H1061V185H1024Z' },
];

/**
 * The logo, with the shapes of the files in public/brand/ and the colours of the theme, so that it
 * follows the brightness and has one colour where the theme or an alert wants one.
 */
@Component({
  selector: 'mc-logo',
  template: `
    <svg
      class="logo"
      role="img"
      aria-label="m-control"
      [attr.viewBox]="kind() === 'full' ? '-8.5 -8 1512 252' : '-8 -8 384 252'"
    >
      <path class="logo-ink" [attr.d]="symbol" />
      <path class="logo-spot" [attr.d]="spot" />
      @if (kind() === 'full') {
        <g class="logo-ink" transform="translate(434 0)" fill-rule="evenodd">
          @for (letter of letters; track $index) {
            <path [attr.d]="letter.d" [attr.transform]="letter.at" />
          }
        </g>
      }
    </svg>
  `,
})
export class Logo {
  /** The full one has the name next to the symbol. */
  readonly kind = input.required<'full' | 'mark'>();
  protected readonly symbol = SYMBOL;
  protected readonly spot = SPOT;
  protected readonly letters = LETTERS;
}
