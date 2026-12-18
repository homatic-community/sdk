import { describe, expect, it } from "vitest";
import { entityIcon, stateActive } from "@homatic/sdk";
import { mock } from "@homatic/testing";

describe("entity helpers", () => {
  it("entityIcon follows domain, device class and state; the entity's own icon wins", () => {
    expect(entityIcon(mock.light("light.a", { on: true }))).toBe("mdi:lightbulb");
    expect(entityIcon(mock.light("light.a", { on: false }))).toBe("mdi:lightbulb-off");
    expect(entityIcon(mock.sensor("sensor.t", 21, { device_class: "temperature", unit: "°C" }))).toBe("mdi:thermometer");
    expect(entityIcon(mock.sensor("sensor.t", 21, { unit: "°C" }))).toBe("mdi:thermometer");
    expect(entityIcon(mock.battery("sensor.b", 38))).toBe("mdi:battery-40");
    expect(entityIcon(mock.binarySensor("binary_sensor.d", true, { device_class: "door" }))).toBe("mdi:door-open");
    expect(entityIcon(mock.binarySensor("binary_sensor.d", false, { device_class: "door" }))).toBe("mdi:door-closed");
    expect(entityIcon(mock.cover("cover.g", { device_class: "garage", position: 0 }))).toBe("mdi:garage");
    expect(entityIcon(mock.weather("weather.home"))).toMatch(/^mdi:weather-/);
    expect(entityIcon(mock.sensor("sensor.x", 1, { attributes: { icon: "mdi:cat" } }))).toBe("mdi:cat");
    expect(entityIcon(mock.sensor("foo.bar", 1))).toBe("mdi:bookmark");
  });

  it("stateActive: on-ish states only, never value entities or unavailable", () => {
    expect(stateActive(mock.light("light.a", { on: true }))).toBe(true);
    expect(stateActive(mock.light("light.a", { on: false }))).toBe(false);
    expect(stateActive(mock.light("light.a", { unavailable: true }))).toBe(false);
    expect(stateActive(mock.sensor("sensor.t", 21))).toBe(false);
    expect(stateActive(mock.climate("climate.c", { hvac_mode: "heat" }))).toBe(true);
    expect(stateActive(mock.mediaPlayer("media_player.tv", { playback: "paused" }))).toBe(false);
  });
});
