// `mock`: deterministic entities and hook data for stories and tests (no real Home Assistant data).
import type { HassEntity } from "@homatic/sdk";
import * as core from "./core.ts";
import * as builders from "./entities.ts";
import { calendar, forecast, history, logbook, statistics } from "./data.ts";

export type * from "./data.ts";
export type { Base as EntityBaseOptions, ClimateOptions, CoverOptions, LightOptions, MediaPlayerOptions, SensorOptions, VacuumOptions, WeatherOptions } from "./entities.ts";

export const mock = {
  NOW: core.MOCK_NOW,
  seed: core.seed,
  wave: core.wave,
  energyRate: core.energyRate,
  energy: { SOLAR: core.SOLAR, GRID_IMPORT: core.GRID_IMPORT, GRID_EXPORT: core.GRID_EXPORT, GAS: core.GAS, WATER: core.WATER, DEVICES: core.DEVICES },
  FEATURES: builders.FEATURES,
  light: builders.light,
  climate: builders.climate,
  cover: builders.cover,
  vacuum: builders.vacuum,
  mediaPlayer: builders.mediaPlayer,
  weather: builders.weather,
  sensor: builders.sensor,
  battery: builders.battery,
  binarySensor: builders.binarySensor,
  switch: builders.switchEntity,
  entities: builders.entities,
  history,
  statistics,
  logbook,
  forecast: Object.assign(forecast, {
    daily: (id: string, entity?: HassEntity, now = core.MOCK_NOW) => forecast(id, { type: "daily", now }, entity) ?? [],
    hourly: (id: string, entity?: HassEntity, now = core.MOCK_NOW) => forecast(id, { type: "hourly", now }, entity) ?? [],
  }),
  calendar: { events: calendar },
};
