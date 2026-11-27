import type { DeviceModule } from './device.js';
import type { GpsLocationInput } from './types.js';

/** Options for `location.current()` / `location.update()`. */
export interface LocationReadOptions {
  /** Show the browser's permission prompt when the user hasn't decided yet. Defaults to false:
   * the position is only read when the permission is already granted, so no prompt ever appears
   * unless you ask for it (ideally after your own explanation screen). A denied permission is
   * never re-asked. */
  requestPermission?: boolean;
  /** How long to wait for a fresh fix before falling back to the browser's cached position.
   * Defaults to 1500 ms. */
  timeoutMs?: number;
  /** Ask for a precise (GPS) fix. Defaults to true; pass false to save battery (Wi-Fi/cell). */
  highAccuracy?: boolean;
}

export interface UpdateLocationInput extends LocationReadOptions {
  /** Your own customer identifier — the position is attached to this customer's device. */
  externalCustomerId: string;
}

const DEFAULT_TIMEOUT_MS = 1500;
/** Extra time a pending permission prompt may take before we give up (some browsers never call
 * back when the prompt is dismissed). */
const PROMPT_GRACE_MS = 60_000;

type Geo = Pick<Geolocation, 'getCurrentPosition'>;

function browserGeolocation(): Geo | null {
  if (typeof navigator === 'undefined' || navigator === null) return null;
  const geo = (navigator as Navigator & { geolocation?: Geo }).geolocation;
  return geo && typeof geo.getCurrentPosition === 'function' ? geo : null;
}

/** 'granted' | 'prompt' | 'denied', or null when the Permissions API can't tell. */
async function permissionState(): Promise<PermissionState | null> {
  try {
    const permissions = (navigator as Navigator & { permissions?: Permissions }).permissions;
    if (!permissions || typeof permissions.query !== 'function') return null;
    const status = await permissions.query({ name: 'geolocation' as PermissionName });
    return status.state;
  } catch {
    return null;
  }
}

function readPosition(geo: Geo, options: PositionOptions, guardMs: number): Promise<GeolocationPosition | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (position: GeolocationPosition | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      resolve(position);
    };
    const guard = setTimeout(() => finish(null), guardMs);
    try {
      geo.getCurrentPosition(
        (position) => finish(position),
        () => finish(null),
        options,
      );
    } catch {
      finish(null);
    }
  });
}

function toLocation(position: GeolocationPosition): GpsLocationInput | null {
  const { latitude, longitude, accuracy } = position.coords;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const location: GpsLocationInput = { latitude, longitude };
  if (Number.isFinite(accuracy) && accuracy >= 0) location.accuracyMeters = accuracy;
  if (Number.isFinite(position.timestamp)) location.capturedAt = new Date(position.timestamp).toISOString();
  return location;
}

/**
 * Browser location. In production your backend reports transactions server-to-server; the app's
 * only job is to keep Protegey up to date with the customer's last device position, which a
 * transaction of the same customer within ~15 minutes reuses.
 *
 * Never throws: outside a browser (Node.js), without the permission, or when no fix arrives in
 * time, it resolves to `null` and nothing is sent.
 */
export class LocationModule {
  constructor(private readonly device: Pick<DeviceModule, 'identify'>) {}

  /** Reads the device position, or `null`. Sends nothing. */
  async current(options: LocationReadOptions = {}): Promise<GpsLocationInput | null> {
    try {
      const geo = browserGeolocation();
      if (!geo) return null;

      const requestPermission = options.requestPermission ?? false;
      const timeoutMs = Math.max(0, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
      const state = await permissionState();
      if (state === 'denied') return null;
      // Without the Permissions API we can't know whether reading would prompt — don't risk it.
      if (!requestPermission && state !== 'granted') return null;

      const guardMs = timeoutMs + (state === 'granted' ? 1_000 : PROMPT_GRACE_MS);
      const fresh = await readPosition(
        geo,
        { enableHighAccuracy: options.highAccuracy ?? true, timeout: timeoutMs, maximumAge: 0 },
        guardMs,
      );
      // No fresh fix in time: fall back to the browser's last cached position, if any.
      const position = fresh ?? (await readPosition(geo, { maximumAge: Infinity, timeout: 0 }, 1_000));
      return position ? toLocation(position) : null;
    } catch {
      return null;
    }
  }

  /**
   * Reads the device position and sends it to Protegey with the device identify call
   * (`POST /partner-api/device-events`). Resolves to the location sent, or `null` when there was
   * no position or the call failed — it never throws.
   */
  async update(input: UpdateLocationInput): Promise<GpsLocationInput | null> {
    try {
      const { externalCustomerId, ...options } = input;
      const location = await this.current(options);
      if (!location) return null;
      await this.device.identify({ externalCustomerId, location });
      return location;
    } catch {
      return null;
    }
  }
}
