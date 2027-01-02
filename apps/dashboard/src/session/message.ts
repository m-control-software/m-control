import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { parseText } from './markdown';
import { cutWords } from './words';

/**
 * A text of a conversation, with its forms. It is hostile input. Every element here is one of this template, and every
 * text comes in with `{{ }}`: nothing of it is a control, leads anywhere or is loaded.
 *
 * A space between two parts of this template would be one in the text, so there is none.
 */
@Component({
  selector: 'mc-message',
  imports: [NgTemplateOutlet],
  host: { class: 'message' },
  template: `
    <ng-container *ngTemplateOutlet="parts; context: { $implicit: blocks() }" />
    @if (cut() > 0) {
      <p class="message-cut">{{ cutWords(cut()) }}</p>
    }

    <ng-template #parts let-all>
      @for (one of all; track $index) {
        @switch (one.is) {
          @case ('text') {
            <p data-user>
              <ng-container
                *ngTemplateOutlet="line; context: { $implicit: one.in }"
              />
            </p>
          }
          @case ('heading') {
            <p
              class="message-heading"
              role="heading"
              [attr.aria-level]="one.level + 3"
              [attr.data-level]="one.level"
              data-user
            >
              <ng-container
                *ngTemplateOutlet="line; context: { $implicit: one.in }"
              />
            </p>
          }
          @case ('list') {
            @if (one.from === null) {
              <ul>
                <ng-container
                  *ngTemplateOutlet="items; context: { $implicit: one.items }"
                />
              </ul>
            } @else {
              <ol [attr.start]="one.from">
                <ng-container
                  *ngTemplateOutlet="items; context: { $implicit: one.items }"
                />
              </ol>
            }
          }
          @case ('code') {
            <pre data-user>{{ one.text }}</pre>
          }
          @case ('quote') {
            <blockquote>
              <ng-container
                *ngTemplateOutlet="parts; context: { $implicit: one.in }"
              />
            </blockquote>
          }
          @case ('table') {
            <div class="message-table">
              <table data-user>
                <thead>
                  <tr>
                    @for (cell of one.head; track $index) {
                      <th>
                        <ng-container
                          *ngTemplateOutlet="line; context: { $implicit: cell }"
                        />
                      </th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (row of one.rows; track $index) {
                    <tr>
                      @for (cell of row; track $index) {
                        <td>
                          <ng-container
                            *ngTemplateOutlet="
                              line;
                              context: { $implicit: cell }
                            "
                          />
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
          @case ('line') {
            <hr />
          }
          @case ('plain') {
            <p data-user>{{ one.text }}</p>
          }
        }
      }
    </ng-template>

    <ng-template #items let-all>
      @for (item of all; track $index) {
        <li>
          <ng-container
            *ngTemplateOutlet="parts; context: { $implicit: item }"
          />
        </li>
      }
    </ng-template>

    <ng-template #line let-all>
      @for (one of all; track $index) {
        @switch (one.is) {
          @case ('text') {
            <ng-container>{{ one.text }}</ng-container>
          }
          @case ('code') {
            <code>{{ one.text }}</code>
          }
          @case ('bold') {
            <strong>
              <ng-container
                *ngTemplateOutlet="line; context: { $implicit: one.in }"
              />
            </strong>
          }
          @case ('italic') {
            <em>
              <ng-container
                *ngTemplateOutlet="line; context: { $implicit: one.in }"
              />
            </em>
          }
        }
      }
    </ng-template>
  `,
})
export class Message {
  readonly text = input.required<string>();
  /** How many characters its end lacks. */
  readonly cut = input(0);
  protected readonly blocks = computed(() => parseText(this.text()).blocks);
  protected readonly cutWords = cutWords;
}
