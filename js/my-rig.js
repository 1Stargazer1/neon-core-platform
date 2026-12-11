(function (global) {
  "use strict";

  var STORAGE_KEY = "neon-core.my-rig.v1";
  var SCHEMA_VERSION = 1;
  var EXPORT_FORMAT = "neoncore-my-rig-profile";
  var MAX_STORAGE_CHARS = 512 * 1024;
  var MAX_IMPORT_BYTES = 128 * 1024;
  var MAX_PROFILES = 50;
  var MAX_GRAPHICS_DEVICES = 8;
  var MAX_STORAGE_DEVICES = 16;
  var MAX_DISPLAYS = 8;
  var API_NAMES = [
    "DirectX 9.0c",
    "DirectX 10",
    "DirectX 11",
    "DirectX 12",
    "OpenGL 2",
    "OpenGL 2.1",
    "Vulkan",
    "Metal"
  ];
  var idSequence = 0;

  function isArray(value) {
    return Object.prototype.toString.call(value) === "[object Array]";
  }

  function isObject(value) {
    return value !== null && typeof value === "object" && !isArray(value);
  }

  function hasOwn(value, key) {
    return Object.prototype.hasOwnProperty.call(value, key);
  }

  function clone(value) {
    var result;
    var key;
    var index;
    if (value === null || typeof value !== "object") return value;
    if (isArray(value)) {
      result = [];
      for (index = 0; index < value.length; index += 1) result.push(clone(value[index]));
      return result;
    }
    result = {};
    for (key in value) {
      if (hasOwn(value, key)) result[key] = clone(value[key]);
    }
    return result;
  }

  function contains(values, value) {
    var index;
    for (index = 0; index < values.length; index += 1) {
      if (values[index] === value) return true;
    }
    return false;
  }

  function hasOnlyKeys(value, keys) {
    var key;
    for (key in value) {
      if (hasOwn(value, key) && !contains(keys, key)) return false;
    }
    return true;
  }

  function validIdentifier(value) {
    return typeof value === "string" && value.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value);
  }

  function validDeviceId(value) {
    return typeof value === "string" && value.length <= 80 && /^[a-z0-9_-]+$/i.test(value);
  }

  function validText(value, maxLength, nullable) {
    if (nullable && value === null) return true;
    return typeof value === "string" && value.length <= maxLength && value.replace(/^\s+|\s+$/g, "").length > 0;
  }

  function utf8ByteLength(value) {
    var bytes = 0;
    var index;
    var code;
    for (index = 0; index < value.length; index += 1) {
      code = value.charCodeAt(index);
      if (code <= 0x7f) bytes += 1;
      else if (code <= 0x7ff) bytes += 2;
      else if (code >= 0xd800 && code <= 0xdbff &&
          index + 1 < value.length && value.charCodeAt(index + 1) >= 0xdc00 &&
          value.charCodeAt(index + 1) <= 0xdfff) {
        bytes += 4;
        index += 1;
      } else bytes += 3;
    }
    return bytes;
  }

  function validNullableNumber(value, integer, allowZero) {
    if (value === null) return true;
    if (typeof value !== "number" || !isFinite(value)) return false;
    if (integer && Math.floor(value) !== value) return false;
    return allowZero ? value >= 0 : value > 0;
  }

  function validDate(value) {
    var match;
    var year;
    var month;
    var day;
    var daysInMonth;
    if (typeof value !== "string") return false;
    match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?Z$/);
    if (!match) return false;
    year = Number(match[1]);
    month = Number(match[2]);
    day = Number(match[3]);
    if (year < 1 || month < 1 || month > 12 ||
        Number(match[4]) > 23 || Number(match[5]) > 59 || Number(match[6]) > 59) return false;
    daysInMonth = [31, (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) ? 29 : 28,
      31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return day >= 1 && day <= daysInMonth[month - 1];
  }

  function dateOrderValue(value) {
    var match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/);
    var milliseconds;
    if (!match) return "";
    milliseconds = ((match[7] || "") + "000").slice(0, 3);
    return match[1] + match[2] + match[3] + match[4] + match[5] + match[6] + milliseconds;
  }

  function validNullableEnum(value, values) {
    return value === null || contains(values, value);
  }

  function validCapabilities(capabilities) {
    var index;
    var apiName;
    if (!isObject(capabilities) ||
        !hasOnlyKeys(capabilities, ["graphicsApis", "metal", "shaderModel", "drivers"])) return false;
    if (!isObject(capabilities.graphicsApis) || !hasOnlyKeys(capabilities.graphicsApis, API_NAMES)) return false;
    for (index = 0; index < API_NAMES.length; index += 1) {
      apiName = API_NAMES[index];
      if (!contains(["supported", "not-supported", "unknown"], capabilities.graphicsApis[apiName])) return false;
    }
    if (!contains(["supported", "not-supported", "unknown"], capabilities.metal) ||
        !contains(["yes", "no", "unknown"], capabilities.drivers)) return false;
    if (!validNullableNumber(capabilities.shaderModel, false, false) &&
        !(typeof capabilities.shaderModel === "string" && /^\d+(?:\.\d+)*$/.test(capabilities.shaderModel) &&
          capabilities.shaderModel.length <= 20)) return false;
    return true;
  }

  function validProcessor(processor) {
    var specs = processor && processor.userSpecifications;
    var numericFields = [
      ["physicalCores", true],
      ["performanceCores", true],
      ["efficiencyCores", true],
      ["threads", true],
      ["baseClockMHz", false],
      ["boostClockMHz", false],
      ["cacheMB", false]
    ];
    var index;
    if (!isObject(processor) || !hasOnlyKeys(processor, ["catalogueId", "manualModel", "userSpecifications"])) return false;
    if (processor.catalogueId !== null && !validIdentifier(processor.catalogueId)) return false;
    if (!validText(processor.manualModel, 120, true) ||
        (processor.manualModel !== null && processor.manualModel.length === 0)) return false;
    if (!isObject(specs) || !hasOnlyKeys(specs, [
      "physicalCores", "performanceCores", "efficiencyCores", "threads",
      "baseClockMHz", "boostClockMHz", "cacheMB"
    ])) return false;
    for (index = 0; index < numericFields.length; index += 1) {
      if (!hasOwn(specs, numericFields[index][0]) ||
          !validNullableNumber(specs[numericFields[index][0]], numericFields[index][1], false)) return false;
    }
    return true;
  }

  function validGraphics(graphics) {
    var ids = {};
    var index;
    var device;
    if (!isObject(graphics) || !hasOnlyKeys(graphics, ["devices"]) ||
        !isArray(graphics.devices) || graphics.devices.length > MAX_GRAPHICS_DEVICES) return false;
    for (index = 0; index < graphics.devices.length; index += 1) {
      device = graphics.devices[index];
      if (!isObject(device) || !hasOnlyKeys(device, [
        "id", "catalogueId", "manualModel", "role", "vramGB", "capabilities"
      ])) return false;
      if (!validDeviceId(device.id) || ids["$" + device.id]) return false;
      ids["$" + device.id] = true;
      if (device.catalogueId !== null && !validIdentifier(device.catalogueId)) return false;
      if (!validText(device.manualModel, 120, true) ||
          (device.manualModel !== null && device.manualModel.length === 0)) return false;
      if (!contains(["dedicated", "integrated", "unknown"], device.role) ||
          !validNullableNumber(device.vramGB, false, false) ||
          !validCapabilities(device.capabilities)) return false;
    }
    return true;
  }

  function validMemory(memory) {
    return isObject(memory) && hasOnlyKeys(memory, ["capacityGB", "type", "speedMTs"]) &&
      validNullableNumber(memory.capacityGB, false, false) &&
      contains(["unknown", "DDR3", "DDR4", "DDR5", "LPDDR4", "LPDDR5", "LPDDR5X", "unified", "other"], memory.type) &&
      validNullableNumber(memory.speedMTs, false, false);
  }

  function validStorage(storage) {
    var ids = {};
    var index;
    var device;
    var total;
    var available;
    if (!isObject(storage) || !hasOnlyKeys(storage, ["devices", "gameInstallStorageId"]) ||
        !isArray(storage.devices) || storage.devices.length > MAX_STORAGE_DEVICES) return false;
    for (index = 0; index < storage.devices.length; index += 1) {
      device = storage.devices[index];
      if (!isObject(device) || !hasOnlyKeys(device, [
        "id", "label", "technology", "totalCapacityGB", "availableCapacityGB", "intendedForGames"
      ])) return false;
      if (!validDeviceId(device.id) || ids["$" + device.id] ||
          !validText(device.label, 80, false) ||
          !contains(["unknown", "ssd", "nvme", "hdd", "emmc", "other"], device.technology) ||
          !validNullableNumber(device.totalCapacityGB, false, false) ||
          !validNullableNumber(device.availableCapacityGB, false, false) ||
          typeof device.intendedForGames !== "boolean") return false;
      ids["$" + device.id] = true;
      total = device.totalCapacityGB;
      available = device.availableCapacityGB;
      if (total !== null && available !== null && available > total) return false;
    }
    return storage.gameInstallStorageId === null ||
      (validDeviceId(storage.gameInstallStorageId) && !!ids["$" + storage.gameInstallStorageId]);
  }

  function validDisplay(display) {
    var ids = {};
    var index;
    var device;
    if (!isObject(display) || !hasOnlyKeys(display, [
      "widthPx", "heightPx", "refreshRateHz", "additionalDisplays"
    ]) || !isArray(display.additionalDisplays) || display.additionalDisplays.length > MAX_DISPLAYS) return false;
    if (!validNullableNumber(display.widthPx, true, false) ||
        !validNullableNumber(display.heightPx, true, false) ||
        !validNullableNumber(display.refreshRateHz, false, false)) return false;
    if ((display.widthPx === null) !== (display.heightPx === null)) return false;
    for (index = 0; index < display.additionalDisplays.length; index += 1) {
      device = display.additionalDisplays[index];
      if (!isObject(device) || !hasOnlyKeys(device, ["id", "widthPx", "heightPx", "refreshRateHz"]) ||
          !validDeviceId(device.id) || ids["$" + device.id] ||
          !validNullableNumber(device.widthPx, true, false) ||
          !validNullableNumber(device.heightPx, true, false) ||
          !validNullableNumber(device.refreshRateHz, false, false) ||
          (device.widthPx === null) !== (device.heightPx === null)) return false;
      ids["$" + device.id] = true;
    }
    return true;
  }

  function validateProfile(profile) {
    var profileKeys = [
      "id", "name", "deviceCategory", "operatingSystem", "osVersion", "architecture",
      "processor", "graphics", "memory", "storage", "display", "optional",
      "createdAt", "modifiedAt"
    ];
    var optional = profile && profile.optional;
    if (!isObject(profile) || !hasOnlyKeys(profile, profileKeys)) return { valid: false, error: "Profile has an invalid shape." };
    if (!validIdentifier(profile.id) || !validText(profile.name, 60, false)) {
      return { valid: false, error: "Profile ID or name is invalid." };
    }
    if (!contains(["desktop", "laptop", "handheld", "mac"], profile.deviceCategory) ||
        !contains(["windows", "linux", "macos", "steam-deck", "other", "unknown"], profile.operatingSystem) ||
        !contains(["x86", "x86_64", "arm64", "unknown"], profile.architecture)) {
      return { valid: false, error: "Profile device category, operating system, or architecture is invalid." };
    }
    if (!validText(profile.osVersion, 120, true) ||
        (profile.osVersion !== null && profile.osVersion.length === 0)) {
      return { valid: false, error: "Operating-system version must be text or unknown." };
    }
    if (!validDate(profile.createdAt) || !validDate(profile.modifiedAt) ||
        dateOrderValue(profile.modifiedAt) < dateOrderValue(profile.createdAt)) {
      return { valid: false, error: "Profile creation or modification date is invalid." };
    }
    if (!validProcessor(profile.processor) || !validGraphics(profile.graphics) ||
        !validMemory(profile.memory) || !validStorage(profile.storage) ||
        !validDisplay(profile.display)) {
      return { valid: false, error: "One or more profile specifications are invalid." };
    }
    if (!isObject(optional) || !hasOnlyKeys(optional, ["motherboard", "powerSupplyW", "coolingConfiguration"]) ||
        !validText(optional.motherboard, 120, true) ||
        (optional.motherboard !== null && optional.motherboard.length === 0) ||
        !validNullableNumber(optional.powerSupplyW, false, false) ||
        !validText(optional.coolingConfiguration, 240, true) ||
        (optional.coolingConfiguration !== null && optional.coolingConfiguration.length === 0)) {
      return { valid: false, error: "Optional profile specifications are invalid." };
    }
    return { valid: true, error: null };
  }

  function blankCapabilities() {
    var graphicsApis = {};
    var index;
    for (index = 0; index < API_NAMES.length; index += 1) graphicsApis[API_NAMES[index]] = "unknown";
    return {
      graphicsApis: graphicsApis,
      metal: "unknown",
      shaderModel: null,
      drivers: "unknown"
    };
  }

  function blankProfile(name) {
    return {
      id: null,
      name: name || "",
      deviceCategory: "desktop",
      operatingSystem: "unknown",
      osVersion: null,
      architecture: "unknown",
      processor: {
        catalogueId: null,
        manualModel: null,
        userSpecifications: {
          physicalCores: null,
          performanceCores: null,
          efficiencyCores: null,
          threads: null,
          baseClockMHz: null,
          boostClockMHz: null,
          cacheMB: null
        }
      },
      graphics: { devices: [] },
      memory: { capacityGB: null, type: "unknown", speedMTs: null },
      storage: { devices: [], gameInstallStorageId: null },
      display: {
        widthPx: null,
        heightPx: null,
        refreshRateHz: null,
        additionalDisplays: []
      },
      optional: {
        motherboard: null,
        powerSupplyW: null,
        coolingConfiguration: null
      },
      createdAt: null,
      modifiedAt: null
    };
  }

  function defaultIdFactory(prefix) {
    var cryptoApi = global.crypto || global.msCrypto;
    var random;
    idSequence += 1;
    if (cryptoApi && typeof cryptoApi.randomUUID === "function") {
      return prefix + "-" + cryptoApi.randomUUID();
    }
    random = Math.random().toString(36).slice(2);
    return prefix + "-" + (new Date().getTime()).toString(36) + "-" + idSequence.toString(36) + "-" + random;
  }

  function defaultClock() {
    return new Date().toISOString();
  }

  function safeError(error, fallback) {
    return error && typeof error.message === "string" && error.message
      ? error.message
      : fallback;
  }

  function createManager(storage, idFactory, clock) {
    var explicitStorage = arguments.length > 0;
    var makeId = typeof idFactory === "function" ? idFactory : defaultIdFactory;
    var now = typeof clock === "function" ? clock : defaultClock;

    function getStorage() {
      if (explicitStorage) return storage;
      try {
        return global.localStorage;
      } catch (error) {
        return null;
      }
    }

    function emptyState() {
      return {
        schemaVersion: SCHEMA_VERSION,
        activeProfileId: null,
        profiles: []
      };
    }

    function validateState(state) {
      var index;
      var seen = {};
      if (!isObject(state) || !hasOnlyKeys(state, ["schemaVersion", "activeProfileId", "profiles"]) ||
          state.schemaVersion !== SCHEMA_VERSION || !isArray(state.profiles) ||
          state.profiles.length > MAX_PROFILES) return "Saved profiles have an unsupported or invalid structure.";
      for (index = 0; index < state.profiles.length; index += 1) {
        if (!validateProfile(state.profiles[index]).valid || seen["$" + state.profiles[index].id]) {
          return "Saved profiles contain an invalid or duplicate record. Existing data was preserved.";
        }
        seen["$" + state.profiles[index].id] = true;
      }
      if (state.activeProfileId !== null && !seen["$" + state.activeProfileId]) {
        return "The active profile reference is invalid. Existing data was preserved.";
      }
      return null;
    }

    function readState() {
      var currentStorage = getStorage();
      var raw;
      var parsed;
      var validationError;
      if (!currentStorage || typeof currentStorage.getItem !== "function" ||
          typeof currentStorage.setItem !== "function") {
        return {
          ok: false,
          available: false,
          readOnly: true,
          error: "Browser storage is unavailable. No profile changes were made.",
          profiles: [],
          activeProfileId: null
        };
      }
      try {
        raw = currentStorage.getItem(STORAGE_KEY);
      } catch (error) {
        return {
          ok: false,
          available: false,
          readOnly: true,
          error: "Saved profiles could not be read: " + safeError(error, "storage access failed."),
          profiles: [],
          activeProfileId: null
        };
      }
      if (raw === null || raw === undefined) {
        parsed = emptyState();
      } else {
        if (typeof raw !== "string" || raw.length > MAX_STORAGE_CHARS) {
          return {
            ok: false,
            available: true,
            readOnly: true,
            error: "Saved profile data is too large or malformed. Existing data was preserved.",
            profiles: [],
            activeProfileId: null
          };
        }
        try {
          parsed = JSON.parse(raw);
        } catch (error) {
          return {
            ok: false,
            available: true,
            readOnly: true,
            error: "Saved profile data is corrupted and was not overwritten.",
            profiles: [],
            activeProfileId: null
          };
        }
        if (!isObject(parsed) || parsed.schemaVersion !== SCHEMA_VERSION) {
          return {
            ok: false,
            available: true,
            readOnly: true,
            error: "Saved profiles use an unsupported schema version and were not overwritten.",
            profiles: [],
            activeProfileId: null
          };
        }
      }
      validationError = validateState(parsed);
      if (validationError) {
        return {
          ok: false,
          available: true,
          readOnly: true,
          error: validationError,
          profiles: [],
          activeProfileId: null
        };
      }
      return {
        ok: true,
        available: true,
        readOnly: false,
        error: null,
        schemaVersion: parsed.schemaVersion,
        profiles: clone(parsed.profiles),
        activeProfileId: parsed.activeProfileId
      };
    }

    function stateFromRead(read) {
      return {
        schemaVersion: SCHEMA_VERSION,
        activeProfileId: read.activeProfileId,
        profiles: clone(read.profiles)
      };
    }

    function writeState(state) {
      var currentStorage = getStorage();
      var stateError = validateState(state);
      if (stateError) return { ok: false, error: stateError };
      if (!currentStorage || typeof currentStorage.setItem !== "function") {
        return { ok: false, error: "Browser storage is unavailable. No profile changes were made." };
      }
      try {
        currentStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (error) {
        return {
          ok: false,
          error: "Profiles could not be saved: " + safeError(error, "storage limit or access error.") +
            " Existing saved profiles were not intentionally replaced."
        };
      }
      return { ok: true, state: clone(state) };
    }

    function cloneStateWith(read) {
      if (!read.ok) return { ok: false, error: read.error, state: read };
      return { ok: true, state: stateFromRead(read) };
    }

    function findProfile(state, id) {
      var index;
      for (index = 0; index < state.profiles.length; index += 1) {
        if (state.profiles[index].id === id) return { profile: state.profiles[index], index: index };
      }
      return null;
    }

    function createUniqueId(prefix, state) {
      var id;
      var attempt;
      var exists;
      for (attempt = 0; attempt < 20; attempt += 1) {
        id = makeId(prefix);
        exists = false;
        if (prefix === "profile") {
          for (var index = 0; index < state.profiles.length; index += 1) {
            if (state.profiles[index].id === id) exists = true;
          }
        }
        if (!exists && validDeviceId(id)) return id;
      }
      return null;
    }

    function setTimestamps(profile, createdAt, modifiedAt) {
      profile.createdAt = createdAt;
      profile.modifiedAt = modifiedAt;
      return profile;
    }

    function createProfile(input) {
      var read = readState();
      var state;
      var profile;
      var id;
      var timestamp;
      var validation;
      var written;
      if (!read.ok) return { ok: false, error: read.error, state: read };
      state = stateFromRead(read);
      if (state.profiles.length >= MAX_PROFILES) {
        return { ok: false, error: "The profile limit has been reached.", state: read };
      }
      id = createUniqueId("profile", state);
      if (!id) return { ok: false, error: "A unique profile identifier could not be created.", state: read };
      timestamp = now();
      profile = blankProfile();
      if (isObject(input)) {
        for (var key in input) {
          if (hasOwn(input, key) && key !== "id" && key !== "createdAt" && key !== "modifiedAt") {
            profile[key] = clone(input[key]);
          }
        }
      }
      profile.id = id;
      setTimestamps(profile, timestamp, timestamp);
      validation = validateProfile(profile);
      if (!validation.valid) return { ok: false, error: validation.error, state: read };
      state.profiles.push(profile);
      state.activeProfileId = profile.id;
      written = writeState(state);
      return written.ok
        ? { ok: true, profile: clone(profile), state: written.state }
        : { ok: false, error: written.error, state: read };
    }

    function updateProfile(id, input) {
      var read = readState();
      var state;
      var existing;
      var profile;
      var validation;
      var written;
      if (!read.ok) return { ok: false, error: read.error, state: read };
      state = stateFromRead(read);
      existing = findProfile(state, id);
      if (!existing) return { ok: false, error: "The selected profile no longer exists.", state: read };
      if (!isObject(input)) return { ok: false, error: "Profile updates must be an object.", state: read };
      profile = clone(input);
      profile.id = existing.profile.id;
      profile.createdAt = existing.profile.createdAt;
      profile.modifiedAt = now();
      validation = validateProfile(profile);
      if (!validation.valid) return { ok: false, error: validation.error, state: read };
      state.profiles[existing.index] = profile;
      written = writeState(state);
      return written.ok
        ? { ok: true, profile: clone(profile), state: written.state }
        : { ok: false, error: written.error, state: read };
    }

    function renameProfile(id, name) {
      var read = readState();
      var state;
      var existing;
      var profile;
      var validation;
      var written;
      if (!read.ok) return { ok: false, error: read.error, state: read };
      state = stateFromRead(read);
      existing = findProfile(state, id);
      if (!existing) return { ok: false, error: "The selected profile no longer exists.", state: read };
      profile = clone(existing.profile);
      profile.name = name;
      profile.modifiedAt = now();
      validation = validateProfile(profile);
      if (!validation.valid) return { ok: false, error: validation.error, state: read };
      state.profiles[existing.index] = profile;
      written = writeState(state);
      return written.ok
        ? { ok: true, profile: clone(profile), state: written.state }
        : { ok: false, error: written.error, state: read };
    }

    function duplicateProfile(id, newName) {
      var read = readState();
      var state;
      var existing;
      var profile;
      var idMap = {};
      var index;
      var oldId;
      var newDeviceId;
      var newProfileId;
      var timestamp;
      var validation;
      var written;
      if (!read.ok) return { ok: false, error: read.error, state: read };
      state = stateFromRead(read);
      existing = findProfile(state, id);
      if (!existing) return { ok: false, error: "The selected profile no longer exists.", state: read };
      if (state.profiles.length >= MAX_PROFILES) {
        return { ok: false, error: "The profile limit has been reached.", state: read };
      }
      newProfileId = createUniqueId("profile", state);
      if (!newProfileId) return { ok: false, error: "A unique profile identifier could not be created.", state: read };
      profile = clone(existing.profile);
      profile.id = newProfileId;
      profile.name = newName || (existing.profile.name + " copy").slice(0, 60);
      timestamp = now();
      setTimestamps(profile, timestamp, timestamp);
      for (index = 0; index < profile.graphics.devices.length; index += 1) {
        oldId = profile.graphics.devices[index].id;
        newDeviceId = createUniqueId("gpu", state);
        if (!newDeviceId) return { ok: false, error: "A unique graphics-device identifier could not be created.", state: read };
        idMap["$" + oldId] = newDeviceId;
        profile.graphics.devices[index].id = newDeviceId;
      }
      for (index = 0; index < profile.storage.devices.length; index += 1) {
        oldId = profile.storage.devices[index].id;
        newDeviceId = createUniqueId("drive", state);
        if (!newDeviceId) return { ok: false, error: "A unique storage-device identifier could not be created.", state: read };
        idMap["$" + oldId] = newDeviceId;
        profile.storage.devices[index].id = newDeviceId;
      }
      for (index = 0; index < profile.display.additionalDisplays.length; index += 1) {
        oldId = profile.display.additionalDisplays[index].id;
        newDeviceId = createUniqueId("display", state);
        if (!newDeviceId) return { ok: false, error: "A unique display identifier could not be created.", state: read };
        idMap["$" + oldId] = newDeviceId;
        profile.display.additionalDisplays[index].id = newDeviceId;
      }
      if (profile.storage.gameInstallStorageId !== null) {
        profile.storage.gameInstallStorageId = idMap["$" + profile.storage.gameInstallStorageId];
      }
      validation = validateProfile(profile);
      if (!validation.valid) return { ok: false, error: validation.error, state: read };
      state.profiles.push(profile);
      state.activeProfileId = profile.id;
      written = writeState(state);
      return written.ok
        ? { ok: true, profile: clone(profile), state: written.state }
        : { ok: false, error: written.error, state: read };
    }

    function deleteProfile(id) {
      var read = readState();
      var state;
      var existing;
      var written;
      if (!read.ok) return { ok: false, error: read.error, state: read };
      state = stateFromRead(read);
      existing = findProfile(state, id);
      if (!existing) return { ok: false, error: "The selected profile no longer exists.", state: read };
      state.profiles.splice(existing.index, 1);
      if (state.activeProfileId === id) state.activeProfileId = null;
      written = writeState(state);
      return written.ok
        ? { ok: true, state: written.state }
        : { ok: false, error: written.error, state: read };
    }

    function setActiveProfile(id) {
      var read = readState();
      var state;
      if (!read.ok) return { ok: false, error: read.error, state: read };
      state = stateFromRead(read);
      if (id !== null && !findProfile(state, id)) {
        return { ok: false, error: "The selected profile no longer exists.", state: read };
      }
      state.activeProfileId = id;
      var written = writeState(state);
      return written.ok
        ? { ok: true, state: written.state }
        : { ok: false, error: written.error, state: read };
    }

    function exportProfile(id) {
      var read = readState();
      var profile;
      var index;
      if (!read.ok) return { ok: false, error: read.error };
      for (index = 0; index < read.profiles.length; index += 1) {
        if (read.profiles[index].id === id) profile = read.profiles[index];
      }
      if (!profile) return { ok: false, error: "The selected profile no longer exists." };
      return {
        ok: true,
        fileName: "neoncore-my-rig-" + profile.id + ".json",
        text: JSON.stringify({
          format: EXPORT_FORMAT,
          schemaVersion: SCHEMA_VERSION,
          profile: profile
        }, null, 2)
      };
    }

    function importProfile(text, resolution) {
      var read;
      var envelope;
      var validation;
      var state;
      var profile;
      var existing;
      var index;
      var timestamp;
      var written;
      if (typeof text !== "string" || text.length === 0 || utf8ByteLength(text) > MAX_IMPORT_BYTES) {
        return { ok: false, error: "Import file is empty or exceeds the 128 KB size limit." };
      }
      try {
        envelope = JSON.parse(text);
      } catch (error) {
        return { ok: false, error: "Import file is not valid JSON." };
      }
      if (!isObject(envelope) || !hasOnlyKeys(envelope, ["format", "schemaVersion", "profile"]) ||
          envelope.format !== EXPORT_FORMAT || envelope.schemaVersion !== SCHEMA_VERSION) {
        return { ok: false, error: "Import file has an unsupported format or schema version." };
      }
      validation = validateProfile(envelope.profile);
      if (!validation.valid) return { ok: false, error: "Imported profile is invalid: " + validation.error };
      profile = clone(envelope.profile);
      read = readState();
      if (!read.ok) return { ok: false, error: read.error };
      state = stateFromRead(read);
      existing = findProfile(state, profile.id);
      if (existing && !resolution) {
        return {
          ok: false,
          conflict: true,
          existingProfile: clone(existing.profile),
          importedProfile: clone(profile),
          error: "A profile with this identifier already exists. Choose whether to keep both, replace it, or cancel."
        };
      }
      if (existing && resolution !== "replace" && resolution !== "keep-both") {
        return { ok: false, error: "Choose an explicit duplicate-profile resolution." };
      }
      if (state.profiles.length >= MAX_PROFILES && !existing) {
        return { ok: false, error: "The profile limit has been reached." };
      }
      timestamp = now();
      if (existing && resolution === "keep-both") {
        profile.id = createUniqueId("profile", state);
        if (!profile.id) return { ok: false, error: "A unique profile identifier could not be created." };
        profile.name = (profile.name + " (imported)").slice(0, 60);
        setTimestamps(profile, timestamp, timestamp);
        existing = null;
      } else if (existing && resolution === "replace") {
        profile.createdAt = existing.profile.createdAt;
        profile.modifiedAt = timestamp;
      }
      validation = validateProfile(profile);
      if (!validation.valid) return { ok: false, error: "Imported profile is invalid: " + validation.error };
      if (existing && resolution === "replace") {
        state.profiles[existing.index] = profile;
      } else {
        state.profiles.push(profile);
      }
      state.activeProfileId = profile.id;
      written = writeState(state);
      return written.ok
        ? { ok: true, profile: clone(profile), state: written.state }
        : { ok: false, error: written.error, state: read };
    }

    return {
      load: readState,
      createProfile: createProfile,
      updateProfile: updateProfile,
      renameProfile: renameProfile,
      duplicateProfile: duplicateProfile,
      deleteProfile: deleteProfile,
      setActiveProfile: setActiveProfile,
      exportProfile: exportProfile,
      importProfile: importProfile,
      newDeviceId: function (prefix) { return makeId(prefix || "device"); }
    };
  }

  var api = {
    storageKey: STORAGE_KEY,
    schemaVersion: SCHEMA_VERSION,
    exportFormat: EXPORT_FORMAT,
    maxImportBytes: MAX_IMPORT_BYTES,
    apiNames: API_NAMES.slice(),
    blankProfile: blankProfile,
    blankCapabilities: blankCapabilities,
    validateProfile: validateProfile,
    createManager: createManager
  };
  global.NeonCoreMyRig = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
}(typeof window !== "undefined" ? window : this));
