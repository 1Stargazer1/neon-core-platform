(() => {
  "use strict";

  const catalogueFiles = [
    { key: "games", url: "data/manual-runtime/games.json" },
    { key: "gpus", url: "data/manual-runtime/gpus.json" },
    { key: "cpus", url: "data/manual-runtime/cpus.json" },
    { key: "sources", url: "data/manual-runtime/sources.json" },
  ];
  const workspace = document.querySelector("#identity-workspace");
  const form = document.querySelector("#identity-form");
  const status = document.querySelector("#identity-status");
  const errorNotice = document.querySelector("#identity-error");
  const profileSelect = document.querySelector("#identity-profile");
  const profileGpuSelect = document.querySelector("#identity-profile-gpu");
  const profileLoadButton = document.querySelector("#identity-profile-load");
  const profileStatus = document.querySelector("#identity-profile-status");
  const card = document.querySelector("#identity-card");
  const classification = document.querySelector("#identity-classification");
  const exportButton = document.querySelector("#identity-export");
  const exportStatus = document.querySelector("#identity-export-status");
  const rulesList = document.querySelector("#identity-rules-list");
  const fields = {
    deviceCategory: document.querySelector("#identity-device-category"),
    operatingSystem: document.querySelector("#identity-os"),
    osVersion: document.querySelector("#identity-os-version"),
    cpu: document.querySelector("#identity-cpu"),
    cpuManual: document.querySelector("#identity-cpu-manual"),
    gpu: document.querySelector("#identity-gpu"),
    gpuManual: document.querySelector("#identity-gpu-manual"),
    memory: document.querySelector("#identity-memory"),
    memoryType: document.querySelector("#identity-memory-type"),
    storageCount: document.querySelector("#identity-storage-count"),
    storageType: document.querySelector("#identity-storage-type"),
    displayWidth: document.querySelector("#identity-display-width"),
    displayHeight: document.querySelector("#identity-display-height"),
    refresh: document.querySelector("#identity-refresh"),
    nickname: document.querySelector("#identity-nickname"),
    primary: document.querySelector("#identity-primary"),
    secondary: document.querySelector("#identity-secondary"),
  };
  let projection = null;
  let profileState = null;
  let loadedProfile = null;

  if (
    !workspace || !form || !status || !errorNotice || !profileSelect || !profileGpuSelect ||
    !profileLoadButton || !profileStatus || !card || !classification || !exportButton ||
    !exportStatus || !rulesList || Object.values(fields).some((field) => !field)
  ) {
    console.error("Rig Identity markup is incomplete.");
    return;
  }

  function setError(message) {
    errorNotice.textContent = message;
    errorNotice.hidden = !message;
  }

  function textElement(tagName, className, value) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    element.textContent = value == null ? "" : String(value);
    return element;
  }

  function option(label, value) {
    return new Option(label, value);
  }

  function numberOrNull(input) {
    if (!input.value.trim()) return null;
    const value = input.valueAsNumber;
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  function integerOrZero(input, maximum) {
    const value = input.valueAsNumber;
    if (!Number.isFinite(value) || value <= 0) return 0;
    return Math.min(maximum, Math.floor(value));
  }

  function isCatalogueValueCleared(component) {
    const nameField = component && component.fields && component.fields.name;
    return !!nameField && nameField.publicationStatus === "cleared";
  }

  function addCatalogueOptions(select, family) {
    const records = projection && projection[family === "cpu" ? "cpus" : "gpus"];
    select.replaceChildren(option("Not selected", ""));
    if (!Array.isArray(records)) return;
    records.forEach((record) => {
      const name = record && typeof record.name === "string" ? record.name : "";
      if (!name) return;
      const isCleared = isCatalogueValueCleared(record);
      if (!isCleared) return;
      select.append(option(name, record.id));
    });
  }

  function profileById(id) {
    if (!profileState || !profileState.ok) return null;
    return profileState.profiles.find((profile) => profile.id === id) || null;
  }

  function selectedProfileGraphicsDevice() {
    if (!loadedProfile || !Array.isArray(loadedProfile.graphics.devices)) return null;
    return loadedProfile.graphics.devices.find((device) => device.id === profileGpuSelect.value) || null;
  }

  function populateProfileGraphics() {
    const profile = profileById(profileSelect.value);
    profileGpuSelect.replaceChildren(option("No graphics device selected", ""));
    if (!profile) {
      profileGpuSelect.disabled = true;
      profileLoadButton.disabled = !profileState || !profileState.ok;
      return;
    }
    profile.graphics.devices.forEach((device, index) => {
      const kind = device.catalogueId ? "catalogue match" : "user-entered / unknown";
      profileGpuSelect.append(option(`Graphics device ${index + 1} — ${kind}`, device.id));
    });
    profileGpuSelect.value = profile.graphics.devices[0]?.id || "";
    profileGpuSelect.disabled = profile.graphics.devices.length === 0;
    profileLoadButton.disabled = false;
  }

  function loadSavedProfiles() {
    const profileApi = window.NeonCoreMyRig;
    if (!profileApi || typeof profileApi.createManager !== "function") {
      profileStatus.textContent = "The local My Rig module is unavailable. You can still enter a temporary configuration.";
      profileSelect.disabled = true;
      profileLoadButton.disabled = true;
      return;
    }
    profileState = profileApi.createManager().load();
    if (!profileState.ok) {
      profileStatus.textContent = profileState.error;
      profileSelect.disabled = true;
      profileLoadButton.disabled = true;
      return;
    }
    profileSelect.replaceChildren(option("Choose a saved profile", ""));
    profileState.profiles.forEach((profile) => {
      profileSelect.append(option(profile.name, profile.id));
    });
    profileSelect.disabled = profileState.profiles.length === 0;
    profileLoadButton.disabled = profileState.profiles.length === 0;
    profileStatus.textContent = profileState.profiles.length
      ? "Profiles are read-only here. Loading one copies values into a temporary card."
      : "No local profile found. Enter a temporary configuration below.";
  }

  function setProfileValues(profile) {
    loadedProfile = profile;
    fields.deviceCategory.value = profile.deviceCategory || "unknown";
    fields.operatingSystem.value = profile.operatingSystem || "unknown";
    fields.osVersion.value = profile.osVersion || "";
    fields.cpu.value = profile.processor.catalogueId || "";
    fields.cpuManual.value = profile.processor.manualModel || "";
    fields.memory.value = profile.memory.capacityGB ?? "";
    fields.memoryType.value = profile.memory.type || "unknown";
    fields.storageCount.value = String(profile.storage.devices.length);
    fields.storageType.value = profile.storage.devices[0]?.technology || "unknown";
    fields.storageCount.disabled = true;
    fields.storageType.disabled = true;
    fields.displayWidth.value = profile.display.widthPx ?? "";
    fields.displayHeight.value = profile.display.heightPx ?? "";
    fields.refresh.value = profile.display.refreshRateHz ?? "";
    const selectedDevice = selectedProfileGraphicsDevice();
    fields.gpu.value = selectedDevice?.catalogueId || "";
    fields.gpuManual.value = selectedDevice?.manualModel || "";
    profileStatus.textContent = "Values copied into this temporary card. The saved profile is unchanged; your public nickname remains separate.";
  }

  function loadProfileIntoForm() {
    const profile = profileById(profileSelect.value);
    if (!profile) {
      profileStatus.textContent = "Choose a saved profile first.";
      return;
    }
    setProfileValues(profile);
    updateCard();
  }

  function getNumeric(input) {
    const value = numberOrNull(input);
    return value;
  }

  function readConfiguration() {
    const selectedDevice = selectedProfileGraphicsDevice();
    const profileDevice = selectedDevice
      ? [{
          id: selectedDevice.id,
          catalogueId: fields.gpu.value || null,
          manualModel: fields.gpuManual.value.trim() || null,
          role: selectedDevice.role,
          vramGB: selectedDevice.vramGB,
          capabilities: selectedDevice.capabilities,
        }]
      : [];
    const temporaryGraphics = fields.gpu.value || fields.gpuManual.value.trim()
      ? [{
          id: "temporary-gpu",
          catalogueId: fields.gpu.value || null,
          manualModel: fields.gpuManual.value.trim() || null,
          role: "unknown",
        }]
      : [];
    const storageDevices = loadedProfile
      ? loadedProfile.storage.devices
      : Array.from({ length: integerOrZero(fields.storageCount, 16) }, (_, index) => ({
          id: `temporary-drive-${index + 1}`,
          label: `Temporary storage device ${index + 1}`,
          technology: fields.storageType.value,
          totalCapacityGB: null,
          availableCapacityGB: null,
          intendedForGames: false,
        }));
    return {
      deviceCategory: fields.deviceCategory.value,
      operatingSystem: fields.operatingSystem.value,
      osVersion: fields.osVersion.value.trim() || null,
      processor: {
        catalogueId: fields.cpu.value || null,
        manualModel: fields.cpuManual.value.trim() || null,
      },
      graphics: { devices: loadedProfile ? profileDevice : temporaryGraphics },
      memory: {
        capacityGB: getNumeric(fields.memory),
        type: fields.memoryType.value,
      },
      storage: { devices: storageDevices },
      display: {
        widthPx: getNumeric(fields.displayWidth),
        heightPx: getNumeric(fields.displayHeight),
        refreshRateHz: getNumeric(fields.refresh),
        additionalDisplays: loadedProfile ? loadedProfile.display.additionalDisplays : [],
      },
    };
  }

  function readPreferences() {
    const result = {};
    document.querySelectorAll("[name='identity-preference']").forEach((input) => {
      result[input.value] = input.checked;
    });
    return result;
  }

  function readVisibility() {
    const result = {};
    document.querySelectorAll("[name='identity-visible']").forEach((input) => {
      result[input.value] = input.checked;
    });
    return result;
  }

  function readSettings(exportSafe = false) {
    return {
      nickname: fields.nickname.value,
      preferences: readPreferences(),
      visibility: readVisibility(),
      primaryOverride: fields.primary.value,
      secondaryOverride: fields.secondary.value,
      includeLabels: document.querySelector("[name='identity-visible'][value='labels']").checked,
      mode: "public",
      exportSafe,
    };
  }

  function getLayout() {
    return document.querySelector("[name='identity-layout']:checked")?.value === "landscape"
      ? "landscape"
      : "square";
  }

  function appendSvg(parent, tag, attributes = {}) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, String(value)));
    parent.append(node);
    return node;
  }

  function addSvgText(parent, x, y, value, options = {}) {
    const node = appendSvg(parent, "text", {
      x,
      y,
      fill: options.fill || "#f4f4ee",
      "font-family": options.mono ? "Consolas, 'Courier New', monospace" : "Arial, Helvetica, sans-serif",
      "font-size": options.size || 24,
      "font-weight": options.weight || 400,
      "letter-spacing": options.spacing || 0,
      "text-anchor": options.anchor || "start",
    });
    node.textContent = value;
    return node;
  }

  function wrapText(value, maxLength, maxLines) {
    const words = String(value || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    words.forEach((word) => {
      while (word.length > maxLength) {
        if (line) {
          lines.push(line);
          line = "";
        }
        lines.push(word.slice(0, maxLength));
        word = word.slice(maxLength);
      }
      if (!word) return;
      if (line && (line + " " + word).length > maxLength) {
        lines.push(line);
        line = word;
      } else {
        line = line ? line + " " + word : word;
      }
    });
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      lines.length = maxLines;
      lines[maxLines - 1] = lines[maxLines - 1].slice(0, Math.max(0, maxLength - 1)) + "…";
    }
    return lines;
  }

  function addWrappedText(parent, x, y, value, options = {}) {
    const lines = wrapText(value, options.maxLength || 34, options.maxLines || 2);
    lines.forEach((line, index) => {
      addSvgText(parent, x, y + index * (options.lineHeight || 28), line, options);
    });
  }

  function drawEmblem(parent, archetypeId, x, y, palette) {
    const group = appendSvg(parent, "g", { transform: `translate(${x} ${y})` });
    appendSvg(group, "rect", {
      x: 0, y: 0, width: 150, height: 150, rx: 22,
      fill: palette.emblemBackground, stroke: palette.yellow, "stroke-width": 3,
    });
    const stroke = palette.yellow;
    const red = palette.red;
    const common = { fill: "none", stroke, "stroke-width": 7, "stroke-linecap": "round", "stroke-linejoin": "round" };
    if (archetypeId === "frame-chaser") {
      appendSvg(group, "path", { ...common, d: "M32 98 L75 48 L118 98 M47 116 L75 83 L103 116" });
      appendSvg(group, "path", { d: "M75 26 L75 40", stroke: red, "stroke-width": 7, "stroke-linecap": "round" });
    } else if (archetypeId === "budget-wizard") {
      appendSvg(group, "polygon", { points: "75,26 87,59 122,60 94,81 104,115 75,95 46,115 56,81 28,60 63,59", fill: "none", stroke, "stroke-width": 6, "stroke-linejoin": "round" });
      appendSvg(group, "circle", { cx: 75, cy: 75, r: 10, fill: red });
    } else if (archetypeId === "linux-tinkerer") {
      [48, 75, 102].forEach((position) => {
        [48, 75, 102].forEach((other) => {
          appendSvg(group, "rect", { x: position - 7, y: other - 7, width: 14, height: 14, fill: "none", stroke, "stroke-width": 4 });
        });
      });
      appendSvg(group, "path", { ...common, stroke: red, d: "M75 19 V38 M19 75 H38 M112 75 H131 M75 112 V131" });
    } else if (archetypeId === "ultra-enthusiast") {
      appendSvg(group, "polygon", { points: "75,24 124,75 75,126 26,75", fill: "none", stroke, "stroke-width": 7 });
      appendSvg(group, "polygon", { points: "75,47 103,75 75,103 47,75", fill: "none", stroke: red, "stroke-width": 6 });
    } else if (archetypeId === "handheld-hero") {
      appendSvg(group, "rect", { x: 27, y: 46, width: 96, height: 60, rx: 20, fill: "none", stroke, "stroke-width": 7 });
      appendSvg(group, "path", { d: "M48 75 H68 M58 65 V85", stroke: red, "stroke-width": 6, "stroke-linecap": "round" });
      appendSvg(group, "circle", { cx: 96, cy: 69, r: 5, fill: red });
      appendSvg(group, "circle", { cx: 108, cy: 83, r: 5, fill: stroke });
    } else if (archetypeId === "apple-explorer") {
      appendSvg(group, "circle", { cx: 75, cy: 75, r: 30, fill: "none", stroke, "stroke-width": 7 });
      appendSvg(group, "ellipse", { cx: 75, cy: 75, rx: 57, ry: 23, fill: "none", stroke: red, "stroke-width": 6, transform: "rotate(-32 75 75)" });
      appendSvg(group, "circle", { cx: 117, cy: 47, r: 7, fill: stroke });
    } else if (archetypeId === "balanced-builder") {
      appendSvg(group, "path", { d: "M30 50 L75 26 L120 50 L75 74 Z M30 75 L75 99 L120 75 M30 100 L75 124 L120 100", fill: "none", stroke, "stroke-width": 6, "stroke-linejoin": "round" });
      appendSvg(group, "path", { d: "M30 75 V100 M120 50 V75", stroke: red, "stroke-width": 6 });
    } else if (archetypeId === "retro-revivalist") {
      [[42, 42], [64, 42], [86, 42], [42, 64], [86, 64], [42, 86], [64, 86], [86, 86]].forEach(([px, py], index) => {
        appendSvg(group, "rect", { x: px, y: py, width: 18, height: 18, fill: index === 3 ? red : "none", stroke, "stroke-width": 4 });
      });
      appendSvg(group, "rect", { x: 64, y: 64, width: 18, height: 18, fill: red, stroke, "stroke-width": 4 });
    } else if (archetypeId === "silent-operator") {
      appendSvg(group, "path", { ...common, d: "M35 88 C46 88 46 62 57 62 S68 101 79 101 S90 48 101 48 S112 75 123 75" });
      appendSvg(group, "circle", { cx: 75, cy: 75, r: 10, fill: red });
    } else if (archetypeId === "digital-nomad") {
      appendSvg(group, "polygon", { points: "75,23 119,75 75,127 31,75", fill: "none", stroke, "stroke-width": 7, "stroke-linejoin": "round" });
      appendSvg(group, "path", { d: "M75 108 L86 75 L75 42 L64 75 Z", fill: red, stroke, "stroke-width": 4, "stroke-linejoin": "round" });
      appendSvg(group, "circle", { cx: 75, cy: 75, r: 5, fill: palette.background });
    }
    return group;
  }

  function cardPalette() {
    return document.documentElement.dataset.theme === "light"
      ? {
          background: "#f7f5eb",
          panel: "#fffef8",
          text: "#17181d",
          secondary: "#454752",
          muted: "#686a73",
          yellow: "#9b9300",
          red: "#bd2032",
          emblemBackground: "#e9e5d6",
          yellowText: "#746c00",
        }
      : {
          background: "#090b12",
          panel: "#11141e",
          text: "#f4f4ee",
          secondary: "#c5c6cf",
          muted: "#9396a4",
          yellow: "#f4ee00",
          red: "#ff3b4e",
          emblemBackground: "#151925",
          yellowText: "#f4ee00",
        };
  }

  function getArchetypeDescription(identity) {
    if (!identity.primary) {
      return "Choose an archetype above or select a few preferences. No detailed hardware information is needed.";
    }
    return identity.primary.description;
  }

  function hardwareProvenanceLabel(item) {
    if (item.omitted) return "OMITTED — NOT CLEARED";
    if (item.provenance === "catalogue" && item.publicationStatus !== "cleared") {
      return "OMITTED — NOT CLEARED";
    }
    if (item.provenance === "catalogue") return "CATALOGUE";
    if (item.provenance === "user-entered") return "USER-ENTERED";
    if (item.provenance === "user-reported") return "USER-REPORTED";
    return "";
  }

  function drawHardware(parent, identity, layout, palette) {
    const hardware = identity.hardware;
    const maxLength = layout === "square" ? 37 : 27;
    const columns = layout === "square" ? 2 : 3;
    const startX = layout === "square" ? 72 : 54;
    const colWidth = layout === "square" ? 458 : 360;
    const startY = layout === "square" ? 620 : 370;
    const rowGap = layout === "square" ? 100 : 66;
    hardware.forEach((item, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const x = startX + column * colWidth;
      const y = startY + row * rowGap;
      addSvgText(parent, x, y, item.label.toUpperCase(), {
        fill: palette.yellowText, size: layout === "square" ? 17 : 15, weight: 700, mono: true, spacing: 1.2,
      });
      addWrappedText(parent, x, y + (layout === "square" ? 26 : 24), item.value, {
        fill: palette.text, size: layout === "square" ? 24 : 20, weight: 600,
        maxLength, maxLines: 1, lineHeight: 25,
      });
      const source = hardwareProvenanceLabel(item);
      if (source) addSvgText(parent, x, y + (layout === "square" ? 52 : 46), source, { fill: palette.muted, size: 12, mono: true, spacing: 0.6 });
    });
  }

  function drawLabels(parent, identity, layout, palette, y) {
    const names = identity.labels.map((label) => label.name);
    if (!names.length) {
      addSvgText(parent, 72, y, "IDENTITY LABELS HIDDEN OR NONE ELIGIBLE", {
        fill: palette.muted, size: layout === "square" ? 14 : 12, mono: true, spacing: 0.8,
      });
      return;
    }
    addSvgText(parent, 72, y, "IDENTITY LABELS", {
      fill: palette.yellowText, size: layout === "square" ? 16 : 13, weight: 700, mono: true, spacing: 1.1,
    });
    addWrappedText(parent, 72, y + 28, names.join("  ·  "), {
      fill: palette.secondary, size: layout === "square" ? 20 : 16, maxLength: layout === "square" ? 68 : 80,
      maxLines: 2, lineHeight: 24,
    });
  }

  function renderCard(target, identity, layout) {
    const palette = cardPalette();
    const width = layout === "landscape" ? 1200 : 1080;
    const height = layout === "landscape" ? 630 : 1080;
    const primary = identity.primary;
    target.replaceChildren();
    target.setAttribute("viewBox", `0 0 ${width} ${height}`);
    target.setAttribute("width", String(width));
    target.setAttribute("height", String(height));
    target.dataset.layout = layout;

    const title = appendSvg(target, "title", { id: "identity-card-title" });
    title.textContent = `${identity.nickname} — ${primary ? primary.name : "Rig Identity card"}`;
    const description = appendSvg(target, "desc", { id: "identity-card-description" });
    description.textContent = `Entertainment-focused NEON//CORE identity card. ${getArchetypeDescription(identity)}`;
    appendSvg(target, "rect", { x: 0, y: 0, width, height, fill: palette.background });
    appendSvg(target, "rect", {
      x: 12, y: 12, width: width - 24, height: height - 24, rx: 24,
      fill: "none", stroke: palette.yellow, "stroke-width": 4,
    });
    appendSvg(target, "path", {
      d: layout === "square" ? "M12 235 H24 M1056 845 H1068" : "M12 205 H24 M1176 420 H1188",
      stroke: palette.red, "stroke-width": 7,
    });

    if (layout === "square") {
      addSvgText(target, 72, 76, "NEON//CORE", { fill: palette.text, size: 31, weight: 700, spacing: 1.2 });
      addSvgText(target, 72, 112, "RIG IDENTITY  /  ENTERTAINMENT", { fill: palette.muted, size: 15, mono: true, spacing: 1.2 });
      drawEmblem(target, primary ? primary.id : "", 90, 175, palette);
      addSvgText(target, 300, 225, identity.nickname, { fill: palette.text, size: 40, weight: 700 });
      addSvgText(target, 300, 285, primary ? primary.name : "Choose an archetype", { fill: palette.yellowText, size: 40, weight: 700 });
      if (identity.secondary) {
        addSvgText(target, 302, 328, `ALSO: ${identity.secondary.name}`, { fill: palette.red, size: 18, weight: 700, mono: true, spacing: 0.7 });
      }
      addWrappedText(target, 300, identity.secondary ? 372 : 346, getArchetypeDescription(identity), {
        fill: palette.secondary, size: 21, maxLength: 48, maxLines: 3, lineHeight: 30,
      });
      appendSvg(target, "line", { x1: 72, y1: 550, x2: 1008, y2: 550, stroke: palette.red, "stroke-width": 2 });
      addSvgText(target, 72, 588, "SELECTED DETAILS  /  OPTIONAL AND USER-CONTROLLED", {
        fill: palette.muted, size: 14, mono: true, spacing: 1,
      });
      drawHardware(target, identity, layout, palette);
      drawLabels(target, identity, layout, palette, 942);
      appendSvg(target, "line", { x1: 72, y1: 1014, x2: 1008, y2: 1014, stroke: palette.yellow, "stroke-width": 2 });
      addSvgText(target, 72, 1050, "NEONCORETOOLS.COM", { fill: palette.text, size: 16, weight: 700, mono: true, spacing: 1.3 });
      addSvgText(target, 1008, 1050, "ENTERTAINMENT IDENTITY · NOT A BENCHMARK", {
        fill: palette.muted, size: 12, mono: true, anchor: "end", spacing: 0.5,
      });
    } else {
      addSvgText(target, 54, 60, "NEON//CORE", { fill: palette.text, size: 26, weight: 700, spacing: 1.2 });
      addSvgText(target, 54, 89, "RIG IDENTITY  /  ENTERTAINMENT", { fill: palette.muted, size: 12, mono: true, spacing: 1.1 });
      drawEmblem(target, primary ? primary.id : "", 72, 118, palette);
      addSvgText(target, 266, 151, identity.nickname, { fill: palette.text, size: 33, weight: 700 });
      addSvgText(target, 266, 208, primary ? primary.name : "Choose an archetype", { fill: palette.yellowText, size: 35, weight: 700 });
      if (identity.secondary) {
        addSvgText(target, 268, 242, `ALSO: ${identity.secondary.name}`, { fill: palette.red, size: 14, weight: 700, mono: true, spacing: 0.6 });
      }
      addWrappedText(target, 266, identity.secondary ? 278 : 260, getArchetypeDescription(identity), {
        fill: palette.secondary, size: 18, maxLength: 70, maxLines: 2, lineHeight: 25,
      });
      appendSvg(target, "line", { x1: 54, y1: 348, x2: 1146, y2: 348, stroke: palette.red, "stroke-width": 2 });
      drawHardware(target, identity, layout, palette);
      drawLabels(target, identity, layout, palette, 510);
      appendSvg(target, "line", { x1: 54, y1: 590, x2: 1146, y2: 590, stroke: palette.yellow, "stroke-width": 2 });
      addSvgText(target, 54, 616, "NEONCORETOOLS.COM", { fill: palette.text, size: 13, weight: 700, mono: true, spacing: 1 });
      addSvgText(target, 1146, 616, "ENTERTAINMENT IDENTITY · NOT A BENCHMARK", {
        fill: palette.muted, size: 10, mono: true, anchor: "end", spacing: 0.4,
      });
    }
  }

  function updateCard() {
    const identity = window.NeonCoreRigIdentity.generate(readConfiguration(), readSettings(false), projection);
    const layout = getLayout();
    renderCard(card, identity, layout);
    if (fields.primary.value !== "auto") {
      const selected = window.NeonCoreRigIdentity.archetypes.find((item) => item.id === fields.primary.value);
      classification.textContent = selected
        ? `Manual choice: ${selected.name}. It is an entertainment label, not a technical assessment.`
        : "Choose a preference or select an archetype manually.";
    } else if (identity.automaticPrimary) {
      classification.textContent = `Suggested from your selected preferences and platform: ${identity.automaticPrimary.name} (${identity.confidence}).`;
    } else {
      classification.textContent = "No automatic match yet. Select an archetype manually or choose a few preferences.";
    }
  }

  function buildRules() {
    const list = document.createElement("ul");
    list.className = "rig-identity-rule-list";
    window.NeonCoreRigIdentity.archetypes.forEach((item) => {
      const row = document.createElement("li");
      row.append(textElement("strong", "", `${item.name}: `), document.createTextNode(item.rule));
      list.append(row);
    });
    rulesList.replaceChildren(list);
  }

  function populateArchetypeOptions() {
    window.NeonCoreRigIdentity.archetypes.forEach((item) => {
      fields.primary.append(option(item.name, item.id));
      fields.secondary.append(option(item.name, item.id));
    });
  }

  async function loadCatalogues() {
    const loaded = {};
    for (const file of catalogueFiles) {
      const response = await fetch(file.url, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`${file.url} returned HTTP ${response.status}`);
      loaded[file.key] = await response.json();
    }
    const validator = window.NeonCoreCatalogueValidation;
    const hardwareApi = window.NeonCoreHardwareComparison;
    if (!validator || typeof validator.validateCatalogues !== "function" ||
        !hardwareApi || typeof hardwareApi.projectCatalogues !== "function") {
      throw new Error("Catalogue validation or hardware projection is unavailable.");
    }
    const validation = validator.validateCatalogues(loaded);
    if (!validation.valid) {
      throw new Error(`Local catalogue validation failed: ${validation.errors.slice(0, 4).join("; ")}`);
    }
    projection = hardwareApi.projectCatalogues(loaded, "public");
    if (!projection.valid) {
      throw new Error(`Local hardware projection failed: ${projection.errors.slice(0, 4).join("; ")}`);
    }
    addCatalogueOptions(fields.cpu, "cpu");
    addCatalogueOptions(fields.gpu, "gpu");
  }

  function resetTemporaryStorage() {
    if (loadedProfile) return;
    fields.storageCount.disabled = false;
    fields.storageType.disabled = false;
  }

  async function initialize() {
    workspace.setAttribute("aria-busy", "true");
    populateArchetypeOptions();
    buildRules();
    loadSavedProfiles();
    try {
      await loadCatalogues();
      status.textContent = projection.cpus.length || projection.gpus.length
        ? "Local catalogue selections are available. Only cleared values are included in PNG exports."
        : "No CPU or GPU catalogues are published. Enter hardware details yourself or load a My Rig profile.";
    } catch (error) {
      setError(`${error.message || "The local catalogue could not be loaded."} Manual labels and temporary configurations remain available.`);
      status.textContent = "Catalogue matches are unavailable; you can still create an identity from preferences and manual details.";
    } finally {
      workspace.setAttribute("aria-busy", "false");
      updateCard();
    }
  }

  function exportCardAsPng() {
    const identity = window.NeonCoreRigIdentity.generate(readConfiguration(), readSettings(true), projection);
    const layout = getLayout();
    const exportSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const dimensions = layout === "landscape" ? { width: 2400, height: 1260 } : { width: 2160, height: 2160 };
    let objectUrl;
    let svgMarkup;
    let image;
    let canvas;
    let context;

    if (typeof Blob !== "function" || !window.URL || typeof window.URL.createObjectURL !== "function" ||
        typeof window.XMLSerializer !== "function") {
      exportStatus.textContent = "PNG export is not supported by this browser. Your card remains visible.";
      return;
    }
    exportButton.disabled = true;
    exportStatus.textContent = "Preparing a high-resolution PNG locally…";
    renderCard(exportSvg, identity, layout);
    exportSvg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    svgMarkup = new XMLSerializer().serializeToString(exportSvg);
    objectUrl = window.URL.createObjectURL(new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" }));
    image = new Image();
    image.onload = () => {
      try {
        canvas = document.createElement("canvas");
        canvas.width = dimensions.width;
        canvas.height = dimensions.height;
        context = canvas.getContext("2d");
        if (!context || typeof canvas.toBlob !== "function") {
          throw new Error("Canvas PNG export is unavailable.");
        }
        context.drawImage(image, 0, 0, dimensions.width, dimensions.height);
        canvas.toBlob((blob) => {
          if (!blob) {
            window.URL.revokeObjectURL(objectUrl);
            exportButton.disabled = false;
            exportStatus.textContent = "The browser could not create a PNG. Try another browser; no card data was uploaded.";
            return;
          }
          const downloadUrl = window.URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = downloadUrl;
          link.download = window.NeonCoreRigIdentity.safeFilename(fields.nickname.value, layout);
          document.body.append(link);
          link.click();
          link.remove();
          window.setTimeout(() => window.URL.revokeObjectURL(downloadUrl), 1000);
          window.URL.revokeObjectURL(objectUrl);
          exportButton.disabled = false;
          exportStatus.textContent = `PNG generated locally (${dimensions.width} × ${dimensions.height}). Only available and user-entered values are included; no data was uploaded.`;
        }, "image/png");
      } catch (error) {
        window.URL.revokeObjectURL(objectUrl);
        exportButton.disabled = false;
        exportStatus.textContent = `${error.message || "PNG creation failed."} The card remains visible.`;
      }
    };
    image.onerror = () => {
      window.URL.revokeObjectURL(objectUrl);
      exportButton.disabled = false;
      exportStatus.textContent = "The browser could not render the local card image. No data was uploaded; the card remains visible.";
    };
    image.src = objectUrl;
  }

  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("input", updateCard);
  form.addEventListener("change", updateCard);
  profileSelect.addEventListener("change", () => {
    loadedProfile = null;
    resetTemporaryStorage();
    populateProfileGraphics();
    profileStatus.textContent = "Choose Load profile values to copy the selected profile into the temporary card.";
  });
  profileGpuSelect.addEventListener("change", () => {
    if (!loadedProfile) return;
    const device = selectedProfileGraphicsDevice();
    fields.gpu.value = device?.catalogueId || "";
    fields.gpuManual.value = device?.manualModel || "";
    updateCard();
  });
  profileLoadButton.addEventListener("click", loadProfileIntoForm);
  exportButton.addEventListener("click", exportCardAsPng);
  document.querySelectorAll("[name='identity-layout']").forEach((input) => {
    input.addEventListener("change", updateCard);
  });
  document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    button.addEventListener("click", () => window.setTimeout(updateCard, 0));
  });
  const themeObserver = new MutationObserver(updateCard);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  initialize();
})();
