// Entity builders with Home Assistant's attribute names and supported_features bits, so a plugin can be tested on
// realistic combinations (unavailable, missing features) without hand-written fixtures.
import type { HassEntity, JSONValue } from "@homatic/sdk";
import { MOCK_NOW, iso } from "./core.ts";

type Attrs = Record<string, JSONValue>;
/** Builder input: undefined attributes are left out. */
type Loose = Record<string, JSONValue | undefined>;
/** Common options of every builder: `state` overrides the computed state, `attributes` are merged last. */
export interface Base { state?: string; name?: string; attributes?: Attrs; unavailable?: boolean }

function entity(id: string, state: string, attrs: Loose, o: Base): HassEntity {
  const name = o.name ?? id.split(".")[1].replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  const t = iso(MOCK_NOW - 3600_000);
  const attributes: Attrs = { friendly_name: name, ...strip(attrs), ...(o.attributes ?? {}) };
  if (o.unavailable) return { entity_id: id, state: "unavailable", attributes: { friendly_name: name, restored: true, supported_features: attrs.supported_features ?? 0 }, last_changed: t, last_updated: t };
  return { entity_id: id, state: o.state ?? state, attributes, last_changed: t, last_updated: t };
}
const strip = (a: Record<string, JSONValue | undefined>) => Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined)) as Attrs;
const bits = (flags: Record<string, number>, on: readonly string[]) => on.reduce((n, f) => n | (flags[f] ?? 0), 0);

/** `homeassistant.components.*.EntityFeature` bits. */
export const FEATURES = {
  light: { EFFECT: 4, FLASH: 8, TRANSITION: 32 },
  climate: { TARGET_TEMPERATURE: 1, TARGET_TEMPERATURE_RANGE: 2, TARGET_HUMIDITY: 4, FAN_MODE: 8, PRESET_MODE: 16, SWING_MODE: 32, TURN_OFF: 128, TURN_ON: 256 },
  cover: { OPEN: 1, CLOSE: 2, SET_POSITION: 4, STOP: 8, OPEN_TILT: 16, CLOSE_TILT: 32, STOP_TILT: 64, SET_TILT_POSITION: 128 },
  vacuum: { PAUSE: 4, STOP: 8, RETURN_HOME: 16, FAN_SPEED: 32, BATTERY: 64, SEND_COMMAND: 256, LOCATE: 512, CLEAN_SPOT: 1024, MAP: 2048, STATE: 4096, START: 8192 },
  media_player: { PAUSE: 1, SEEK: 2, VOLUME_SET: 4, VOLUME_MUTE: 8, PREVIOUS_TRACK: 16, NEXT_TRACK: 32, TURN_ON: 128, TURN_OFF: 256, PLAY_MEDIA: 512, VOLUME_STEP: 1024, SELECT_SOURCE: 2048, STOP: 4096, CLEAR_PLAYLIST: 8192, PLAY: 16384, SHUFFLE_SET: 32768, SELECT_SOUND_MODE: 65536, BROWSE_MEDIA: 131072, REPEAT_SET: 262144, GROUPING: 524288 },
  weather: { FORECAST_DAILY: 1, FORECAST_HOURLY: 2, FORECAST_TWICE_DAILY: 4 },
} as const;

export interface LightOptions extends Base {
  on?: boolean;
  /** 0–255. */
  brightness?: number;
  color_mode?: "onoff" | "brightness" | "color_temp" | "hs" | "rgb" | "rgbw" | "xy";
  supported_color_modes?: string[];
  rgb?: [number, number, number];
  color_temp_kelvin?: number;
  effects?: string[];
}
export function light(id: string, o: LightOptions = {}): HassEntity {
  const on = o.on ?? true;
  const mode = o.color_mode ?? (o.rgb ? "rgb" : o.color_temp_kelvin ? "color_temp" : o.brightness !== undefined ? "brightness" : "onoff");
  const modes = o.supported_color_modes ?? (mode === "rgb" ? ["color_temp", "rgb"] : [mode]);
  const ct = modes.includes("color_temp");
  return entity(id, on ? "on" : "off", {
    supported_color_modes: modes,
    color_mode: on ? mode : null,
    brightness: on && mode !== "onoff" ? (o.brightness ?? 180) : null,
    rgb_color: on && o.rgb ? o.rgb : undefined,
    color_temp_kelvin: on && mode === "color_temp" ? (o.color_temp_kelvin ?? 3000) : undefined,
    min_color_temp_kelvin: ct ? 2000 : undefined,
    max_color_temp_kelvin: ct ? 6500 : undefined,
    effect_list: o.effects,
    supported_features: bits(FEATURES.light, o.effects ? ["EFFECT", "TRANSITION"] : ["TRANSITION"]),
  }, o);
}

export interface ClimateOptions extends Base {
  hvac_mode?: "off" | "heat" | "cool" | "heat_cool" | "auto" | "dry" | "fan_only";
  hvac_modes?: string[];
  current_temperature?: number;
  temperature?: number;
  hvac_action?: "off" | "heating" | "cooling" | "idle" | "drying" | "fan";
  preset_modes?: string[];
  preset_mode?: string;
  fan_modes?: string[];
  current_humidity?: number;
}
export function climate(id: string, o: ClimateOptions = {}): HassEntity {
  const mode = o.hvac_mode ?? "heat";
  const cur = o.current_temperature ?? 21.5, target = o.temperature ?? 22;
  const feats = ["TARGET_TEMPERATURE", "TURN_OFF", "TURN_ON", ...(o.preset_modes ? ["PRESET_MODE"] : []), ...(o.fan_modes ? ["FAN_MODE"] : [])];
  return entity(id, mode, {
    hvac_modes: o.hvac_modes ?? ["off", "heat"],
    min_temp: 7, max_temp: 35, target_temp_step: 0.5,
    current_temperature: cur, temperature: mode === "off" ? null : target,
    current_humidity: o.current_humidity,
    hvac_action: o.hvac_action ?? (mode === "off" ? "off" : cur < target - 0.2 ? "heating" : "idle"),
    preset_modes: o.preset_modes, preset_mode: o.preset_modes ? (o.preset_mode ?? o.preset_modes[0]) : undefined,
    fan_modes: o.fan_modes, fan_mode: o.fan_modes?.[0],
    supported_features: bits(FEATURES.climate, feats),
  }, o);
}

export interface CoverOptions extends Base {
  /** 0 (closed) – 100 (open); omit for an open/close-only cover. */
  position?: number;
  tilt?: number;
  device_class?: "awning" | "blind" | "curtain" | "damper" | "door" | "garage" | "gate" | "shade" | "shutter" | "window";
  moving?: "opening" | "closing";
}
export function cover(id: string, o: CoverOptions = {}): HassEntity {
  const pos = o.position;
  const state = o.moving ?? (pos === undefined ? "closed" : pos > 0 ? "open" : "closed");
  const feats = ["OPEN", "CLOSE", "STOP", ...(pos !== undefined ? ["SET_POSITION"] : []), ...(o.tilt !== undefined ? ["OPEN_TILT", "CLOSE_TILT", "SET_TILT_POSITION"] : [])];
  return entity(id, state, { current_position: pos, current_tilt_position: o.tilt, device_class: o.device_class, supported_features: bits(FEATURES.cover, feats) }, o);
}

export interface VacuumOptions extends Base {
  activity?: "cleaning" | "docked" | "idle" | "paused" | "returning" | "error";
  battery?: number;
  fan_speed?: string;
  fan_speed_list?: string[];
}
export function vacuum(id: string, o: VacuumOptions = {}): HassEntity {
  const speeds = o.fan_speed_list ?? ["quiet", "standard", "strong", "max"];
  return entity(id, o.activity ?? "docked", {
    battery_level: o.battery ?? 100, fan_speed: o.fan_speed ?? speeds[1], fan_speed_list: speeds,
    supported_features: bits(FEATURES.vacuum, ["PAUSE", "STOP", "RETURN_HOME", "FAN_SPEED", "BATTERY", "LOCATE", "CLEAN_SPOT", "STATE", "START", "SEND_COMMAND"]),
  }, o);
}

export interface MediaPlayerOptions extends Base {
  playback?: "off" | "on" | "idle" | "playing" | "paused" | "standby" | "buffering";
  title?: string;
  artist?: string;
  album?: string;
  volume?: number;
  muted?: boolean;
  duration?: number;
  position?: number;
  source?: string;
  source_list?: string[];
  /** Feature names of `FEATURES.media_player`; default: a typical speaker. */
  features?: (keyof typeof FEATURES.media_player)[];
}
export function mediaPlayer(id: string, o: MediaPlayerOptions = {}): HassEntity {
  const state = o.playback ?? "playing";
  const active = state === "playing" || state === "paused" || state === "buffering";
  const feats = o.features ?? ["PAUSE", "PLAY", "STOP", "SEEK", "VOLUME_SET", "VOLUME_MUTE", "PREVIOUS_TRACK", "NEXT_TRACK", "TURN_ON", "TURN_OFF", "SHUFFLE_SET", "REPEAT_SET", ...(o.source_list ? ["SELECT_SOURCE" as const] : [])];
  return entity(id, state, {
    volume_level: state === "off" ? undefined : (o.volume ?? 0.35), is_volume_muted: state === "off" ? undefined : (o.muted ?? false),
    media_content_type: active ? "music" : undefined,
    media_title: active ? (o.title ?? "Mock Song") : undefined,
    media_artist: active ? (o.artist ?? "Mock Artist") : undefined,
    media_album_name: active ? o.album : undefined,
    media_duration: active ? (o.duration ?? 215) : undefined,
    media_position: active ? (o.position ?? 42) : undefined,
    media_position_updated_at: active ? iso(MOCK_NOW) : undefined,
    shuffle: active ? false : undefined, repeat: active ? "off" : undefined,
    source: o.source, source_list: o.source_list,
    supported_features: bits(FEATURES.media_player, feats),
  }, o);
}

export interface WeatherOptions extends Base {
  condition?: string;
  temperature?: number;
  humidity?: number;
  wind_speed?: number;
  wind_bearing?: number;
  pressure?: number;
  forecasts?: ("daily" | "hourly" | "twice_daily")[];
}
export function weather(id: string, o: WeatherOptions = {}): HassEntity {
  const f = o.forecasts ?? ["daily", "hourly"];
  return entity(id, o.condition ?? "partlycloudy", {
    temperature: o.temperature ?? 18, temperature_unit: "°C", humidity: o.humidity ?? 62,
    pressure: o.pressure ?? 1016, pressure_unit: "hPa", wind_speed: o.wind_speed ?? 11, wind_speed_unit: "km/h",
    wind_bearing: o.wind_bearing ?? 225, precipitation_unit: "mm", visibility_unit: "km",
    supported_features: bits(FEATURES.weather, f.map((x) => `FORECAST_${x.toUpperCase()}`)),
  }, o);
}

export interface SensorOptions extends Base {
  unit?: string;
  device_class?: string;
  state_class?: "measurement" | "total" | "total_increasing";
}
export function sensor(id: string, value: number | string, o: SensorOptions = {}): HassEntity {
  return entity(id, String(value), { unit_of_measurement: o.unit, device_class: o.device_class, state_class: o.state_class ?? (typeof value === "number" ? "measurement" : undefined) }, o);
}

/** A battery percentage sensor (`device_class: battery`). */
export function battery(id: string, level: number, o: Base = {}): HassEntity {
  return sensor(id, level, { ...o, unit: "%", device_class: "battery" });
}

export function binarySensor(id: string, on: boolean, o: Base & { device_class?: string } = {}): HassEntity {
  return entity(id, on ? "on" : "off", { device_class: o.device_class }, o);
}

export function switchEntity(id: string, on: boolean, o: Base = {}): HassEntity {
  return entity(id, on ? "on" : "off", {}, o);
}

/** Turns builder results into an `entities` fixture. */
export function entities(...list: HassEntity[]): Record<string, HassEntity> {
  return Object.fromEntries(list.map((e) => [e.entity_id, e]));
}
