import { z } from 'zod';

export const Id = z.uuid().describe('Compare it, and read nothing from it.');

/** Always in UTC, with a `Z`. */
export const Time = z.iso.datetime().describe('ISO 8601 in UTC.');
