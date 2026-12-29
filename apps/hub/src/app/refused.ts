import type { ErrorCode } from '@m-control/contracts';
import { MControlError } from '@m-control/core';

/**
 * What a use case throws when it says no. The client gets the code and the message, so the
 * message says what to do and never quotes what was sent. Any other error is a fault.
 */
export class Refused extends MControlError {
  constructor(
    public override readonly code: ErrorCode,
    message: string
  ) {
    super(message, code);
  }
}
