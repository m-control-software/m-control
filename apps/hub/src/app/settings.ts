import {
  SETTING_DEFAULTS,
  type SettingsChange,
  SharedSettings,
} from '@m-control/contracts';
import type { Board } from './board';
import { Refused } from './refused';

/** What the store has of the settings. */
export interface KeptSettings {
  /** The values of these settings, as JSON. One that nobody has changed is not there. */
  read(names: readonly string[]): Record<string, string>;
  /** All of them or none. They are on the disk when this returns. */
  write(values: Record<string, unknown>): void;
}

type Limits = Omit<SharedSettings, 'hubId'>;
export type SettingName = keyof Limits;
const NAMES = Object.keys(SETTING_DEFAULTS) as SettingName[];

export interface SettingsOptions {
  kept: KeptSettings;
  board: Pick<Board, 'putSettings'>;
  hubId: string;
  /** The store has a value that this hub cannot use. It uses the default, and leaves the value. */
  onNotUsed(name: SettingName): void;
  /** Only a test has other ones, as a later version could. */
  defaults?: Limits;
}

const cross = ({ alertMin, takeoverMin }: Limits) => alertMin >= takeoverMin;

/** The settings that all screens share: what a start makes of the store, and the one way to change them. */
export class Settings {
  private limits: Limits;

  constructor(private readonly options: SettingsOptions) {
    this.limits = this.read();
    this.show();
  }

  /**
   * The settings after the change. The store gets both limits, also the one that the change does
   * not name: a start can have replaced it with its default, and a later version can have another
   * default. So a restart finds what the screens show.
   */
  change({ alertMin, takeoverMin }: Partial<SettingsChange>): SharedSettings {
    if (alertMin !== undefined || takeoverMin !== undefined) {
      const next: Limits = {
        alertMin: alertMin ?? this.limits.alertMin,
        takeoverMin: takeoverMin ?? this.limits.takeoverMin,
      };
      if (cross(next))
        throw new Refused(
          'INVALID_REQUEST',
          'The alert limit has to be below the takeover limit, and after this change it would not be. Nothing was changed. Look at both limits as they are now, and choose again.'
        );
      // First, so that no screen ever shows what a restart would lose.
      this.options.kept.write({ ...next });
      this.limits = next;
      this.show();
    }
    return this.all();
  }

  private all(): SharedSettings {
    return { hubId: this.options.hubId, ...this.limits };
  }

  private show(): void {
    this.options.board.putSettings(this.all());
  }

  /** The store can be of another version, with other settings and other rules. */
  private read(): Limits {
    const { kept, onNotUsed, defaults = SETTING_DEFAULTS } = this.options;
    const found = kept.read(NAMES);
    const limits: Limits = { ...defaults };
    const odd = new Set<SettingName>();
    for (const name of NAMES) {
      if (!(name in found)) continue;
      const value = valueOf(name, found[name]);
      if (value === undefined) odd.add(name);
      else limits[name] = value;
    }
    const doCross = cross(limits);
    if (doCross) for (const name of NAMES) odd.add(name);
    odd.forEach(onNotUsed);
    return doCross ? { ...defaults } : limits;
  }
}

/** undefined: the contract of this version does not have such a value. */
function valueOf(name: SettingName, json: string): number | undefined {
  try {
    return SharedSettings.shape[name].parse(JSON.parse(json));
  } catch {
    return undefined;
  }
}
