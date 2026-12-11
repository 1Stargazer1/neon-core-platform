(() => {
  "use strict";

  const files = [
    { key: "games", url: "data/manual-runtime/games.json" },
    { key: "cpus", url: "data/manual-runtime/cpus.json" },
    { key: "gpus", url: "data/manual-runtime/gpus.json" },
    { key: "sources", url: "data/manual-runtime/sources.json" },
  ];
  const workspace = document.querySelector(".game-compatibility-workspace");
  const form = document.querySelector("#game-compatibility-form");
  const gameInput = document.querySelector("#compat-game");
  const gameOptions = document.querySelector("#compat-game-options");
  const modeInputs = Array.from(document.querySelectorAll('input[name="compat-mode"]'));
  const catalogueGameFields = document.querySelector("#compat-catalogue-game-fields");
  const manualGameFields = document.querySelector("#compat-manual-game-fields");
  const manualNameInput = document.querySelector("#compat-manual-name");
  const manualRequirementPlatformInput = document.querySelector("#compat-requirements-platform");
  const platformInput = document.querySelector("#compat-platform");
  const linuxRouteField = document.querySelector("#compat-linux-route-field");
  const linuxRouteInput = document.querySelector("#compat-linux-route");
  const osVersionInput = document.querySelector("#compat-os-version");
  const architectureInput = document.querySelector("#compat-architecture");
  const cpuInput = document.querySelector("#compat-cpu");
  const cpuOptions = document.querySelector("#compat-cpu-options");
  const gpuInput = document.querySelector("#compat-gpu");
  const gpuOptions = document.querySelector("#compat-gpu-options");
  const memoryInput = document.querySelector("#compat-memory");
  const cpuThreadsInput = document.querySelector("#compat-cpu-threads");
  const gpuMemoryInput = document.querySelector("#compat-gpu-memory");
  const storageInput = document.querySelector("#compat-storage");
  const storageTypeInput = document.querySelector("#compat-storage-type");
  const apiFieldset = document.querySelector("#compat-api-fieldset");
  const apiInputs = document.querySelector("#compat-api-inputs");
  const additionalFieldset = document.querySelector("#compat-additional-fieldset");
  const metalInput = document.querySelector("#compat-metal");
  const shaderModelInput = document.querySelector("#compat-shader-model");
  const driverInput = document.querySelector("#compat-drivers");
  const vrInput = document.querySelector("#compat-vr");
  const steamVrInput = document.querySelector("#compat-steamvr");
  const submitButton = document.querySelector("#compat-submit");
  const status = document.querySelector("#compat-status");
  const retryButton = document.querySelector("#compat-retry");
  const errorNotice = document.querySelector("#compat-error");
  const results = document.querySelector("#compat-results");
  const resultTitle = document.querySelector("#compat-results-title");
  const resultDisclaimer = document.querySelector("#compat-results-disclaimer");
  const platformResult = document.querySelector("#compat-platform-result");
  const minimumResult = document.querySelector("#compat-minimum");
  const recommendedResult = document.querySelector("#compat-recommended");
  const referenceList = document.querySelector("#compat-references");
  const profileSelect = document.querySelector("#compat-profile-select");
  const profileGpuSelect = document.querySelector("#compat-profile-gpu");
  const profileStorageSelect = document.querySelector("#compat-profile-storage");
  const profileLoadButton = document.querySelector("#compat-profile-load");
  const profileStatus = document.querySelector("#compat-profile-status");
  const labels = {
    games: new Map(),
    cpus: new Map(),
    gpus: new Map(),
  };
  let projection = null;
  let hardwareProjection = null;
  let catalogueAvailable = false;
  let profileState = null;

  if (
    !workspace || !form || !gameInput || !gameOptions || modeInputs.length !== 2 ||
    !catalogueGameFields || !manualGameFields || !manualNameInput || !manualRequirementPlatformInput ||
    !cpuThreadsInput || !gpuMemoryInput || !platformInput || !linuxRouteField ||
    !linuxRouteInput || !osVersionInput || !architectureInput || !cpuInput || !cpuOptions ||
    !gpuInput || !gpuOptions || !memoryInput || !storageInput || !storageTypeInput ||
    !apiFieldset || !apiInputs || !additionalFieldset || !metalInput || !shaderModelInput || !driverInput || !vrInput ||
    !steamVrInput || !submitButton || !status || !retryButton || !errorNotice || !results ||
    !resultTitle || !resultDisclaimer || !platformResult || !minimumResult ||
    !recommendedResult || !referenceList
    || !profileSelect || !profileGpuSelect || !profileStorageSelect ||
    !profileLoadButton || !profileStatus
  ) {
    console.error("Game compatibility markup is incomplete.");
    return;
  }

  function textElement(tagName, className, value) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    element.textContent = value;
    return element;
  }

  function selectedMode() {
    const selected = modeInputs.find((input) => input.checked);
    return selected ? selected.value : "manual";
  }

  function updateModeFields() {
    const manual = selectedMode() === "manual";
    catalogueGameFields.hidden = manual;
    manualGameFields.hidden = !manual;
    gameInput.disabled = manual || !catalogueAvailable;
    gameInput.required = !manual && catalogueAvailable;
    manualGameFields.querySelectorAll("input, select, textarea").forEach((control) => {
      control.disabled = !manual;
    });
  }

  function setCatalogueAvailability(available) {
    catalogueAvailable = available;
    updateModeFields();
  }

  function setError(message) {
    errorNotice.textContent = message;
    errorNotice.hidden = !message;
  }

  function stateLabel(state) {
    const labelsByState = {
      meets: "Meets requirement",
      below: "Below requirement",
      unknown: "Unknown",
      incomparable: "Incomparable",
      "not-applicable": "Not applicable",
    };
    return labelsByState[state] || "Unknown";
  }

  function createState(state) {
    const badge = textElement("span", "game-compatibility-state", stateLabel(state));
    badge.dataset.state = state;
    return badge;
  }

  function createSourceDetails(sources) {
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = `Evidence (${sources.length})`;
    details.append(summary);
    const list = document.createElement("ul");
    if (sources.length === 0) {
      list.append(textElement("li", "game-compatibility-source-note", "No source citation is available for this assessment row."));
    } else {
      sources.forEach((source) => {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = source.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = source.id || "Source record";
        item.append(link);
        item.append(textElement(
          "span",
          "game-compatibility-source-note",
          ` · verified ${source.verifiedAt || "date not recorded"} · ${source.licenseStatus || "licence unknown"} · ${source.publicationStatus || "publication status unknown"}`,
        ));
        list.append(item);
      });
    }
    details.append(list);
    return details;
  }

  function requirementText(row) {
    if (row.requirement === null || row.requirement === undefined || row.requirement === "") return null;
    if (row.key === "memoryGB" || row.key === "storageGB") return `${row.requirement} GB`;
    return String(row.requirement);
  }

  function renderRow(row, mode) {
    const article = document.createElement("article");
    article.className = "game-compatibility-row";
    article.append(createState(row.status));
    article.append(textElement("h4", "", row.label));
    const documentedRequirement = requirementText(row);
    if (documentedRequirement) {
      const requirementLabel = mode === "manual" ? "User-entered" : "Catalogue requirement";
      article.append(textElement("p", "game-compatibility-requirement", `${requirementLabel}: ${documentedRequirement}`));
    }
    article.append(textElement("p", "", row.explanation));
    article.append(createSourceDetails(row.sources || []));
    return article;
  }

  function renderTier(target, titleId, title, tier, mode) {
    target.replaceChildren();
    target.setAttribute("aria-labelledby", titleId);
    const heading = textElement("h3", "", title);
    heading.id = titleId;
    target.append(heading);
    target.append(textElement("p", "game-compatibility-overall", tier.overall.summary));
    target.append(createState(tier.overall.status));
    if (!tier.exists) return;
    tier.rows.forEach((row) => target.append(renderRow(row, mode)));
  }

  function renderReferences(references) {
    referenceList.replaceChildren();
    if (references.length === 0) {
      referenceList.append(textElement("li", "", "No external references are recorded for this game."));
      return;
    }
    references.forEach((reference) => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = reference.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = reference.label;
      item.append(link);
      if (reference.kind === "community-reference") {
        item.append(document.createTextNode(" — community reports are external references, not imported or independently verified."));
      }
      referenceList.append(item);
    });
  }

  function renderAssessment(assessment) {
    if (!assessment.valid) {
      setError(assessment.error || "The assessment could not be completed.");
      results.hidden = true;
      return;
    }
    setError("");
    resultTitle.textContent = `${assessment.mode === "manual" ? "Manual assessment: " : ""}${assessment.game.name} — ${platformLabel(assessment.platform)}`;
    resultDisclaimer.textContent = assessment.disclaimer;
    platformResult.replaceChildren(
      createState(assessment.platformAssessment.status),
      textElement("h3", "", assessment.platformAssessment.label),
      textElement("p", "", assessment.platformAssessment.explanation),
      createSourceDetails(assessment.platformAssessment.sources || []),
    );
    if (assessment.platformAssessment.requirement !== null &&
        assessment.platformAssessment.requirement !== undefined) {
      platformResult.insertBefore(
        textElement("p", "game-compatibility-requirement", `Recorded status or route: ${assessment.platformAssessment.requirement}`),
        platformResult.querySelector("details"),
      );
    }
    renderTier(minimumResult, "compat-minimum-title", "Minimum requirements", assessment.minimum, assessment.mode);
    renderTier(recommendedResult, "compat-recommended-title", "Recommended requirements", assessment.recommended, assessment.mode);
    renderReferences(assessment.references);
    status.textContent = assessment.mode === "manual"
      ? "Assessment updated. Manual requirements and system details are user-provided and independently unverified."
      : "Assessment updated. Results describe recorded requirements and evidence, not guaranteed compatibility or performance.";
    results.hidden = false;
  }

  function platformLabel(platform) {
    const labelsByPlatform = {
      windows: "Windows",
      linux: "Linux",
      macos: "macOS",
      "steam-deck": "Steam Deck",
    };
    return labelsByPlatform[platform] || platform;
  }

  function optionLabel(record, variant) {
    const suffix = variant && variant.value ? ` — ${variant.value}` : "";
    return `${record.name}${suffix} [${record.id}]`;
  }

  function populateOptions(records, list, map, variantKey) {
    list.replaceChildren();
    map.clear();
    records.forEach((record) => {
      const variant = record.fields ? record.fields[variantKey] : null;
      const choices = [optionLabel(record, variant)];
      if (!variantKey && Array.isArray(record.aliases)) {
        record.aliases.forEach((alias) => {
          if (alias && alias !== record.name) choices.push(`${alias} (${record.name}) [${record.id}]`);
        });
      }
      choices.forEach((label) => {
        map.set(label, record.id);
        const option = document.createElement("option");
        option.value = label;
        list.append(option);
      });
    });
  }

  function createApiInputs(apiNames) {
    apiInputs.replaceChildren();
    apiNames.forEach((apiName, index) => {
      const label = document.createElement("label");
      label.className = "game-compatibility-field";
      const labelText = textElement("span", "mono-label", apiName.toUpperCase());
      const select = document.createElement("select");
      select.className = "form-control";
      select.id = `compat-api-${index}`;
      select.dataset.apiName = apiName;
      [
        { value: "unknown", label: "Unknown" },
        { value: "supported", label: "Supported" },
        { value: "not-supported", label: "Not supported" },
      ].forEach((choice) => {
        const option = document.createElement("option");
        option.value = choice.value;
        option.textContent = choice.label;
        select.append(option);
      });
      label.append(labelText, select);
      apiInputs.append(label);
    });
  }

  function updatePlatformFields() {
    const isLinux = platformInput.value === "linux";
    linuxRouteField.hidden = !isLinux;
  }

  function numericInput(input) {
    if (!input.value.trim()) return null;
    return Number(input.value);
  }

  function componentSelection(input, map) {
    const value = input.value.trim();
    const id = value ? map.get(value) : null;
    return { id: id || null, manualName: value && !id ? value : null };
  }

  function selectedId(input, map, label) {
    if (!input.value.trim()) return null;
    const id = map.get(input.value);
    if (!id) throw new Error(`Choose ${label} from its complete catalogue suggestion.`);
    return id;
  }

  function selectedProfile() {
    if (!profileState || !profileState.ok) return null;
    return profileState.profiles.find((profile) => profile.id === profileSelect.value) || null;
  }

  function componentName(family, id, fallback) {
    const records = hardwareProjection && hardwareProjection[family];
    const record = records && records.find((item) => item.id === id);
    if (record) return record.name;
    return fallback || (id ? `Unavailable catalogue ID ${id}` : "Manual / unknown device");
  }

  function optionForId(map, id) {
    for (const [label, componentId] of map.entries()) {
      if (componentId === id) return label;
    }
    return null;
  }

  function populateProfileDevices() {
    const profile = selectedProfile();
    profileGpuSelect.replaceChildren();
    profileStorageSelect.replaceChildren();
    profileGpuSelect.append(new Option("No graphics device selected", ""));
    profileStorageSelect.append(new Option("No storage device selected", ""));
    if (!profile) {
      profileGpuSelect.disabled = true;
      profileStorageSelect.disabled = true;
      profileLoadButton.disabled = true;
      return;
    }
    profile.graphics.devices.forEach((device) => {
      const label = `${device.role} — ${componentName("gpus", device.catalogueId, device.manualModel)} [${device.id}]`;
      profileGpuSelect.append(new Option(label, device.id));
    });
    profile.storage.devices.forEach((device) => {
      profileStorageSelect.append(new Option(
        `${device.label} — ${device.technology}, ${device.availableCapacityGB === null ? "unknown" : `${device.availableCapacityGB} GB available`}`,
        device.id,
      ));
    });
    profileGpuSelect.value = profile.graphics.devices.length ? profile.graphics.devices[0].id : "";
    profileStorageSelect.value = profile.storage.gameInstallStorageId ||
      (profile.storage.devices.length ? profile.storage.devices[0].id : "");
    profileGpuSelect.disabled = profile.graphics.devices.length === 0;
    profileStorageSelect.disabled = profile.storage.devices.length === 0;
    profileLoadButton.disabled = false;
  }

  function loadSavedProfiles() {
    profileSelect.replaceChildren();
    const profileApi = window.NeonCoreMyRig;
    if (!profileApi) {
      profileSelect.append(new Option("Profile storage unavailable", ""));
      profileSelect.disabled = true;
      profileLoadButton.disabled = true;
      profileStatus.textContent = "The local profile module is unavailable.";
      return;
    }
    profileState = profileApi.createManager().load();
    if (!profileState.ok) {
      profileSelect.append(new Option("Profiles unavailable", ""));
      profileSelect.disabled = true;
      profileLoadButton.disabled = true;
      profileStatus.textContent = profileState.error;
      return;
    }
    profileSelect.append(new Option("Choose a profile", ""));
    profileState.profiles.forEach((profile) => {
      profileSelect.append(new Option(profile.name, profile.id));
    });
    const initial = profileState.activeProfileId || (profileState.profiles[0] && profileState.profiles[0].id);
    if (initial) profileSelect.value = initial;
    profileSelect.disabled = profileState.profiles.length === 0;
    populateProfileDevices();
    if (profileState.profiles.length === 0) {
      profileStatus.textContent = "No local profiles found. Create one in My Rig; saved values stay in this browser.";
    }
  }

  function loadProfileIntoAssessment() {
    const profile = selectedProfile();
    if (!profile) {
      profileStatus.textContent = "Choose a saved profile first.";
      return;
    }
    const device = profile.graphics.devices.find((item) => item.id === profileGpuSelect.value) || null;
    const storageDevice = profile.storage.devices.find((item) => item.id === profileStorageSelect.value) || null;
    const notices = [];
    if (["windows", "linux", "macos", "steam-deck"].includes(profile.operatingSystem)) {
      platformInput.value = profile.operatingSystem;
      updatePlatformFields();
      if (profile.operatingSystem === "linux") {
        linuxRouteInput.value = "unknown";
        notices.push("Choose native Linux or Proton explicitly; the profile does not infer a compatibility route.");
      }
    } else {
      notices.push("The profile operating system is unknown or unsupported by this assessment selector; platform was not changed.");
    }
    osVersionInput.value = profile.osVersion || "";
    architectureInput.value = profile.architecture;
    const cpuLabel = profile.processor.catalogueId
      ? optionForId(labels.cpus, profile.processor.catalogueId)
      : null;
    if (cpuLabel) {
      cpuInput.value = cpuLabel;
    } else {
      cpuInput.value = profile.processor.manualModel || "";
      if (profile.processor.catalogueId && !profile.processor.manualModel) {
        notices.push("The saved CPU has no current catalogue match. Its identity and performance remain unknown.");
      } else if (profile.processor.manualModel) {
        notices.push("The saved CPU name is user-entered and is not verified performance evidence.");
      }
    }
    cpuThreadsInput.value = profile.processor.userSpecifications.threads === null
      ? ""
      : String(profile.processor.userSpecifications.threads);
    const gpuLabel = device && device.catalogueId
      ? optionForId(labels.gpus, device.catalogueId)
      : null;
    if (gpuLabel) {
      gpuInput.value = gpuLabel;
    } else {
      gpuInput.value = device && device.manualModel || "";
      if (device && device.catalogueId && !device.manualModel) {
        notices.push("The saved graphics device has no current catalogue match. Its identity and performance remain unknown.");
      } else if (device && device.manualModel) {
        notices.push("The saved graphics-device name is user-entered and is not verified performance evidence.");
      }
    }
    gpuMemoryInput.value = device && device.vramGB !== null ? String(device.vramGB) : "";
    memoryInput.value = profile.memory.capacityGB === null ? "" : String(profile.memory.capacityGB);
    storageInput.value = storageDevice && storageDevice.availableCapacityGB !== null
      ? String(storageDevice.availableCapacityGB)
      : "";
    if (!storageDevice || storageDevice.availableCapacityGB === null) {
      if (profile.storage.devices.length) notices.push("Available storage is unknown; total drive capacity was not substituted.");
    }
    if (storageDevice) {
      storageTypeInput.value = ["ssd", "nvme"].includes(storageDevice.technology)
        ? "ssd"
        : storageDevice.technology === "hdd" ? "hdd"
          : storageDevice.technology === "unknown" ? "unknown" : "other";
    } else {
      storageTypeInput.value = "unknown";
    }
    if (device) {
      apiInputs.querySelectorAll("[data-api-name]").forEach((select) => {
        select.value = device.capabilities.graphicsApis[select.dataset.apiName] || "unknown";
      });
      metalInput.value = device.capabilities.metal;
      shaderModelInput.value = device.capabilities.shaderModel || "";
      driverInput.value = device.capabilities.drivers;
    } else {
      apiInputs.querySelectorAll("[data-api-name]").forEach((select) => { select.value = "unknown"; });
      metalInput.value = "unknown";
      shaderModelInput.value = "";
      driverInput.value = "unknown";
    }
    vrInput.value = "unknown";
    steamVrInput.value = "unknown";
    profileStatus.textContent = `Loaded “${profile.name}” into this temporary assessment. ${notices.join(" ")}`.trim();
  }

  function readConfiguration() {
    const graphicsApiSupport = {};
    const cpu = componentSelection(cpuInput, labels.cpus);
    const gpu = componentSelection(gpuInput, labels.gpus);
    apiInputs.querySelectorAll("[data-api-name]").forEach((select) => {
      graphicsApiSupport[select.dataset.apiName] = select.value;
    });
    return {
      platform: platformInput.value,
      linuxRoute: linuxRouteInput.value,
      cpuId: cpu.id,
      gpuId: gpu.id,
      cpuName: cpu.manualName,
      gpuName: gpu.manualName,
      cpuThreads: numericInput(cpuThreadsInput),
      gpuMemoryGB: numericInput(gpuMemoryInput),
      memoryGB: numericInput(memoryInput),
      availableStorageGB: numericInput(storageInput),
      storageType: storageTypeInput.value,
      osVersion: osVersionInput.value.trim(),
      systemArchitecture: architectureInput.value,
      graphicsApiSupport,
      additionalCapabilities: {
        metalCapable: metalInput.value,
        shaderModel: shaderModelInput.value.trim(),
        driverStatus: driverInput.value,
        usesVR: vrInput.value,
        steamVRInstalled: steamVrInput.value,
      },
    };
  }

  function readManualTier(prefix) {
    const value = (suffix) => document.querySelector(`#compat-${prefix}-${suffix}`).value.trim();
    const textOrNull = (suffix) => value(suffix) || null;
    return {
      architecture: value("architecture"),
      parsed: {
        operatingSystem: textOrNull("os"),
        cpu: textOrNull("cpu"),
        gpu: textOrNull("gpu"),
        memoryGB: numericInput(document.querySelector(`#compat-${prefix}-memory`)),
        storageGB: numericInput(document.querySelector(`#compat-${prefix}-storage`)),
        storageType: textOrNull("storage-type"),
        graphicsApi: textOrNull("api"),
      },
      qualifications: value("qualifications").split(/\r?\n/).map((item) => item.trim()).filter(Boolean),
    };
  }

  function readManualRequirements() {
    return {
      name: manualNameInput.value.trim(),
      platform: manualRequirementPlatformInput.value,
      minimum: readManualTier("min"),
      recommended: readManualTier("rec"),
    };
  }
  function loadUrlGame() {
    const requestedId = new URLSearchParams(window.location.search).get("game");
    if (!requestedId || !projection) return;
    const game = projection.games.find((record) => record.id === requestedId);
    if (game) gameInput.value = optionLabel(game);
    else setError("The game in this link is not present in the local catalogue. Choose another game.");
  }

  async function loadCatalogues() {
    workspace.setAttribute("aria-busy", "true");
    retryButton.hidden = true;
    setError("");
    status.textContent = "Loading local catalogue data. Manual requirements and system input remain available.";
    projection = null;
    hardwareProjection = null;
    setCatalogueAvailability(false);

    try {
      const entries = await Promise.all(files.map(async ({ key, url }) => {
        try {
          const response = await fetch(url, { headers: { Accept: "application/json" } });
          if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
          return { key, value: await response.json(), error: null };
        } catch (error) {
          return { key, value: null, error: `${url}: ${error.message}` };
        }
      }));
      const catalogues = {};
      const failures = [];
      entries.forEach((entry) => {
        if (entry.error) failures.push(entry.error);
        else catalogues[entry.key] = entry.value;
      });

      const hardware = window.NeonCoreHardwareComparison;
      if (catalogues.cpus && catalogues.gpus && catalogues.sources && hardware &&
          typeof hardware.projectCatalogues === "function") {
        hardwareProjection = hardware.projectCatalogues({
          cpus: catalogues.cpus,
          gpus: catalogues.gpus,
          sources: catalogues.sources,
        }, "public");
        if (hardwareProjection.valid) {
          populateOptions(hardwareProjection.cpus, cpuOptions, labels.cpus, "variant");
          populateOptions(hardwareProjection.gpus, gpuOptions, labels.gpus, "variant");
        } else {
          failures.push(`Hardware catalogue projection failed: ${hardwareProjection.errors.join("; ")}`);
          hardwareProjection = null;
          populateOptions([], cpuOptions, labels.cpus, "variant");
          populateOptions([], gpuOptions, labels.gpus, "variant");
        }
      } else {
        populateOptions([], cpuOptions, labels.cpus, "variant");
        populateOptions([], gpuOptions, labels.gpus, "variant");
      }

      if (profileState && profileState.ok) populateProfileDevices();
      const validator = window.NeonCoreCatalogueValidation;
      const engine = window.NeonCoreGameCompatibility;
      if (failures.length === 0 && validator && typeof validator.validateCatalogues === "function" &&
          engine && typeof engine.projectCatalogues === "function" && hardware) {
        const validation = validator.validateCatalogues(catalogues);
        if (validation.valid) {
          projection = engine.projectCatalogues(catalogues, "public", hardware);
          if (!projection.valid) {
            failures.push(`Catalogue projection failed: ${projection.errors.join("; ")}`);
            projection = null;
          }
        } else {
          failures.push(`Catalogue validation failed: ${validation.errors.slice(0, 5).join("; ")}`);
        }
      } else if (failures.length === 0) {
        failures.push("Catalogue validation or assessment code is unavailable.");
      }

      if (projection) {
        populateOptions(projection.games, gameOptions, labels.games, "");
        setCatalogueAvailability(projection.games.length > 0);
      } else {
        populateOptions([], gameOptions, labels.games, "");
        setCatalogueAvailability(false);
      }
      updatePlatformFields();
      loadUrlGame();
      workspace.setAttribute("aria-busy", "false");

      if (failures.length) {
        status.textContent = "Catalogue game selection is unavailable. Manual requirements and system assessment remain available.";
        setError(`Could not load a valid local catalogue. ${failures.join("; ")} Choose manual mode to continue, or retry catalogue loading.`);
        retryButton.hidden = false;
      } else if (!projection.games.length) {
        status.textContent = "No game catalogue is published. Enter requirements and system details manually.";
        setError("");
        retryButton.hidden = true;
      } else {
        status.textContent = `${projection.games.length} games and ${projection.cpus.length} CPUs and ${projection.gpus.length} GPUs are available. Manual mode remains available.`;
      }
    } catch (error) {
      projection = null;
      hardwareProjection = null;
      setCatalogueAvailability(false);
      workspace.setAttribute("aria-busy", "false");
      status.textContent = "Catalogue game selection is unavailable. Manual requirements remain available.";
      setError(`Could not load local catalogues. ${error.message} Choose manual mode, or retry catalogue loading.`);
      retryButton.hidden = false;
    }
  }
  modeInputs.forEach((input) => {
    input.addEventListener("change", () => {
      updateModeFields();
      results.hidden = true;
      if (selectedMode() === "manual") {
        setError("");
        status.textContent = "Manual requirements and system details remain temporary and user-provided.";
      } else if (!catalogueAvailable) {
        status.textContent = "Catalogue selection is unavailable. Retry loading or choose manual requirements.";
      }
    });
  });
  platformInput.addEventListener("change", updatePlatformFields);
  profileSelect.addEventListener("change", populateProfileDevices);
  profileGpuSelect.addEventListener("change", () => { profileLoadButton.disabled = false; });
  profileStorageSelect.addEventListener("change", () => { profileLoadButton.disabled = false; });
  profileLoadButton.addEventListener("click", loadProfileIntoAssessment);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    results.hidden = true;
    setError("");
    try {
      const engine = window.NeonCoreGameCompatibility;
      if (selectedMode() === "catalogue" && !catalogueAvailable) {
        setError("Catalogue game selection is unavailable. Switch to manual requirements or retry catalogue loading.");
        return;
      }
      const configuration = readConfiguration();
      const assessment = selectedMode() === "manual"
        ? engine.assessManualGame(readManualRequirements(), configuration, hardwareProjection)
        : engine.assessGame(
          projection,
          selectedId(gameInput, labels.games, "a game"),
          configuration,
        );
      renderAssessment(assessment);
    } catch (error) {
      setError(error.message);
    }
  });
  retryButton.addEventListener("click", loadCatalogues);
  createApiInputs(window.NeonCoreGameCompatibility.apiNames);
  updatePlatformFields();
  updateModeFields();
  loadSavedProfiles();
  loadCatalogues();
})();
