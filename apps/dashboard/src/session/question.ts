import { Component, input } from '@angular/core';
import type { ConversationCall } from '@m-control/contracts';
import { cutWords } from './words';

/** What an agent has asked, with all that it gives to choose from. None of it can be tapped: the answer goes to the agent. */
@Component({
  selector: 'mc-question',
  template: `
    @for (one of call().questions; track $index) {
      <div class="question" data-user>
        @if (one.heading) {
          <p class="question-heading">{{ one.heading }}</p>
        }
        <p class="question-text">{{ one.text }}</p>
        @if (one.choices.length > 0) {
          <ul>
            @for (choice of one.choices; track $index) {
              <li>
                <strong>{{ choice.label }}</strong>
                @if (choice.description) {
                  <span>{{ choice.description }}</span>
                }
              </li>
            }
          </ul>
        }
      </div>
    }
    @if (call().cut > 0) {
      <p>{{ cutWords(call().cut) }}</p>
    }
  `,
})
export class Question {
  readonly call = input.required<ConversationCall>();
  protected readonly cutWords = cutWords;
}
