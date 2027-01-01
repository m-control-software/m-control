import { z } from 'zod';
import { Action } from './action.js';
import { Id } from './values.js';

/**
 * What all screens share. A hub has one of them, so they have a `hubId` and no `id`. Between the
 * two limits there is a rule that no shape can say: the alert limit is below the takeover limit.
 */
export const SharedSettings = z
  .object({
    hubId: Id,
    alertMin: z
      .int()
      .min(1)
      .max(1439)
      .describe(
        'The alert limit, in minutes. A wait bar has its mark here. Always below the takeover limit.'
      ),
    takeoverMin: z
      .int()
      .min(2)
      .max(1440)
      .describe('The takeover limit, in minutes. A wait bar is full here.'),
  })
  .describe('The settings that all screens of this hub share.');
export type SharedSettings = z.infer<typeof SharedSettings>;

/**
 * Optional fields, only in what the hub receives: one that is left out stays as it is. So a client
 * of today stays valid when there is a setting more.
 */
export const SettingsChange = Action.extend({
  alertMin: SharedSettings.shape.alertMin.optional(),
  takeoverMin: SharedSettings.shape.takeoverMin.optional(),
}).describe(
  'Names only the settings that it changes. For each of them the latest request wins. The hub refuses it when the alert limit would not be below the takeover limit after it.'
);
export type SettingsChange = z.infer<typeof SettingsChange>;

/** What a hub says until somebody changes it. */
export const SETTING_DEFAULTS = {
  alertMin: 10,
  takeoverMin: 30,
} as const satisfies Omit<SharedSettings, 'hubId'>;
