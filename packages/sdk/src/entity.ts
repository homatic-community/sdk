// Entity helpers every card needs: Home Assistant's default icon for an entity (by domain, device class and
// state, like the frontend draws it when the entity has no `icon`) and whether its state counts as "active".
import type { HassEntity } from "./store.ts";

type OnOff = readonly [on: string, off: string];

const BINARY: Record<string, OnOff> = {
  battery: ["mdi:battery-outline", "mdi:battery"],
  battery_charging: ["mdi:battery-charging", "mdi:battery"],
  carbon_monoxide: ["mdi:smoke-detector-alert", "mdi:smoke-detector"],
  cold: ["mdi:snowflake", "mdi:thermometer"],
  connectivity: ["mdi:check-network-outline", "mdi:close-network-outline"],
  door: ["mdi:door-open", "mdi:door-closed"],
  garage_door: ["mdi:garage-open", "mdi:garage"],
  gas: ["mdi:alert-circle", "mdi:check-circle"],
  heat: ["mdi:fire", "mdi:thermometer"],
  light: ["mdi:brightness-7", "mdi:brightness-5"],
  lock: ["mdi:lock-open", "mdi:lock"],
  moisture: ["mdi:water", "mdi:water-off"],
  motion: ["mdi:motion-sensor", "mdi:motion-sensor-off"],
  moving: ["mdi:arrow-right", "mdi:arrow-right"],
  occupancy: ["mdi:home", "mdi:home-outline"],
  opening: ["mdi:square-outline", "mdi:square"],
  plug: ["mdi:power-plug", "mdi:power-plug-off"],
  power: ["mdi:power", "mdi:power-off"],
  presence: ["mdi:home", "mdi:home-outline"],
  problem: ["mdi:alert-circle", "mdi:check-circle"],
  running: ["mdi:play", "mdi:stop"],
  safety: ["mdi:alert-circle", "mdi:check-circle"],
  smoke: ["mdi:smoke-detector-variant-alert", "mdi:smoke-detector-variant"],
  sound: ["mdi:music-note", "mdi:music-note-off"],
  tamper: ["mdi:alert-circle", "mdi:check-circle"],
  update: ["mdi:package-up", "mdi:package"],
  vibration: ["mdi:vibrate", "mdi:crop-portrait"],
  window: ["mdi:window-open", "mdi:window-closed"],
};

const SENSOR: Record<string, string> = {
  apparent_power: "mdi:flash", aqi: "mdi:air-filter", atmospheric_pressure: "mdi:thermometer-lines",
  carbon_dioxide: "mdi:molecule-co2", carbon_monoxide: "mdi:molecule-co", current: "mdi:current-ac",
  data_rate: "mdi:transmission-tower", data_size: "mdi:database", date: "mdi:calendar", distance: "mdi:arrow-left-right",
  duration: "mdi:progress-clock", energy: "mdi:lightning-bolt", energy_storage: "mdi:car-battery", frequency: "mdi:sine-wave",
  gas: "mdi:meter-gas", humidity: "mdi:water-percent", illuminance: "mdi:brightness-5", irradiance: "mdi:sun-wireless",
  moisture: "mdi:water-percent", monetary: "mdi:cash", nitrogen_dioxide: "mdi:molecule", ozone: "mdi:molecule",
  ph: "mdi:ph", pm1: "mdi:molecule", pm10: "mdi:molecule", pm25: "mdi:molecule", power: "mdi:flash",
  power_factor: "mdi:angle-acute", precipitation: "mdi:weather-rainy", precipitation_intensity: "mdi:weather-pouring",
  pressure: "mdi:gauge", reactive_power: "mdi:flash", signal_strength: "mdi:wifi", sound_pressure: "mdi:ear-hearing",
  speed: "mdi:speedometer", sulphur_dioxide: "mdi:molecule", temperature: "mdi:thermometer", timestamp: "mdi:clock",
  volatile_organic_compounds: "mdi:molecule", voltage: "mdi:sine-wave", volume: "mdi:car-coolant-level",
  volume_storage: "mdi:storage-tank", water: "mdi:water", weight: "mdi:weight", wind_speed: "mdi:weather-windy",
  enum: "mdi:eye",
};

const COVER: Record<string, OnOff> = {
  awning: ["mdi:awning-outline", "mdi:awning"], blind: ["mdi:blinds-open", "mdi:blinds"],
  curtain: ["mdi:curtains", "mdi:curtains-closed"], damper: ["mdi:circle", "mdi:circle-slice-8"],
  door: ["mdi:door-open", "mdi:door-closed"], garage: ["mdi:garage-open", "mdi:garage"],
  gate: ["mdi:gate-open", "mdi:gate"], shade: ["mdi:roller-shade", "mdi:roller-shade-closed"],
  shutter: ["mdi:window-shutter-open", "mdi:window-shutter"], window: ["mdi:window-open", "mdi:window-closed"],
};

const DOMAIN: Record<string, string | OnOff> = {
  air_quality: "mdi:air-filter", alarm_control_panel: "mdi:shield", alert: "mdi:alert", automation: ["mdi:robot", "mdi:robot-off"],
  button: "mdi:button-pointer", calendar: "mdi:calendar", camera: "mdi:video", climate: "mdi:thermostat",
  conversation: "mdi:forum-outline", counter: "mdi:counter", date: "mdi:calendar", datetime: "mdi:calendar-clock",
  device_tracker: ["mdi:account", "mdi:account-arrow-right"], event: "mdi:eye-check", fan: ["mdi:fan", "mdi:fan-off"],
  group: "mdi:google-circles-communities", homeassistant: "mdi:home-assistant", humidifier: ["mdi:air-humidifier", "mdi:air-humidifier-off"],
  image: "mdi:image", input_boolean: ["mdi:check-circle-outline", "mdi:close-circle-outline"], input_button: "mdi:button-pointer",
  input_datetime: "mdi:calendar-clock", input_number: "mdi:ray-vertex", input_select: "mdi:format-list-bulleted",
  input_text: "mdi:form-textbox", lawn_mower: "mdi:robot-mower", light: ["mdi:lightbulb", "mdi:lightbulb-off"],
  lock: ["mdi:lock-open-variant", "mdi:lock"], mailbox: "mdi:mailbox", media_player: ["mdi:cast-connected", "mdi:cast"],
  notify: "mdi:comment-alert", number: "mdi:ray-vertex", person: ["mdi:account", "mdi:account-arrow-right"],
  plant: "mdi:flower", remote: ["mdi:remote", "mdi:remote-off"], scene: "mdi:palette", schedule: "mdi:calendar-clock",
  script: "mdi:script-text", select: "mdi:format-list-bulleted", sensor: "mdi:eye", siren: ["mdi:bullhorn", "mdi:bullhorn-outline"],
  stt: "mdi:microphone-message", sun: ["mdi:white-balance-sunny", "mdi:weather-night"], switch: ["mdi:toggle-switch-variant", "mdi:toggle-switch-variant-off"],
  text: "mdi:form-textbox", time: "mdi:clock", timer: "mdi:timer-outline", todo: "mdi:clipboard-list", tts: "mdi:speaker-message",
  update: ["mdi:package-up", "mdi:package"], vacuum: "mdi:robot-vacuum", valve: ["mdi:valve-open", "mdi:valve-closed"],
  wake_word: "mdi:chat-sleep", water_heater: ["mdi:water-boiler", "mdi:water-boiler-off"], weather: "mdi:weather-partly-cloudy",
  zone: "mdi:map-marker-radius",
};

const WEATHER: Record<string, string> = {
  "clear-night": "mdi:weather-night", cloudy: "mdi:weather-cloudy", exceptional: "mdi:alert-circle-outline", fog: "mdi:weather-fog",
  hail: "mdi:weather-hail", lightning: "mdi:weather-lightning", "lightning-rainy": "mdi:weather-lightning-rainy",
  partlycloudy: "mdi:weather-partly-cloudy", pouring: "mdi:weather-pouring", rainy: "mdi:weather-rainy", snowy: "mdi:weather-snowy",
  "snowy-rainy": "mdi:weather-snowy-rainy", sunny: "mdi:weather-sunny", windy: "mdi:weather-windy", "windy-variant": "mdi:weather-windy-variant",
};

const ALARM: Record<string, string> = {
  armed_away: "mdi:shield-lock", armed_custom_bypass: "mdi:security", armed_home: "mdi:shield-home", armed_night: "mdi:shield-moon",
  armed_vacation: "mdi:shield-airplane", disarmed: "mdi:shield-off", pending: "mdi:shield-outline", triggered: "mdi:bell-ring",
  arming: "mdi:shield-outline", disarming: "mdi:shield-outline",
};

const INACTIVE = new Set(["off", "closed", "locked", "idle", "standby", "paused", "docked", "not_home", "disarmed", "unavailable", "unknown", "below_horizon", "jammed", "none"]);
/** Domains whose state is a value, not on/off: never "active". */
const VALUE_DOMAINS = new Set(["sensor", "input_number", "number", "input_text", "text", "input_select", "select", "input_datetime", "date", "time", "datetime", "counter", "weather", "button", "input_button", "scene", "event", "zone", "sun", "image", "calendar"]);

/**
 * Whether the entity is in an "on" state the way Home Assistant colours it: lights and switches on, covers open,
 * locks unlocked, media playing, climate heating/cooling, a person home… Value entities (sensors, numbers,
 * selects) are never active; `unavailable` and `unknown` never are.
 */
export function stateActive(e: HassEntity): boolean {
  const domain = e.entity_id.split(".")[0];
  if (VALUE_DOMAINS.has(domain)) return false;
  if (domain === "climate") return !["off", "unavailable", "unknown"].includes(e.state);
  if (domain === "media_player") return ["playing", "on", "buffering"].includes(e.state);
  if (domain === "vacuum") return ["cleaning", "returning", "on"].includes(e.state);
  if (domain === "alarm_control_panel") return e.state !== "disarmed" && !INACTIVE.has(e.state);
  if (domain === "timer") return e.state === "active";
  return !INACTIVE.has(e.state);
}

const battery = (level: number, charging: boolean) => {
  if (!Number.isFinite(level)) return "mdi:battery-unknown";
  const step = Math.round(Math.max(0, Math.min(100, level)) / 10) * 10;
  if (charging) return step <= 0 ? "mdi:battery-charging-outline" : step >= 100 ? "mdi:battery-charging-100" : `mdi:battery-charging-${step}`;
  return step <= 0 ? "mdi:battery-alert-variant-outline" : step >= 100 ? "mdi:battery" : `mdi:battery-${step}`;
};

/**
 * The icon Home Assistant would draw for the entity: its own `icon` attribute if set, else the default for its
 * domain, device class and state (a door that is open, a battery at 40 %, a light that is off). Always an
 * `mdi:` name.
 */
export function entityIcon(e: HassEntity): string {
  if (typeof e.attributes.icon === "string" && e.attributes.icon) return e.attributes.icon;
  const domain = e.entity_id.split(".")[0];
  const dc = typeof e.attributes.device_class === "string" ? e.attributes.device_class : "";
  const on = stateActive(e);
  switch (domain) {
    case "binary_sensor": {
      const pair = BINARY[dc];
      return pair ? pair[e.state === "on" ? 0 : 1] : e.state === "on" ? "mdi:checkbox-marked-circle" : "mdi:radiobox-blank";
    }
    case "sensor":
      if (dc === "battery") return battery(Number(e.state), false);
      return SENSOR[dc] ?? (typeof e.attributes.unit_of_measurement === "string" && /°[CF]/.test(e.attributes.unit_of_measurement) ? "mdi:thermometer" : "mdi:eye");
    case "cover": {
      const pair = COVER[dc] ?? ["mdi:window-shutter-open", "mdi:window-shutter"];
      return pair[["open", "opening", "closing"].includes(e.state) ? 0 : 1];
    }
    case "switch":
      if (dc === "outlet") return on ? "mdi:power-plug" : "mdi:power-plug-off";
      return on ? "mdi:toggle-switch-variant" : "mdi:toggle-switch-variant-off";
    case "media_player":
      if (dc === "tv") return on ? "mdi:television" : "mdi:television-off";
      if (dc === "speaker") return on ? "mdi:speaker" : "mdi:speaker-off";
      if (dc === "receiver") return "mdi:audio-video";
      return on ? "mdi:cast-connected" : "mdi:cast";
    case "weather":
      return WEATHER[e.state] ?? "mdi:weather-partly-cloudy";
    case "alarm_control_panel":
      return ALARM[e.state] ?? "mdi:shield";
    case "climate":
      return e.state === "heat" ? "mdi:fire" : e.state === "cool" ? "mdi:snowflake" : e.state === "off" ? "mdi:thermostat-off" : "mdi:thermostat";
    case "lock":
      return e.state === "jammed" ? "mdi:lock-alert" : e.state === "unlocked" || e.state === "open" ? "mdi:lock-open-variant" : "mdi:lock";
    case "person":
    case "device_tracker":
      return e.state === "not_home" ? "mdi:account-arrow-right" : "mdi:account";
  }
  const d = DOMAIN[domain];
  if (Array.isArray(d)) return d[on ? 0 : 1];
  return (d as string | undefined) ?? "mdi:bookmark";
}
