import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocationModule } from '../src/location.js';

type Success = (position: GeolocationPosition) => void;
type Failure = (error: GeolocationPositionError) => void;

function position(latitude = 6.1319, longitude = 1.2228, accuracy = 12, timestamp = Date.parse('2026-11-27T10:00:00.000Z')) {
  return { coords: { latitude, longitude, accuracy }, timestamp } as unknown as GeolocationPosition;
}

function stubBrowser(opts: {
  state?: PermissionState | null;
  getCurrentPosition?: (success: Success, failure: Failure, options?: PositionOptions) => void;
}) {
  const getCurrentPosition = vi.fn(opts.getCurrentPosition ?? ((success: Success) => success(position())));
  const permissions =
    opts.state === null ? undefined : { query: vi.fn(async () => ({ state: opts.state ?? 'granted' })) };
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition }, permissions });
  return { getCurrentPosition, permissions };
}

function buildDevice() {
  return { identify: vi.fn(async () => ({ recorded: true, action: 'ALLOW', riskScore: 0, visitorId: 'v-1' })) };
}

afterEach(() => vi.unstubAllGlobals());

describe('LocationModule.current', () => {
  it('returns null outside a browser (no navigator.geolocation)', async () => {
    vi.stubGlobal('navigator', undefined);
    expect(await new LocationModule(buildDevice() as never).current()).toBeNull();
    vi.stubGlobal('navigator', {});
    expect(await new LocationModule(buildDevice() as never).current()).toBeNull();
  });

  it('reads the position when the permission is already granted, high accuracy by default', async () => {
    const { getCurrentPosition } = stubBrowser({ state: 'granted' });
    const location = await new LocationModule(buildDevice() as never).current();

    expect(location).toEqual({
      latitude: 6.1319,
      longitude: 1.2228,
      accuracyMeters: 12,
      capturedAt: '2026-11-27T10:00:00.000Z',
    });
    expect(getCurrentPosition.mock.calls[0][2]).toEqual({ enableHighAccuracy: true, timeout: 1500, maximumAge: 0 });
  });

  it('passes timeoutMs and highAccuracy through', async () => {
    const { getCurrentPosition } = stubBrowser({ state: 'granted' });
    await new LocationModule(buildDevice() as never).current({ timeoutMs: 3000, highAccuracy: false });
    expect(getCurrentPosition.mock.calls[0][2]).toEqual({ enableHighAccuracy: false, timeout: 3000, maximumAge: 0 });
  });

  it('never prompts by default: returns null without calling geolocation when the permission is not granted', async () => {
    const { getCurrentPosition } = stubBrowser({ state: 'prompt' });
    expect(await new LocationModule(buildDevice() as never).current()).toBeNull();
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it('never prompts by default when the Permissions API is unavailable', async () => {
    const { getCurrentPosition } = stubBrowser({ state: null });
    expect(await new LocationModule(buildDevice() as never).current()).toBeNull();
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it('with requestPermission, reads the position (letting the browser prompt) when undecided', async () => {
    const { getCurrentPosition } = stubBrowser({ state: 'prompt' });
    const location = await new LocationModule(buildDevice() as never).current({ requestPermission: true });
    expect(location?.latitude).toBe(6.1319);
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it('never re-asks a denied permission, even with requestPermission', async () => {
    const { getCurrentPosition } = stubBrowser({ state: 'denied' });
    expect(await new LocationModule(buildDevice() as never).current({ requestPermission: true })).toBeNull();
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it('falls back to the cached position when no fresh fix arrives in time', async () => {
    const { getCurrentPosition } = stubBrowser({
      state: 'granted',
      getCurrentPosition: (success, failure, options) => {
        if (options?.maximumAge === Infinity) success(position(5.6, -0.2, 40));
        else failure({ code: 3, message: 'Timeout' } as GeolocationPositionError);
      },
    });
    const location = await new LocationModule(buildDevice() as never).current();
    expect(location).toMatchObject({ latitude: 5.6, longitude: -0.2, accuracyMeters: 40 });
    expect(getCurrentPosition).toHaveBeenCalledTimes(2);
  });

  it('returns null when neither a fresh nor a cached position exists', async () => {
    stubBrowser({ state: 'granted', getCurrentPosition: (_s, failure) => failure({ code: 2 } as GeolocationPositionError) });
    expect(await new LocationModule(buildDevice() as never).current()).toBeNull();
  });

  it('never throws when geolocation itself throws', async () => {
    stubBrowser({
      state: 'granted',
      getCurrentPosition: () => {
        throw new Error('boom');
      },
    });
    await expect(new LocationModule(buildDevice() as never).current()).resolves.toBeNull();
  });
});

describe('LocationModule.update', () => {
  it('sends the position with the device identify call and resolves to it', async () => {
    stubBrowser({ state: 'granted' });
    const device = buildDevice();
    const location = await new LocationModule(device as never).update({ externalCustomerId: 'cust-1' });

    expect(location?.latitude).toBe(6.1319);
    expect(device.identify).toHaveBeenCalledWith({ externalCustomerId: 'cust-1', location });
  });

  it('sends nothing and resolves to null without a position', async () => {
    stubBrowser({ state: 'prompt' });
    const device = buildDevice();
    expect(await new LocationModule(device as never).update({ externalCustomerId: 'cust-1' })).toBeNull();
    expect(device.identify).not.toHaveBeenCalled();
  });

  it('is a no-op returning null outside a browser', async () => {
    vi.stubGlobal('navigator', undefined);
    const device = buildDevice();
    expect(await new LocationModule(device as never).update({ externalCustomerId: 'cust-1' })).toBeNull();
    expect(device.identify).not.toHaveBeenCalled();
  });

  it('never throws when the identify call fails', async () => {
    stubBrowser({ state: 'granted' });
    const device = { identify: vi.fn(async () => Promise.reject(new Error('401'))) };
    await expect(new LocationModule(device as never).update({ externalCustomerId: 'cust-1' })).resolves.toBeNull();
  });
});

describe('Protegey.location', () => {
  it('is exposed on the client and is a no-op in Node.js (server usage)', async () => {
    const { Protegey } = await import('../src/index.js');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const protegey = new Protegey({ apiKey: 'k', baseUrl: 'https://api.example.test' });
    expect(protegey.location).toBeInstanceOf(LocationModule);
    expect(await protegey.location.update({ externalCustomerId: 'cust-1' })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
