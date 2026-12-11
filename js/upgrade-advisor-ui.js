(() => {
  "use strict";

  const files = [
    { key: "games", url: "data/manual-runtime/games.json" },
    { key: "cpus", url: "data/manual-runtime/cpus.json" },
    { key: "gpus", url: "data/manual-runtime/gpus.json" },
    { key: "sources", url: "data/manual-runtime/sources.json" },
  ];
  const workspace = document.querySelector(".upgrade-advisor-workspace");
  const form = document.querySelector("#upgrade-advisor-form");
  const status = document.querySelector("#advisor-status");
  const errorNotice = document.querySelector("#advisor-error");
  const profileSelect = document.querySelector("#advisor-profile");
  const profileGpuSelect = document.querySelector("#advisor-profile-gpu");
  const profileStorageSelect = document.querySelector("#advisor-profile-storage");
  const profileLoadButton = document.querySelector("#advisor-profile-load");
  const profileStatus = document.querySelector("#advisor-profile-status");
  const results = document.querySelector("#advisor-results");
  const fields = {
    games: document.querySelector("#advisor-games"),
    platform: document.querySelector("#advisor-platform"),
    linuxRoute: document.querySelector("#advisor-linux-route"),
    deviceCategory: document.querySelector("#advisor-device-category"),
    osVersion: document.querySelector("#advisor-os-version"),
    architecture: document.querySelector("#advisor-architecture"),
    cpu: document.querySelector("#advisor-cpu"),
    cpuManual: document.querySelector("#advisor-cpu-manual"),
    gpu: document.querySelector("#advisor-gpu"),
    gpuManual: document.querySelector("#advisor-gpu-manual"),
    memory: document.querySelector("#advisor-memory"),
    memoryType: document.querySelector("#advisor-memory-type"),
    storage: document.querySelector("#advisor-storage"),
    storageType: document.querySelector("#advisor-storage-type"),
    motherboard: document.querySelector("#advisor-motherboard"),
    psu: document.querySelector("#advisor-psu"),
    cooling: document.querySelector("#advisor-cooling"),
    problems: document.querySelector("#advisor-problems"),
    fps: document.querySelector("#advisor-fps"),
    gpuUse: document.querySelector("#advisor-gpu-use"),
    memoryUse: document.querySelector("#advisor-memory-use"),
    cpuCandidate: document.querySelector("#advisor-cpu-candidate"),
    cpuCandidateSource: document.querySelector("#advisor-cpu-candidate-source"),
    cpuPrice: document.querySelector("#advisor-cpu-price"),
    gpuCandidate: document.querySelector("#advisor-gpu-candidate"),
    gpuCandidateSource: document.querySelector("#advisor-gpu-candidate-source"),
    gpuPrice: document.querySelector("#advisor-gpu-price"),
    budget: document.querySelector("#advisor-budget"),
    currency: document.querySelector("#advisor-currency"),
    manualGameName: document.querySelector("#advisor-manual-game-name"),
    manualGamePlatform: document.querySelector("#advisor-manual-game-platform"),
  };
  const objectiveInputs = Array.from(document.querySelectorAll("[name='advisor-objective']"));
  const submitButton = document.querySelector("#advisor-submit");
  const resultTargets = {
    title: document.querySelector("#advisor-results-title"),
    summary: document.querySelector("#advisor-results-summary"),
    shortfalls: document.querySelector("#advisor-shortfalls"),
    recommendations: document.querySelector("#advisor-recommendations"),
    games: document.querySelector("#advisor-game-results"),
    candidates: document.querySelector("#advisor-candidate-results"),
    costs: document.querySelector("#advisor-cost-summary"),
    nextSteps: document.querySelector("#advisor-next-steps"),
    userReport: document.querySelector("#advisor-user-report"),
    disclaimer: document.querySelector("#advisor-disclaimer"),
  };
  let projection = null;
  let catalogues = null;
  let profileState = null;

  if (
    !workspace || !form || !status || !errorNotice || !profileSelect || !profileGpuSelect ||
    !profileStorageSelect || !profileLoadButton || !profileStatus || !results || !submitButton ||
    Object.values(fields).some((field) => !field) ||
    Object.values(resultTargets).some((target) => !target)
  ) {
    console.error("Upgrade advisor markup is incomplete.");
    return;
  }

  function textElement(tagName, className, value) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    element.textContent = value == null ? "" : String(value);
    return element;
  }

  function setError(message) {
    errorNotice.textContent = message;
    errorNotice.hidden = !message;
  }

  function setDisabled(disabled) {
    workspace.querySelectorAll("fieldset, input, select, textarea, button").forEach((control) => {
      if (control !== profileSelect && control !== profileGpuSelect && control !== profileStorageSelect &&
          control !== profileLoadButton) control.disabled = disabled;
    });
    submitButton.disabled = disabled;
  }

  function numberOrNull(input) {
    if (!input.value.trim()) return null;
    const value = input.valueAsNumber;
    return Number.isFinite(value) ? value : null;
  }

  function componentName(family, id, fallback) {
    const records = projection && projection[family === "cpu" ? "cpus" : "gpus"];
    const record = records && records.find((item) => item.id === id);
    return record ? record.name : fallback || (id ? `Unavailable catalogue ID ${id}` : "Manual / unknown");
  }

  function findProfile() {
    return profileState && profileState.ok
      ? profileState.profiles.find((profile) => profile.id === profileSelect.value) || null
      : null;
  }

  function populateProfileDevices() {
    const profile = findProfile();
    profileGpuSelect.replaceChildren(new Option("No graphics device selected", ""));
    profileStorageSelect.replaceChildren(new Option("No storage device selected", ""));
    if (!profile) {
      profileGpuSelect.disabled = true;
      profileStorageSelect.disabled = true;
      profileLoadButton.disabled = true;
      return;
    }
    profile.graphics.devices.forEach((device) => {
      const label = `${device.role} — ${componentName("gpu", device.catalogueId, device.manualModel)} [${device.id}]`;
      profileGpuSelect.append(new Option(label, device.id));
    });
    profile.storage.devices.forEach((device) => {
      const available = device.availableCapacityGB === null
        ? "available space unknown"
        : `${device.availableCapacityGB} GB available`;
      profileStorageSelect.append(new Option(`${device.label} — ${device.technology}, ${available}`, device.id));
    });
    profileGpuSelect.value = profile.graphics.devices[0] ? profile.graphics.devices[0].id : "";
    profileStorageSelect.value = profile.storage.gameInstallStorageId ||
      (profile.storage.devices[0] ? profile.storage.devices[0].id : "");
    profileGpuSelect.disabled = profile.graphics.devices.length === 0;
    profileStorageSelect.disabled = profile.storage.devices.length === 0;
    profileLoadButton.disabled = false;
  }

  function loadSavedProfiles() {
    const profileApi = window.NeonCoreMyRig;
    if (!profileApi) {
      profileStatus.textContent = "The local profile module is unavailable.";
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
    profileSelect.replaceChildren(new Option("Choose a saved profile", ""));
    profileState.profiles.forEach((profile) => profileSelect.append(new Option(profile.name, profile.id)));
    const initial = profileState.activeProfileId ||
      (profileState.profiles[0] && profileState.profiles[0].id);
    if (initial) profileSelect.value = initial;
    profileSelect.disabled = profileState.profiles.length === 0;
    populateProfileDevices();
    if (profileState.profiles.length === 0) {
      profileStatus.textContent = "No local profile found. A temporary configuration can be entered below.";
    }
  }

  function loadProfileIntoForm() {
    const profile = findProfile();
    if (!profile) {
      profileStatus.textContent = "Choose a saved profile first.";
      return;
    }
    const device = profile.graphics.devices.find((item) => item.id === profileGpuSelect.value) || null;
    const storage = profile.storage.devices.find((item) => item.id === profileStorageSelect.value) || null;
    const platformValues = ["windows", "linux", "macos", "steam-deck"];
    fields.deviceCategory.value = profile.deviceCategory || "unknown";
    fields.platform.value = platformValues.includes(profile.operatingSystem) ? profile.operatingSystem : "";
    fields.osVersion.value = profile.osVersion || "";
    fields.architecture.value = profile.architecture || "unknown";
    fields.cpu.value = profile.processor.catalogueId &&
      Array.from(fields.cpu.options).some((option) => option.value === profile.processor.catalogueId)
      ? profile.processor.catalogueId : "";
    fields.cpuManual.value = profile.processor.manualModel || "";
    fields.gpu.value = device && device.catalogueId &&
      Array.from(fields.gpu.options).some((option) => option.value === device.catalogueId)
      ? device.catalogueId : "";
    fields.gpuManual.value = device && device.manualModel || "";
    fields.memory.value = profile.memory.capacityGB === null ? "" : String(profile.memory.capacityGB);
    fields.memoryType.value = profile.memory.type === "unknown" ? "" : profile.memory.type;
    fields.storage.value = storage && storage.availableCapacityGB !== null
      ? String(storage.availableCapacityGB) : "";
    fields.storageType.value = storage
      ? (["ssd", "nvme"].includes(storage.technology) ? "ssd" : storage.technology === "hdd" ? "hdd" : "other")
      : "unknown";
    fields.motherboard.value = profile.optional.motherboard || "";
    fields.psu.value = profile.optional.powerSupplyW === null ? "" : String(profile.optional.powerSupplyW);
    fields.cooling.value = profile.optional.coolingConfiguration || "";
    fields.linuxRoute.value = "unknown";
    clearManualFields("current-cpu");
    clearManualFields("current-gpu");
    const cpuSpecs = profile.processor.userSpecifications || {};
    ["physicalCores", "performanceCores", "efficiencyCores", "threads", "baseClockMHz", "boostClockMHz", "cacheMB"].forEach((key) => {
      setManualField("current-cpu", key, cpuSpecs[key]);
    });
    if (device && (device.role === "dedicated" || device.role === "integrated")) {
      setManualField("current-gpu", "gpuType", device.role);
    }
    if (device && device.role === "dedicated") setManualField("current-gpu", "memoryCapacityGB", device.vramGB);
    const reportedApis = device && device.capabilities && device.capabilities.graphicsApis
      ? Object.keys(device.capabilities.graphicsApis).filter((apiName) => device.capabilities.graphicsApis[apiName] === "supported")
      : [];
    if (reportedApis.length) setManualField("current-gpu", "graphicsApis", reportedApis.join("\n"));
    profileStatus.textContent = [
      `Loaded “${profile.name}” into the temporary form.`,
      device && device.catalogueId ? "" : "Select only the relevant GPU; manual specifications are not catalogue evidence.",
      storage && storage.availableCapacityGB === null ? "Available storage is unknown; total capacity was not substituted." : "",
      fields.platform.value ? "" : "The profile operating system is unknown or unsupported; choose a platform explicitly.",
      profile.graphics.devices.length > 1 ? "One graphics device was selected; integrated and dedicated device values are not combined." : "",
      profile.processor.catalogueId && !fields.cpu.value ? "The saved CPU catalogue identity is unavailable; only profile-entered values are used." : "",
      device && device.catalogueId && !fields.gpu.value ? "The saved GPU catalogue identity is unavailable; only profile-entered values are used." : "",
    ].filter(Boolean).join(" ");
  }

  function populateCatalogues() {
    projection.games.forEach((game) => fields.games.append(new Option(game.name, game.id)));
    projection.cpus.forEach((cpu) => {
      fields.cpu.append(new Option(cpu.name || `Unavailable catalogue ID ${cpu.id}`, cpu.id));
      fields.cpuCandidate.append(new Option(cpu.name || `Unavailable catalogue ID ${cpu.id}`, cpu.id));
    });
    projection.gpus.forEach((gpu) => {
      fields.gpu.append(new Option(gpu.name || `Unavailable catalogue ID ${gpu.id}`, gpu.id));
      fields.gpuCandidate.append(new Option(gpu.name || `Unavailable catalogue ID ${gpu.id}`, gpu.id));
    });
  }

  function selectedGameIds() {
    return Array.from(fields.games.selectedOptions, (option) => option.value);
  }

  function readObjectives() {
    const preferences = {};
    objectiveInputs.forEach((input) => { preferences[input.value] = input.checked; });
    preferences.currentProblems = fields.problems.value.trim();
    preferences.gameIds = selectedGameIds();
    return preferences;
  }

  function readManualComponent(prefix, model) {
    const group = document.querySelector(`[data-manual-component="${prefix}"]`);
    if (!group) return null;
    const values = {};
    if (model && model.trim()) values.model = model.trim();
    group.querySelectorAll("[data-manual-key]").forEach((input) => {
      const key = input.dataset.manualKey;
      if (input.type === "number") {
        if (input.value.trim()) values[key] = input.valueAsNumber;
      } else if (input.value.trim()) values[key] = input.value.trim();
    });
    return Object.keys(values).length ? values : null;
  }

  function readManualGraphicsApiSupport(values) {
    const compatibilityApi = window.NeonCoreGameCompatibility;
    const apiNames = compatibilityApi && Array.isArray(compatibilityApi.apiNames) ? compatibilityApi.apiNames : [];
    const entered = values && typeof values.graphicsApis === "string"
      ? values.graphicsApis.split(/[\r\n,]+/).map((value) => value.trim().toLowerCase()).filter(Boolean)
      : [];
    const support = {};
    apiNames.forEach((apiName) => {
      if (entered.includes(apiName.toLowerCase())) support[apiName] = "supported";
    });
    return support;
  }

  function readManualRequirements() {
    const manualFields = Array.from(document.querySelectorAll("[data-manual-game-key]"));
    const hasRequirements = manualFields.some((field) => field.dataset.manualGameKey.endsWith(".architecture") ? field.value !== "unknown" : field.value.trim());
    if (!hasRequirements) return null;
    const requirements = {
      name: fields.manualGameName.value.trim(),
      platform: fields.manualGamePlatform.value,
      minimum: { architecture: "unknown", parsed: {}, qualifications: [] },
      recommended: { architecture: "unknown", parsed: {}, qualifications: [] },
    };
    const parsedKeys = ["operatingSystem", "cpu", "gpu", "memoryGB", "storageGB", "storageType", "graphicsApi"];
    ["minimum", "recommended"].forEach((tier) => {
      const parsed = {};
      parsedKeys.forEach((key) => {
        const field = document.querySelector(`[data-manual-game-key="${tier}.${key}"]`);
        if (key === "memoryGB" || key === "storageGB") parsed[key] = field && field.value.trim() ? field.valueAsNumber : null;
        else parsed[key] = field && field.value.trim() ? field.value.trim() : null;
      });
      const architecture = document.querySelector(`[data-manual-game-key="${tier}.architecture"]`);
      const qualifications = document.querySelector(`[data-manual-game-key="${tier}.qualifications"]`);
      requirements[tier] = {
        architecture: architecture ? architecture.value : "unknown",
        parsed,
        qualifications: qualifications && qualifications.value.trim()
          ? qualifications.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean)
          : [],
      };
    });
    return requirements;
  }

  function setManualField(prefix, key, value) {
    const field = document.querySelector(`[data-manual-component="${prefix}"] [data-manual-key="${key}"]`);
    if (field && value !== null && value !== undefined) field.value = String(value);
  }

  function clearManualFields(prefix) {
    const group = document.querySelector(`[data-manual-component="${prefix}"]`);
    if (group) group.querySelectorAll("[data-manual-key]").forEach((field) => { field.value = ""; });
  }

  function updateCandidateSource(family) {
    const source = fields[family + "CandidateSource"].value;
    const candidateSelect = fields[family + "Candidate"];
    const candidateLabel = candidateSelect.closest("label");
    const manualFields = document.querySelector(`[data-manual-component="${family}-candidate"]`);
    candidateLabel.hidden = source !== "catalogue";
    candidateSelect.disabled = source !== "catalogue";
    if (manualFields) {
      manualFields.hidden = source !== "manual";
      manualFields.open = source === "manual";
      manualFields.querySelectorAll("input, select, textarea").forEach((field) => {
        field.disabled = source !== "manual";
      });
    }
  }

  function updateCandidateSources() {
    updateCandidateSource("cpu");
    updateCandidateSource("gpu");
  }
  function readConfiguration() {
    const manualComponents = {};
    const cpuValues = readManualComponent("current-cpu", fields.cpuManual.value);
    const gpuValues = readManualComponent("current-gpu", fields.gpuManual.value);
    const graphicsApiSupport = readManualGraphicsApiSupport(gpuValues);
    if (!fields.cpu.value && cpuValues) manualComponents.cpu = cpuValues;
    if (!fields.gpu.value && gpuValues) manualComponents.gpu = gpuValues;
    const configuration = {
      deviceCategory: fields.deviceCategory.value,
      operatingSystemVersion: fields.osVersion.value.trim(),
      architecture: fields.architecture.value,
      cpuManualModel: fields.cpuManual.value.trim(),
      gpuManualModel: fields.gpuManual.value.trim(),
      motherboard: fields.motherboard.value.trim(),
      memoryType: fields.memoryType.value.trim() || "unknown",
      powerSupplyW: numberOrNull(fields.psu),
      coolingConfiguration: fields.cooling.value.trim(),
      compatibility: {
        platform: fields.platform.value,
        linuxRoute: fields.linuxRoute.value,
        osVersion: fields.osVersion.value.trim(),
        systemArchitecture: fields.architecture.value,
        cpuId: fields.cpu.value || null,
        gpuId: fields.gpu.value || null,
        gpuMemoryGB: !fields.gpu.value && gpuValues && gpuValues.gpuType === "dedicated" && typeof gpuValues.memoryCapacityGB === "number"
          ? gpuValues.memoryCapacityGB : null,
        cpuName: fields.cpu.value ? null : fields.cpuManual.value.trim() || null,
        gpuName: fields.gpu.value ? null : fields.gpuManual.value.trim() || null,
        memoryGB: numberOrNull(fields.memory),
        availableStorageGB: numberOrNull(fields.storage),
        storageType: fields.storageType.value,
        graphicsApiSupport,
        additionalCapabilities: {
          metalCapable: "unknown",
          driverStatus: "unknown",
          shaderModel: "",
          usesVR: "unknown",
          steamVRInstalled: "unknown",
        },
      },
    };
    if (Object.keys(manualComponents).length) configuration.manualComponents = manualComponents;
    return configuration;
  }

  function readCandidates() {
    const candidates = [];
    ["cpu", "gpu"].forEach((family) => {
      const source = fields[family + "CandidateSource"].value;
      const price = numberOrNull(fields[family + "Price"]);
      if (source === "catalogue" && fields[family + "Candidate"].value) {
        candidates.push({ family, candidateId: fields[family + "Candidate"].value, price });
      } else if (source === "manual") {
        const values = readManualComponent(`${family}-candidate`, "");
        candidates.push({ family, manualSpecifications: values || {}, price });
      }
    });
    return candidates;
  }

  function fieldValueLabel(field) {
    if (!field || field.value === null || field.value === undefined) return "Unknown";
    let value = field.value;
    if (Array.isArray(value)) value = value.join(", ");
    else if (typeof value === "object") {
      if (Object.prototype.hasOwnProperty.call(value, "count")) {
        value = `${value.count} ${value.label || ""}`.trim();
      } else value = JSON.stringify(value);
    }
    return `${value}${field.unit ? ` ${field.unit}` : ""}`;
  }

  function fieldCell(field) {
    const cell = document.createElement("td");
    cell.append(textElement("span", "", fieldValueLabel(field)));
    cell.append(textElement(
      "span",
      "upgrade-advisor-provenance",
      `Provenance: ${field ? field.publicationStatus || "unknown" : "unavailable"}`,
    ));
    if (field && field.sources && field.sources.length) {
      const details = document.createElement("details");
      details.append(textElement("summary", "", `Evidence sources (${field.sources.length})`));
      const list = document.createElement("ul");
      field.sources.forEach((source) => {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = source.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = source.id || "Source record";
        item.append(link);
        item.append(textElement(
          "span",
          "",
          ` · recorded verified date ${source.verifiedAt || "unknown"} · ${source.publicationStatus || "publication status unknown"}`,
        ));
        list.append(item);
      });
      details.append(list);
      cell.append(details);
    }
    return cell;
  }

  function stateBadge(state) {
    const labels = {
      meets: "Meets",
      below: "Below",
      unknown: "Unknown",
      incomparable: "Incomparable",
      "not-applicable": "Not applicable",
      "documented-shortfall": "Documented shortfall",
      "insufficient-evidence": "Insufficient evidence",
      "no-demonstrated-need": "No demonstrated need",
      concern: "Compatibility concern",
      "addresses-check": "Addresses this requirement check only",
      "does-not-address": "Does not address this shortfall",
    };
    const badge = textElement("span", "upgrade-advisor-state", labels[state] || state || "Unknown");
    badge.dataset.state = state || "unknown";
    return badge;
  }

  function appendEmpty(container, message) {
    container.replaceChildren(textElement("p", "upgrade-advisor-empty", message));
  }

  function renderSources(container, sources) {
    if (!sources || sources.length === 0) return;
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = `Evidence sources (${sources.length})`;
    details.append(summary);
    const list = document.createElement("ul");
    sources.forEach((source) => {
      const item = document.createElement("li");
      if (source.url) {
        const link = document.createElement("a");
        link.href = source.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = source.id || "Source record";
        item.append(link);
      } else {
        item.textContent = source.id || "Source record";
      }
      list.append(item);
    });
    details.append(list);
    container.append(details);
  }

  function renderShortfalls(assessment) {
    const target = resultTargets.shortfalls;
    target.replaceChildren();
    if (assessment.shortfalls.length === 0) {
      appendEmpty(target, assessment.outcome === "no-demonstrated-need"
        ? "No selected minimum requirement shortfall was demonstrated. This is not a playability guarantee."
        : "No documented shortfall was established. Unknown results remain separate from passing results.");
      return;
    }
    assessment.shortfalls.forEach((shortfall) => {
      const card = document.createElement("article");
      card.className = "upgrade-advisor-result-card";
      card.append(stateBadge(shortfall.status));
      card.append(textElement("h4", "", `${shortfall.gameName} — ${shortfall.label}`));
      card.append(textElement("p", "", shortfall.explanation));
      if (shortfall.provenance) card.append(textElement("p", "upgrade-advisor-provenance", shortfall.provenance));
      if (shortfall.requirement !== null && shortfall.requirement !== undefined) {
        card.append(textElement("p", "", `Recorded requirement: ${shortfall.requirement}`));
      }
      renderSources(card, shortfall.sources);
      target.append(card);
    });
  }

  function renderRecommendations(assessment) {
    const target = resultTargets.recommendations;
    target.replaceChildren();
    if (assessment.recommendations.length === 0) {
      const message = assessment.outcome === "no-demonstrated-need"
        ? "No upgrade is recommended by the selected minimum-requirement evidence. A preference or user-reported problem alone does not establish a hardware limitation."
        : "There is not enough documented evidence to recommend an upgrade. Add a target game or gather more specific device and performance information.";
      appendEmpty(target, message);
      return;
    }
    assessment.recommendations.forEach((recommendation) => {
      const card = document.createElement("article");
      card.className = "upgrade-advisor-result-card";
      card.append(textElement("h4", "", recommendation.title));
      card.append(textElement("p", "", `Issue: ${recommendation.issue}`));
      card.append(textElement("p", "", `Evidence: ${recommendation.evidence}`));
      card.append(textElement("p", "", `Established: ${recommendation.establishedImprovement}`));
      card.append(textElement("p", "", `Uncertain: ${recommendation.uncertain}`));
      card.append(textElement("p", "", `Compatibility: ${recommendation.compatibility}`));
      target.append(card);
    });
  }

  function renderGameResults(assessment) {
    const target = resultTargets.games;
    target.replaceChildren();
    if (assessment.assessments.length === 0) {
      appendEmpty(target, "No games selected. Select a target game to assess its documented requirements.");
      return;
    }
    assessment.assessments.forEach((game) => {
      const card = document.createElement("article");
      card.className = "upgrade-advisor-result-card";
      if (!game.valid) {
        card.append(textElement("h4", "", game.gameId));
        card.append(stateBadge("unknown"));
        card.append(textElement("p", "", game.error));
      } else {
        card.append(textElement("h4", "", game.game.name));
        if (game.mode === "manual") card.append(textElement("p", "upgrade-advisor-provenance", "User-provided requirements; independently unverified and not official publisher data."));
        card.append(stateBadge(game.minimum.overall.status));
        card.append(textElement("p", "", `Minimum: ${game.minimum.overall.summary}`));
        card.append(stateBadge(game.recommended.overall.status));
        card.append(textElement("p", "", `Recommended: ${game.recommended.overall.summary}`));
        card.append(stateBadge(game.platformAssessment.status));
        card.append(textElement("p", "", `Platform: ${game.platformAssessment.explanation}`));
        if (game.mode === "manual") {
          renderManualTierDetails(card, game.minimum, "Minimum");
          renderManualTierDetails(card, game.recommended, "Recommended");
        }
      }
      target.append(card);
    });
  }

  function renderManualTierDetails(card, tier, label) {
    const heading = textElement("h5", "", `${label} requirement details`);
    card.append(heading);
    if (!tier.exists) {
      card.append(textElement("p", "upgrade-advisor-empty", `No ${label.toLowerCase()} requirement details were entered for this platform and route; this is unknown, not a pass.`));
      return;
    }
    const list = document.createElement("ul");
    list.className = "upgrade-advisor-manual-requirement-rows";
    tier.rows.forEach((row) => {
      const item = document.createElement("li");
      item.append(stateBadge(row.status));
      item.append(document.createTextNode(" "));
      item.append(textElement("strong", "", `${row.label}:`));
      item.append(document.createTextNode(` ${row.explanation}`));
      if (row.requirement !== null && row.requirement !== undefined) {
        item.append(textElement("span", "", ` Entered requirement: ${row.requirement}`));
      }
      list.append(item);
    });
    card.append(list);
  }

  function renderCandidateResults(assessment) {
    const target = resultTargets.candidates;
    target.replaceChildren();
    if (assessment.candidates.length === 0) {
      appendEmpty(target, "No replacement candidates selected. Candidate choices are not recommendations.");
      return;
    }
    assessment.candidates.forEach((candidate) => {
      const card = document.createElement("article");
      card.className = "upgrade-advisor-result-card";
      const title = candidate.name || componentName(
        candidate.family,
        candidate.candidateId,
        `Unavailable catalogue ID ${candidate.candidateId}`,
      );
      card.append(textElement("h4", "", `${candidate.family.toUpperCase()} candidate: ${title}`));
      card.append(textElement("p", "upgrade-advisor-provenance", `Provenance: ${candidate.provenance}`));
      if (!candidate.comparison.valid) {
        card.append(stateBadge("unknown"));
        card.append(textElement("p", "", candidate.comparison.error));
      } else {
        card.append(textElement("p", "", candidate.comparison.context));
        const table = document.createElement("table");
        table.className = "upgrade-advisor-comparison";
        const header = document.createElement("thead");
        const headerRow = document.createElement("tr");
        ["Specification", "Current", "Candidate", "Comparison"].forEach((label) => {
          const columnHeading = textElement("th", "", label);
          columnHeading.scope = "col";
          headerRow.append(columnHeading);
        });
        header.append(headerRow);
        table.append(header);
        const body = document.createElement("tbody");
        candidate.comparison.rows.forEach((row) => {
          const tr = document.createElement("tr");
          const rowHeading = textElement("th", "", row.label);
          rowHeading.scope = "row";
          tr.append(rowHeading);
          tr.append(fieldCell(row.a));
          tr.append(fieldCell(row.b));
          const difference = document.createElement("td");
          difference.append(textElement("span", "", row.difference.message));
          if (row.explanation) difference.append(textElement("small", "", ` ${row.explanation}`));
          tr.append(difference);
          body.append(tr);
        });
        table.append(body);
        const tableScroll = document.createElement("div");
        tableScroll.className = "upgrade-advisor-comparison-scroll";
        tableScroll.setAttribute("role", "region");
        tableScroll.setAttribute("tabindex", "0");
        tableScroll.setAttribute("aria-label", `${title} specification comparison`);
        tableScroll.append(table);
        card.append(tableScroll);
        card.append(textElement("p", "", candidate.comparison.disclaimer));
      }
      const checks = document.createElement("ul");
      candidate.compatibility.checks.forEach((check) => {
        const item = document.createElement("li");
        item.append(stateBadge(check.status));
        item.append(document.createTextNode(`${check.key}: ${check.explanation}`));
        checks.append(item);
      });
      card.append(textElement("h4", "", "Compatibility considerations"));
      card.append(checks);
      if (candidate.impacts.length) {
        card.append(textElement("h4", "", "Effect on documented minimum and recommended shortfalls"));
        const impactList = document.createElement("ul");
        candidate.impacts.forEach((impact) => {
          const item = document.createElement("li");
          item.append(stateBadge(impact.status));
          const tier = impact.tier === "recommended" ? "Recommended" : "Minimum";
          item.append(document.createTextNode(`${tier} requirement: ${impact.gameName} — ${impact.requirement}: ${impact.explanation}`));
          impactList.append(item);
        });
        card.append(impactList);
      } else {
        card.append(textElement("p", "", "No documented minimum or recommended shortfall is available to assess against this candidate."));
      }
      card.append(textElement("p", "", candidate.compatibility.note));
      target.append(card);
    });
  }

  function formatMoney(amount, currency) {
    if (amount === null || amount === undefined) return "Unknown";
    return `${currency} ${amount.toFixed(2)}`;
  }

  function renderCostSummary(assessment) {
    const costs = assessment.costSummary;
    resultTargets.costs.replaceChildren(
      textElement("p", "", `Currency: ${costs.currency}`),
      textElement("p", "", `Maximum budget: ${formatMoney(costs.budget, costs.currency)}`),
      textElement("p", "", `Estimated selected-candidate total: ${formatMoney(costs.estimatedTotal, costs.currency)}`),
      textElement("p", "", `Remaining budget: ${formatMoney(costs.remainingBudget, costs.currency)}`),
      textElement("p", "", costs.explanation),
    );
  }

  function renderUserReport(assessment) {
    const report = assessment.userReported;
    const target = resultTargets.userReport;
    target.replaceChildren();
    const objectives = Object.keys(assessment.objectives).filter((key) => assessment.objectives[key]);
    target.append(textElement("p", "", objectives.length
      ? `Preferences: ${objectives.join(", ")}. Preferences are not verified technical limitations.`
      : "No objectives selected. Objectives are preferences, not evidence of a hardware limitation."));
    target.append(textElement("p", "", report.currentProblems
      ? `Current problems (user-reported): ${report.currentProblems}`
      : "No current problems were entered."));
    const observations = report.observedPerformance;
    const valueOrUnknown = (value, unit) => value === null ? "Unknown" : `${value} ${unit}`;
    target.append(textElement("p", "", `Observed FPS: ${valueOrUnknown(observations.fps, "FPS")}; GPU utilisation: ${valueOrUnknown(observations.gpuUtilizationPercent, "%")}; memory use: ${valueOrUnknown(observations.memoryUsageGB, "GB")}.`));
    target.append(textElement("p", "", report.provenance));
  }

  function renderAssessment(assessment) {
    results.hidden = false;
    resultTargets.title.textContent = assessment.outcome === "documented-shortfall"
      ? "Review the documented shortfalls"
      : assessment.outcome === "no-demonstrated-need"
        ? "No upgrade need demonstrated"
        : "More evidence is needed";
    resultTargets.summary.textContent = assessment.summary;
    resultTargets.nextSteps.replaceChildren(...assessment.nextSteps.map((step) => textElement("li", "", step)));
    resultTargets.disclaimer.textContent = assessment.disclaimer;
    renderShortfalls(assessment);
    renderRecommendations(assessment);
    renderGameResults(assessment);
    renderCandidateResults(assessment);
    renderCostSummary(assessment);
    renderUserReport(assessment);
    results.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function enableManualAssessment(message) {
    catalogues = null;
    projection = { valid: true, mode: "public", games: [], cpus: [], gpus: [] };
    loadSavedProfiles();
    setDisabled(false);
    profileSelect.disabled = !profileState || !profileState.ok || profileState.profiles.length === 0;
    updateCandidateSources();
    status.textContent = "Catalogue data is unavailable. Manual requirements and a temporary system assessment remain available.";
    setError(`${message} Manual inputs remain local and can still be assessed.`);
  }

  async function loadCatalogues() {
    workspace.setAttribute("aria-busy", "true");
    setDisabled(true);
    results.hidden = true;
    setError("");
    status.textContent = "Loading optional local catalogues; manual assessment will remain available.";
    try {
      const entries = await Promise.all(files.map(async ({ key, url }) => {
        try {
          const response = await fetch(url, { headers: { Accept: "application/json" } });
          if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
          return { key, value: await response.json(), error: null };
        } catch (error) {
          return { key, value: null, error: error.message || `${url} could not be loaded` };
        }
      }));
      const failed = entries.filter((entry) => entry.error);
      if (failed.length) {
        enableManualAssessment(`Catalogue sources unavailable: ${failed.map((entry) => entry.error).join("; ")}`);
        return;
      }
      catalogues = Object.fromEntries(entries.map((entry) => [entry.key, entry.value]));
      const validator = window.NeonCoreCatalogueValidation;
      if (!validator || typeof validator.validateCatalogues !== "function") {
        enableManualAssessment("Catalogue validation is unavailable.");
        return;
      }
      const validation = validator.validateCatalogues(catalogues);
      if (!validation.valid) {
        enableManualAssessment(`Catalogue validation failed: ${validation.errors.slice(0, 5).join("; ")}`);
        return;
      }
      const compatibilityApi = window.NeonCoreGameCompatibility;
      const hardwareApi = window.NeonCoreHardwareComparison;
      if (!compatibilityApi || !hardwareApi || !window.NeonCoreUpgradeAdvisor) {
        enableManualAssessment("One or more assessment engines are unavailable.");
        return;
      }
      projection = compatibilityApi.projectCatalogues(catalogues, "public", hardwareApi);
      if (!projection.valid) {
        enableManualAssessment(`Catalogue projection failed: ${projection.errors.join("; ")}`);
        return;
      }
      populateCatalogues();
      loadSavedProfiles();
      setDisabled(false);
      profileSelect.disabled = !profileState || !profileState.ok || profileState.profiles.length === 0;
      updateCandidateSources();
      status.textContent = projection.games.length || projection.cpus.length || projection.gpus.length
        ? "Local catalogue sources are ready. Manual requirements, temporary configurations, and My Rig profiles are also available."
        : "No game or hardware catalogues are published. Manual assessment and My Rig profiles are ready.";
    } catch (error) {
      enableManualAssessment(error.message || "The local catalogue could not be loaded.");
    } finally {
      workspace.setAttribute("aria-busy", "false");
    }
  }
  fields.cpuCandidateSource.addEventListener("change", () => updateCandidateSource("cpu"));
  fields.gpuCandidateSource.addEventListener("change", () => updateCandidateSource("gpu"));
  profileSelect.addEventListener("change", populateProfileDevices);
  profileLoadButton.addEventListener("click", loadProfileIntoForm);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    setError("");
    if (!form.reportValidity()) return;
    const objectives = readObjectives();
    const input = {
      configuration: readConfiguration(),
      objectives: objectives,
      proposedUpgrades: readCandidates(),
      budget: {
        amount: numberOrNull(fields.budget),
        currency: fields.currency.value,
      },
      observedPerformance: {
        fps: numberOrNull(fields.fps),
        gpuUtilizationPercent: numberOrNull(fields.gpuUse),
        memoryUsageGB: numberOrNull(fields.memoryUse),
      },
      manualRequirements: readManualRequirements(),
    };
    const assessment = window.NeonCoreUpgradeAdvisor.assess(
      projection,
      input,
      window.NeonCoreGameCompatibility,
      window.NeonCoreHardwareComparison,
    );
    if (!assessment.valid) {
      setError(assessment.error);
      results.hidden = true;
      return;
    }
    renderAssessment(assessment);
    status.textContent = "Assessment complete. Unknown values and user-reported information remain identified.";
  });

  loadCatalogues();
})();
