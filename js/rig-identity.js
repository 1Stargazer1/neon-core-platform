(function (global) {
  "use strict";

  var PREFERENCE_KEYS = [
    "highFrameRates",
    "visualFidelity",
    "affordability",
    "portability",
    "customisation",
    "retroGaming",
    "quietOperation",
    "powerEfficiency",
    "generalVersatility",
    "multiPlatform"
  ];

  var ARCHETYPES = [
    {
      id: "frame-chaser",
      name: "Frame Chaser",
      description: "You put responsive play and smooth motion at the front of your setup choices.",
      rule: "Selected high frame rates."
    },
    {
      id: "budget-wizard",
      name: "Budget Wizard",
      description: "You focus on getting lasting value from the parts and platforms you choose.",
      rule: "Selected affordability; power efficiency can reinforce the match."
    },
    {
      id: "linux-tinkerer",
      name: "Linux Tinkerer",
      description: "You enjoy shaping your gaming setup around an open operating system and your own preferences.",
      rule: "Uses Linux and selected customisation."
    },
    {
      id: "ultra-enthusiast",
      name: "Ultra Enthusiast",
      description: "You value rich visuals and immersive detail when deciding how to play.",
      rule: "Selected visual fidelity."
    },
    {
      id: "handheld-hero",
      name: "Handheld Hero",
      description: "You like keeping games close and ready to play away from a fixed desk.",
      rule: "Uses a handheld device or selected portability."
    },
    {
      id: "apple-explorer",
      name: "Apple Explorer",
      description: "You explore gaming on Apple systems and the options available to them.",
      rule: "Uses macOS or selected a Mac device."
    },
    {
      id: "balanced-builder",
      name: "Balanced Builder",
      description: "You look for a setup that can handle a mix of games and everyday tasks.",
      rule: "Selected general versatility."
    },
    {
      id: "retro-revivalist",
      name: "Retro Revivalist",
      description: "You make room for older games and the systems or settings that keep them enjoyable.",
      rule: "Selected retro gaming."
    },
    {
      id: "silent-operator",
      name: "Silent Operator",
      description: "You prefer a quieter setup and thoughtful use of power.",
      rule: "Selected quiet operation; power efficiency can reinforce the match."
    },
    {
      id: "digital-nomad",
      name: "Digital Nomad",
      description: "You value the freedom to move between places and ways of playing.",
      rule: "Selected portability."
    }
  ];

  var LABELS = [
    { id: "high-refresh-enthusiast", name: "High Refresh Enthusiast" },
    { id: "open-source-explorer", name: "Open-Source Explorer" },
    { id: "portable-player", name: "Portable Player" },
    { id: "multi-platform-gamer", name: "Multi-Platform Gamer" },
    { id: "storage-collector", name: "Storage Collector" },
    { id: "custom-build-enthusiast", name: "Custom Build Enthusiast" }
  ];

  function isObject(value) {
    return value !== null && typeof value === "object" &&
      Object.prototype.toString.call(value) !== "[object Array]";
  }

  function isArray(value) {
    return Object.prototype.toString.call(value) === "[object Array]";
  }

  function contains(values, value) {
    var index;
    for (index = 0; index < values.length; index += 1) {
      if (values[index] === value) return true;
    }
    return false;
  }

  function archetypeIndex(id) {
    var index;
    for (index = 0; index < ARCHETYPES.length; index += 1) {
      if (ARCHETYPES[index].id === id) return index;
    }
    return ARCHETYPES.length;
  }

  function copyArchetypes() {
    var result = [];
    var index;
    for (index = 0; index < ARCHETYPES.length; index += 1) {
      result.push({
        id: ARCHETYPES[index].id,
        name: ARCHETYPES[index].name,
        description: ARCHETYPES[index].description,
        rule: ARCHETYPES[index].rule
      });
    }
    return result;
  }

  function copyLabels() {
    var result = [];
    var index;
    for (index = 0; index < LABELS.length; index += 1) {
      result.push({ id: LABELS[index].id, name: LABELS[index].name });
    }
    return result;
  }

  function copyRanking(ranked) {
    var result = [];
    var index;
    for (index = 0; index < ranked.length; index += 1) {
      result.push({ id: ranked[index].id, name: ranked[index].name, score: ranked[index].score });
    }
    return result;
  }

  function cleanText(value, maxLength) {
    if (typeof value !== "string") return "";
    return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ")
      .replace(/^\s+|\s+$/g, "").slice(0, maxLength);
  }

  function isTrue(value) {
    return value === true;
  }

  function preferenceValues(input) {
    var result = {};
    var index;
    for (index = 0; index < PREFERENCE_KEYS.length; index += 1) {
      result[PREFERENCE_KEYS[index]] = !!(isObject(input) && isTrue(input[PREFERENCE_KEYS[index]]));
    }
    return result;
  }

  function visibilityValues(input) {
    var keys = ["cpu", "gpu", "ram", "storage", "operatingSystem", "display", "labels"];
    var result = {};
    var index;
    for (index = 0; index < keys.length; index += 1) {
      result[keys[index]] = !!(isObject(input) && isTrue(input[keys[index]]));
    }
    return result;
  }

  function getArchetype(id) {
    var index;
    for (index = 0; index < ARCHETYPES.length; index += 1) {
      if (ARCHETYPES[index].id === id) return ARCHETYPES[index];
    }
    return null;
  }

  function getField(component, key) {
    return component && isObject(component.fields) && isObject(component.fields[key])
      ? component.fields[key]
      : null;
  }

  function catalogueValue(projection, family, id, exportSafe) {
    var comparison = global.NeonCoreHardwareComparison;
    var component;
    var nameField;
    var status;
    if (!projection || !id || !comparison || typeof comparison.findComponent !== "function") return null;
    component = comparison.findComponent(projection, family, id);
    if (!component) return null;
    nameField = getField(component, "name");
    status = nameField ? nameField.publicationStatus : "not-recorded";
    if (nameField && typeof nameField.value === "string" && nameField.value) {
      if (status === "cleared") {
        return { value: nameField.value, provenance: "catalogue", publicationStatus: status };
      }
      if (!exportSafe && projection.mode === "development") {
        return { value: nameField.value, provenance: "catalogue", publicationStatus: status };
      }
    }
    return {
      value: "Catalogue data omitted (not cleared)",
      provenance: "catalogue",
      publicationStatus: status,
      omitted: true
    };
  }

  function componentValue(profile, family, projection, exportSafe, selectedGraphicsDeviceId) {
    var component;
    var manual;
    var selectedDevice;
    var index;
    if (!isObject(profile)) return null;
    if (family === "cpu") {
      component = isObject(profile.processor) ? profile.processor : null;
      if (!component) return null;
      if (component.catalogueId) {
        var catalogCpu = catalogueValue(projection, "cpu", component.catalogueId, exportSafe);
        if (catalogCpu && !catalogCpu.omitted) return catalogCpu;
        if (catalogCpu && catalogCpu.omitted && !component.manualModel) return catalogCpu;
      }
      manual = cleanText(component.manualModel, 120);
      return manual
        ? { value: manual, provenance: "user-entered", publicationStatus: "user-reported" }
        : null;
    }

    if (!isObject(profile.graphics) || !isArray(profile.graphics.devices)) return null;
    selectedDevice = null;
    if (selectedGraphicsDeviceId) {
      for (index = 0; index < profile.graphics.devices.length; index += 1) {
        if (profile.graphics.devices[index].id === selectedGraphicsDeviceId) {
          selectedDevice = profile.graphics.devices[index];
          break;
        }
      }
    }
    if (!selectedDevice && profile.graphics.devices.length) selectedDevice = profile.graphics.devices[0];
    if (!selectedDevice) return null;
    if (selectedDevice.catalogueId) {
      var catalogGpu = catalogueValue(projection, "gpu", selectedDevice.catalogueId, exportSafe);
      if (catalogGpu && !catalogGpu.omitted) return catalogGpu;
      if (catalogGpu && catalogGpu.omitted && !selectedDevice.manualModel) return catalogGpu;
    }
    manual = cleanText(selectedDevice.manualModel, 120);
    return manual
      ? { value: manual, provenance: "user-entered", publicationStatus: "user-reported" }
      : null;
  }

  function addHardware(rows, enabled, key, label, value, provenance, publicationStatus, exportSafe) {
    if (!enabled) return;
    if (!value) {
      rows.push({ key: key, label: label, value: "Not provided", provenance: "unknown", publicationStatus: "unknown" });
      return;
    }
    if (exportSafe && provenance === "catalogue" && publicationStatus !== "cleared") {
      rows.push({
        key: key,
        label: label,
        value: "Catalogue data omitted (not cleared)",
        provenance: "catalogue",
        publicationStatus: publicationStatus,
        omitted: true
      });
      return;
    }
    rows.push({
      key: key,
      label: label,
      value: value,
      provenance: provenance,
      publicationStatus: publicationStatus
    });
  }

  function platformName(value) {
    var names = {
      windows: "Windows",
      linux: "Linux",
      macos: "macOS",
      "steam-deck": "Steam Deck",
      other: "Other",
      unknown: ""
    };
    return names[value] || "";
  }

  function summarizeMemory(memory) {
    var result = [];
    if (!isObject(memory)) return "";
    if (typeof memory.capacityGB === "number" && isFinite(memory.capacityGB) && memory.capacityGB > 0) {
      result.push(memory.capacityGB + " GB");
    }
    if (typeof memory.type === "string" && memory.type !== "unknown" && memory.type !== "other") {
      result.push(cleanText(memory.type, 24));
    }
    return result.join(" ");
  }

  function summarizeStorage(storage) {
    var devices = storage && isArray(storage.devices) ? storage.devices : [];
    var technologies = [];
    var index;
    var technology;
    if (!devices.length) return "";
    for (index = 0; index < devices.length; index += 1) {
      technology = devices[index] && typeof devices[index].technology === "string"
        ? devices[index].technology.toUpperCase()
        : "";
      if (technology && technology !== "UNKNOWN" && !contains(technologies, technology)) {
        technologies.push(technology);
      }
    }
    return devices.length + (devices.length === 1 ? " device" : " devices") +
      (technologies.length ? " · " + technologies.join(", ") : "");
  }

  function summarizeDisplay(display) {
    var result = [];
    var additional = display && isArray(display.additionalDisplays) ? display.additionalDisplays.length : 0;
    if (!isObject(display)) return "";
    if (typeof display.widthPx === "number" && typeof display.heightPx === "number" &&
        display.widthPx > 0 && display.heightPx > 0) {
      result.push(display.widthPx + " × " + display.heightPx);
    }
    if (typeof display.refreshRateHz === "number" && display.refreshRateHz > 0) {
      result.push(display.refreshRateHz + " Hz");
    }
    if (additional) result.push("+" + additional + " additional display" + (additional === 1 ? "" : "s"));
    return result.join(" · ");
  }

  function scoreArchetypes(profile, preferences, visibility) {
    var scores = {};
    var platform = visibility.operatingSystem && isObject(profile)
      ? profile.operatingSystem
      : "unknown";
    var category = isObject(profile) ? profile.deviceCategory : "unknown";
    var index;
    for (index = 0; index < ARCHETYPES.length; index += 1) scores[ARCHETYPES[index].id] = 0;
    if (preferences.highFrameRates) scores["frame-chaser"] += 3;
    if (preferences.affordability) scores["budget-wizard"] += 3;
    if (preferences.powerEfficiency) scores["budget-wizard"] += 1;
    if (platform === "linux" && preferences.customisation) scores["linux-tinkerer"] += 5;
    if (preferences.visualFidelity) scores["ultra-enthusiast"] += 3;
    if (category === "handheld") scores["handheld-hero"] += 4;
    else if (preferences.portability) scores["handheld-hero"] += 2;
    if (visibility.operatingSystem && (platform === "macos" || category === "mac")) {
      scores["apple-explorer"] += 3;
    }
    if (preferences.generalVersatility) scores["balanced-builder"] += 3;
    if (preferences.retroGaming) scores["retro-revivalist"] += 3;
    if (preferences.quietOperation) scores["silent-operator"] += 3;
    if (preferences.powerEfficiency) scores["silent-operator"] += 1;
    if (preferences.portability) scores["digital-nomad"] += 3;
    return scores;
  }

  function rankArchetypes(scores) {
    var result = [];
    var index;
    var candidate;
    for (index = 0; index < ARCHETYPES.length; index += 1) {
      candidate = ARCHETYPES[index];
      result.push({
        id: candidate.id,
        name: candidate.name,
        score: scores[candidate.id],
        description: candidate.description,
        rule: candidate.rule
      });
    }
    result.sort(function (a, b) {
      if (a.score !== b.score) return b.score - a.score;
      return archetypeIndex(a.id) - archetypeIndex(b.id);
    });
    return result;
  }

  function selectedArchetypes(ranked, primaryOverride, secondaryOverride) {
    var primary = null;
    var secondary = null;
    var index;
    var primaryId = typeof primaryOverride === "string" ? primaryOverride : "";
    var secondaryId = typeof secondaryOverride === "string" ? secondaryOverride : "";
    if (primaryId && primaryId !== "auto") primary = getArchetype(primaryId);
    if (!primary && ranked.length && ranked[0].score >= 2) primary = getArchetype(ranked[0].id);
    if (secondaryId && secondaryId !== "auto" && secondaryId !== "none") {
      secondary = getArchetype(secondaryId);
    } else if (secondaryId !== "none") {
      for (index = 0; index < ranked.length; index += 1) {
        if (ranked[index].score >= 2 && (!primary || ranked[index].id !== primary.id)) {
          secondary = getArchetype(ranked[index].id);
          break;
        }
      }
    }
    if (primary && secondary && primary.id === secondary.id) secondary = null;
    return { primary: primary, secondary: secondary };
  }

  function eligibleLabels(profile, preferences, visibility) {
    var labels = [];
    var storageCount = profile && profile.storage && isArray(profile.storage.devices)
      ? profile.storage.devices.length
      : 0;
    var isHandheld = profile && profile.deviceCategory === "handheld";
    var os = profile && profile.operatingSystem;
    if (preferences.highFrameRates) labels.push(LABELS[0]);
    if (visibility.operatingSystem && os === "linux" && preferences.customisation) labels.push(LABELS[1]);
    if (isHandheld || preferences.portability) labels.push(LABELS[2]);
    if (preferences.multiPlatform) labels.push(LABELS[3]);
    if (visibility.storage && storageCount >= 2) labels.push(LABELS[4]);
    if (preferences.customisation) labels.push(LABELS[5]);
    return labels.slice();
  }

  function generate(profile, options, projection) {
    var settings = isObject(options) ? options : {};
    var source = isObject(profile) ? profile : {};
    var visibility = visibilityValues(settings.visibility);
    var preferences = preferenceValues(settings.preferences);
    var exportSafe = settings.exportSafe === true || settings.mode === "public" ||
      (projection && projection.mode === "public");
    var mode = settings.mode === "public" || (projection && projection.mode === "public")
      ? "public"
      : "development";
    var cpu = componentValue(source, "cpu", projection, exportSafe, null);
    var gpu = componentValue(source, "gpu", projection, exportSafe, settings.selectedGraphicsDeviceId);
    var hardware = [];
    var os = platformName(source.operatingSystem);
    var osVersion = cleanText(source.osVersion, 120);
    var osDisplay = os ? os + (osVersion ? " · " + osVersion : "") : "";
    var memory = summarizeMemory(source.memory);
    var storage = summarizeStorage(source.storage);
    var display = summarizeDisplay(source.display);
    var scores = scoreArchetypes(source, preferences, visibility);
    var ranked = rankArchetypes(scores);
    var chosen = selectedArchetypes(ranked, settings.primaryOverride, settings.secondaryOverride);
    var labels = visibility.labels && settings.includeLabels === true
      ? eligibleLabels(source, preferences, visibility)
      : [];
    var allLabels = eligibleLabels(source, preferences, visibility);
    var automatic = ranked.length && ranked[0].score >= 2 ? ranked[0] : null;

    addHardware(hardware, visibility.cpu, "cpu", "CPU", cpu && cpu.value, cpu && cpu.provenance,
      cpu && cpu.publicationStatus, exportSafe);
    addHardware(hardware, visibility.gpu, "gpu", "GPU", gpu && gpu.value, gpu && gpu.provenance,
      gpu && gpu.publicationStatus, exportSafe);
    addHardware(hardware, visibility.ram, "ram", "Memory", memory, "user-reported", "user-reported", exportSafe);
    addHardware(hardware, visibility.storage, "storage", "Storage", storage, "user-reported", "user-reported", exportSafe);
    addHardware(hardware, visibility.operatingSystem, "operatingSystem", "Operating system", osDisplay,
      "user-reported", "user-reported", exportSafe);
    addHardware(hardware, visibility.display, "display", "Display", display,
      "user-reported", "user-reported", exportSafe);

    return {
      mode: mode,
      exportSafe: exportSafe,
      nickname: cleanText(settings.nickname, 32) || "Your rig",
      primary: chosen.primary,
      secondary: chosen.secondary,
      automaticPrimary: automatic ? { id: automatic.id, name: automatic.name } : null,
      confidence: automatic
        ? (ranked[1] && automatic.score - ranked[1].score >= 2 ? "clear preference match" : "shared preference match")
        : "choose one if you like",
      hardware: hardware,
      labels: labels,
      eligibleLabels: allLabels,
      preferences: preferences,
      archetypeRules: copyArchetypes(),
      ranking: copyRanking(ranked)
    };
  }

  function safeFilename(nickname, layout) {
    var safe = cleanText(nickname, 64).toLowerCase().replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "").slice(0, 40);
    var safeLayout = layout === "landscape" ? "landscape" : "square";
    return "neoncore-" + (safe || "rig-identity") + "-" + safeLayout + ".png";
  }

  var api = {
    archetypes: copyArchetypes(),
    preferenceKeys: PREFERENCE_KEYS.slice(),
    labels: copyLabels(),
    generate: generate,
    safeFilename: safeFilename
  };

  global.NeonCoreRigIdentity = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
}(typeof window !== "undefined" ? window : this));
