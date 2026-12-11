(() => {
  "use strict";

  const files = [
    { key: "games", url: "data/manual-runtime/games.json" },
    { key: "cpus", url: "data/manual-runtime/cpus.json" },
    { key: "gpus", url: "data/manual-runtime/gpus.json" },
    { key: "sources", url: "data/manual-runtime/sources.json" },
  ];
  const manager = window.NeonCoreMyRig
    ? window.NeonCoreMyRig.createManager()
    : null;
  const status = document.querySelector("#my-rig-status");
  const errorNotice = document.querySelector("#my-rig-error");
  const activeSelect = document.querySelector("#my-rig-active-select");
  const activeTitle = document.querySelector("#my-rig-active-title");
  const summary = document.querySelector("#my-rig-summary");
  const overview = document.querySelector("#my-rig-overview-grid");
  const createButton = document.querySelector("#my-rig-create");
  const editButton = document.querySelector("#my-rig-edit");
  const duplicateButton = document.querySelector("#my-rig-duplicate");
  const exportButton = document.querySelector("#my-rig-export");
  const deleteButton = document.querySelector("#my-rig-delete");
  const importInput = document.querySelector("#my-rig-import");
  const form = document.querySelector("#my-rig-form");
  const overviewPanel = document.querySelector("#my-rig-overview");
  const formTitle = document.querySelector("#my-rig-form-title");
  const cancelButton = document.querySelector("#my-rig-cancel");
  const cancelBottomButton = document.querySelector("#my-rig-cancel-bottom");
  const nameInput = document.querySelector("#rig-name");
  const categoryInput = document.querySelector("#rig-category");
  const osInput = document.querySelector("#rig-os");
  const osVersionInput = document.querySelector("#rig-os-version");
  const architectureInput = document.querySelector("#rig-architecture");
  const memoryInput = document.querySelector("#rig-memory");
  const cpuCatalogueInput = document.querySelector("#rig-cpu-catalogue");
  const cpuManualInput = document.querySelector("#rig-cpu-manual");
  const cpuOptions = document.querySelector("#rig-cpu-options");
  const gpuOptions = document.querySelector("#rig-gpu-options");
  const graphicsList = document.querySelector("#rig-graphics-devices");
  const addGpuButton = document.querySelector("#rig-add-gpu");
  const cpuCoreInputs = {
    physicalCores: document.querySelector("#rig-cpu-cores"),
    performanceCores: document.querySelector("#rig-cpu-pcores"),
    efficiencyCores: document.querySelector("#rig-cpu-ecores"),
    threads: document.querySelector("#rig-cpu-threads"),
    baseClockMHz: document.querySelector("#rig-cpu-base"),
    boostClockMHz: document.querySelector("#rig-cpu-boost"),
    cacheMB: document.querySelector("#rig-cpu-cache"),
  };
  const memoryTypeInput = document.querySelector("#rig-memory-type");
  const memorySpeedInput = document.querySelector("#rig-memory-speed");
  const storageList = document.querySelector("#rig-storage-devices");
  const addStorageButton = document.querySelector("#rig-add-storage");
  const gameDriveSelect = document.querySelector("#rig-game-drive");
  const displayWidthInput = document.querySelector("#rig-display-width");
  const displayHeightInput = document.querySelector("#rig-display-height");
  const displayRefreshInput = document.querySelector("#rig-display-refresh");
  const additionalDisplays = document.querySelector("#rig-additional-displays");
  const addDisplayButton = document.querySelector("#rig-add-display");
  const motherboardInput = document.querySelector("#rig-motherboard");
  const psuInput = document.querySelector("#rig-psu");
  const coolingInput = document.querySelector("#rig-cooling");
  const conflictDialog = document.querySelector("#rig-import-conflict");
  const keepBothButton = document.querySelector("#rig-import-keep-both");
  const replaceButton = document.querySelector("#rig-import-replace");
  const cancelImportButton = document.querySelector("#rig-import-cancel");
  const catalogueLabels = { cpus: new Map(), gpus: new Map() };
  let state = null;
  let projection = null;
  let editingId = null;
  let pendingImportText = null;

  if (
    !manager || !status || !errorNotice || !activeSelect || !activeTitle || !summary || !overview ||
    !createButton || !editButton || !duplicateButton || !exportButton || !deleteButton ||
    !importInput || !form || !overviewPanel || !formTitle || !cancelButton || !cancelBottomButton ||
    !nameInput || !categoryInput || !osInput || !osVersionInput || !architectureInput ||
    !memoryInput || !cpuCatalogueInput || !cpuManualInput || !cpuOptions || !gpuOptions ||
    !graphicsList || !addGpuButton || !memoryTypeInput || !memorySpeedInput ||
    !storageList || !addStorageButton || !gameDriveSelect || !displayWidthInput ||
    !displayHeightInput || !displayRefreshInput || !additionalDisplays || !addDisplayButton ||
    !motherboardInput || !psuInput || !coolingInput || !conflictDialog ||
    !keepBothButton || !replaceButton || !cancelImportButton
  ) {
    console.error("My Rig markup or profile module is unavailable.");
    return;
  }

  function setError(message) {
    errorNotice.textContent = message || "";
    errorNotice.hidden = !message;
  }

  function textElement(tagName, className, value) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    element.textContent = value;
    return element;
  }

  function optionElement(select, value, label) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    select.append(option);
  }

  function normalizeText(value) {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }

  function readNumber(input) {
    if (!input.value.trim()) return null;
    return Number(input.value);
  }

  function fillNumber(input, value) {
    input.value = value === null || value === undefined ? "" : String(value);
  }

  function disableEditor(disabled) {
    form.querySelectorAll("input, select, button").forEach((control) => {
      control.disabled = disabled;
    });
  }

  function profileById(id) {
    return state && state.profiles.find((profile) => profile.id === id);
  }

  function activeProfile() {
    return state ? profileById(state.activeProfileId) : null;
  }

  function componentLabel(family, id) {
    if (!id) return null;
    const map = catalogueLabels[family];
    for (const [label, componentId] of map.entries()) {
      if (componentId === id) return label;
    }
    return null;
  }

  function setCatalogueInput(input, family, id) {
    input.dataset.savedCatalogueId = id || "";
    input.dataset.savedLabel = "";
    if (!id) {
      input.value = "";
      return;
    }
    const label = componentLabel(family, id);
    if (label) {
      input.value = label;
      input.dataset.savedLabel = label;
    } else {
      const missingLabel = `Unavailable saved catalogue ID [${id}]`;
      input.value = missingLabel;
      input.dataset.savedLabel = missingLabel;
    }
  }

  function readCatalogueId(input, family) {
    const selected = catalogueLabels[family].get(input.value);
    if (selected) return selected;
    if (input.dataset.savedCatalogueId && input.value === input.dataset.savedLabel) {
      return input.dataset.savedCatalogueId;
    }
    return null;
  }

  function addCatalogueOptions(records, list, family, variantKey) {
    list.replaceChildren();
    catalogueLabels[family].clear();
    records.forEach((record) => {
      const variant = record.fields ? record.fields[variantKey] : null;
      const suffix = variant && variant.value ? ` — ${variant.value}` : "";
      const label = `${record.name}${suffix} [${record.id}]`;
      catalogueLabels[family].set(label, record.id);
      optionElement(list, label, label);
    });
  }

  function createField(labelText, control) {
    const label = document.createElement("label");
    label.className = "my-rig-field";
    const caption = textElement("span", "mono-label", labelText);
    label.append(caption, control);
    return label;
  }

  function createControl(type, value, options) {
    const control = document.createElement(type === "select" ? "select" : "input");
    control.className = "form-control";
    if (type !== "select") control.type = type;
    if (options && options.maxLength) control.maxLength = options.maxLength;
    if (options && options.placeholder) control.placeholder = options.placeholder;
    if (options && options.step) control.step = options.step;
    if (options && options.inputMode) control.inputMode = options.inputMode;
    if (type === "number") control.min = "0";
    if (type === "select" && options && options.choices) {
      options.choices.forEach((choice) => optionElement(control, choice.value, choice.label));
    }
    if (type === "checkbox") control.checked = !!value;
    else if (value !== null && value !== undefined) control.value = String(value);
    return control;
  }

  function createGpuCard(device) {
    const source = device || {
      id: manager.newDeviceId("gpu"),
      catalogueId: null,
      manualModel: null,
      role: "unknown",
      vramGB: null,
      capabilities: window.NeonCoreMyRig.blankCapabilities(),
    };
    const card = document.createElement("article");
    card.className = "my-rig-device-card";
    card.dataset.deviceId = source.id;
    const heading = document.createElement("div");
    heading.className = "my-rig-device-heading";
    const title = textElement("h4", "", "Graphics device");
    const remove = textElement("button", "button button-secondary", "Remove");
    remove.type = "button";
    remove.addEventListener("click", () => card.remove());
    heading.append(title, remove);

    const grid = document.createElement("div");
    grid.className = "my-rig-grid";
    const catalogue = createControl("search", null, { placeholder: "Search catalogue; optional" });
    catalogue.setAttribute("list", "rig-gpu-options");
    catalogue.autocomplete = "off";
    setCatalogueInput(catalogue, "gpus", source.catalogueId);
    const manual = createControl("text", source.manualModel, { maxLength: 120, placeholder: "Optional; not independently verified" });
    const role = createControl("select", source.role, {
      choices: [
        { value: "unknown", label: "Unknown" },
        { value: "integrated", label: "Integrated" },
        { value: "dedicated", label: "Dedicated" },
      ],
    });
    const vram = createControl("number", source.vramGB, { step: "any", inputMode: "decimal" });
    catalogue.dataset.field = "catalogue";
    manual.dataset.field = "manual";
    role.dataset.field = "role";
    vram.dataset.field = "vram";
    const catalogueField = createField("CATALOGUE GPU", catalogue);
    catalogueField.hidden = true;
    grid.append(
      catalogueField,
      createField("GPU MODEL / LABEL", manual),
      createField("GRAPHICS CATEGORY", role),
      createField("USER-ENTERED VRAM (GB)", vram),
    );
    const details = document.createElement("details");
    const detailsSummary = textElement("summary", "", "Optional self-reported graphics capabilities");
    const apiGrid = document.createElement("div");
    apiGrid.className = "my-rig-device-api-grid";
    const capabilities = source.capabilities || window.NeonCoreMyRig.blankCapabilities();
    window.NeonCoreMyRig.apiNames.forEach((apiName) => {
      const select = createControl("select", capabilities.graphicsApis[apiName], {
        choices: [
          { value: "unknown", label: "Unknown" },
          { value: "supported", label: "Supported" },
          { value: "not-supported", label: "Not supported" },
        ],
      });
      select.dataset.apiName = apiName;
      apiGrid.append(createField(apiName.toUpperCase(), select));
    });
    const metal = createControl("select", capabilities.metal, {
      choices: [
        { value: "unknown", label: "Unknown" },
        { value: "supported", label: "Supported" },
        { value: "not-supported", label: "Not supported" },
      ],
    });
    const shaderModel = createControl("text", capabilities.shaderModel, { maxLength: 20, placeholder: "e.g. 6.6" });
    const drivers = createControl("select", capabilities.drivers, {
      choices: [
        { value: "unknown", label: "Unknown" },
        { value: "yes", label: "Self-reported requirement met" },
        { value: "no", label: "Self-reported requirement not met" },
      ],
    });
    metal.dataset.capability = "metal";
    shaderModel.dataset.capability = "shaderModel";
    drivers.dataset.capability = "drivers";
    apiGrid.append(
      createField("METAL SUPPORT", metal),
      createField("SHADER MODEL", shaderModel),
      createField("DRIVER STATE", drivers),
    );
    details.append(detailsSummary, apiGrid);
    card.append(heading, grid, details);
    return card;
  }

  function createStorageCard(device) {
    const source = device || {
      id: manager.newDeviceId("drive"),
      label: `Drive ${storageList.children.length + 1}`,
      technology: "unknown",
      totalCapacityGB: null,
      availableCapacityGB: null,
      intendedForGames: false,
    };
    const card = document.createElement("article");
    card.className = "my-rig-device-card";
    card.dataset.deviceId = source.id;
    const heading = document.createElement("div");
    heading.className = "my-rig-device-heading";
    heading.append(textElement("h4", "", "Storage device"));
    const remove = textElement("button", "button button-secondary", "Remove");
    remove.type = "button";
    remove.addEventListener("click", () => {
      card.remove();
      refreshGameDriveOptions();
    });
    heading.append(remove);
    const grid = document.createElement("div");
    grid.className = "my-rig-grid";
    const label = createControl("text", source.label, { maxLength: 80, placeholder: "e.g. System drive" });
    const technology = createControl("select", source.technology, {
      choices: [
        { value: "unknown", label: "Unknown" },
        { value: "ssd", label: "SSD" },
        { value: "nvme", label: "NVMe SSD" },
        { value: "hdd", label: "HDD" },
        { value: "emmc", label: "eMMC" },
        { value: "other", label: "Other" },
      ],
    });
    const total = createControl("number", source.totalCapacityGB, { step: "any", inputMode: "decimal" });
    const available = createControl("number", source.availableCapacityGB, { step: "any", inputMode: "decimal" });
    const intended = createControl("checkbox", source.intendedForGames);
    label.dataset.field = "label";
    technology.dataset.field = "technology";
    total.dataset.field = "total";
    available.dataset.field = "available";
    intended.dataset.field = "intended";
    grid.append(
      createField("DEVICE LABEL", label),
      createField("STORAGE TECHNOLOGY", technology),
      createField("TOTAL CAPACITY (GB)", total),
      createField("AVAILABLE CAPACITY (GB)", available),
      createField("INTENDED FOR GAMES", intended),
    );
    card.append(heading, grid);
    return card;
  }

  function createDisplayCard(display) {
    const source = display || {
      id: manager.newDeviceId("display"),
      widthPx: null,
      heightPx: null,
      refreshRateHz: null,
    };
    const card = document.createElement("article");
    card.className = "my-rig-device-card";
    card.dataset.deviceId = source.id;
    const heading = document.createElement("div");
    heading.className = "my-rig-device-heading";
    heading.append(textElement("h4", "", "Additional display"));
    const remove = textElement("button", "button button-secondary", "Remove");
    remove.type = "button";
    remove.addEventListener("click", () => card.remove());
    heading.append(remove);
    const grid = document.createElement("div");
    grid.className = "my-rig-grid";
    const width = createControl("number", source.widthPx, { step: "1" });
    const height = createControl("number", source.heightPx, { step: "1" });
    const refresh = createControl("number", source.refreshRateHz, { step: "any" });
    width.dataset.field = "width";
    height.dataset.field = "height";
    refresh.dataset.field = "refresh";
    grid.append(
      createField("WIDTH (PX)", width),
      createField("HEIGHT (PX)", height),
      createField("REFRESH RATE (HZ)", refresh),
    );
    card.append(heading, grid);
    return card;
  }

  function refreshGameDriveOptions(selectedId) {
    const previous = selectedId === undefined ? gameDriveSelect.value : selectedId;
    gameDriveSelect.replaceChildren();
    optionElement(gameDriveSelect, "", "Not selected");
    storageList.querySelectorAll(".my-rig-device-card").forEach((card, index) => {
      const labelInput = card.querySelector('[data-field="label"]');
      const label = labelInput && labelInput.value.trim()
        ? labelInput.value.trim()
        : `Storage device ${index + 1}`;
      optionElement(gameDriveSelect, card.dataset.deviceId, label);
    });
    if ([...gameDriveSelect.options].some((option) => option.value === previous)) {
      gameDriveSelect.value = previous;
    }
  }

  function clearForm() {
    form.reset();
    cpuCatalogueInput.dataset.savedCatalogueId = "";
    cpuCatalogueInput.dataset.savedLabel = "";
    graphicsList.replaceChildren();
    storageList.replaceChildren();
    additionalDisplays.replaceChildren();
    refreshGameDriveOptions("");
    Object.values(cpuCoreInputs).forEach((input) => { input.value = ""; });
    memoryInput.value = "";
    memorySpeedInput.value = "";
    displayWidthInput.value = "";
    displayHeightInput.value = "";
    displayRefreshInput.value = "";
    motherboardInput.value = "";
    psuInput.value = "";
    coolingInput.value = "";
  }

  function fillForm(profile) {
    clearForm();
    nameInput.value = profile.name;
    categoryInput.value = profile.deviceCategory;
    osInput.value = profile.operatingSystem;
    osVersionInput.value = profile.osVersion || "";
    architectureInput.value = profile.architecture;
    fillNumber(memoryInput, profile.memory.capacityGB);
    cpuManualInput.value = profile.processor.manualModel || "";
    setCatalogueInput(cpuCatalogueInput, "cpus", profile.processor.catalogueId);
    Object.keys(cpuCoreInputs).forEach((key) => {
      fillNumber(cpuCoreInputs[key], profile.processor.userSpecifications[key]);
    });
    memoryTypeInput.value = profile.memory.type;
    fillNumber(memorySpeedInput, profile.memory.speedMTs);
    profile.graphics.devices.forEach((device) => graphicsList.append(createGpuCard(device)));
    profile.storage.devices.forEach((device) => storageList.append(createStorageCard(device)));
    refreshGameDriveOptions(profile.storage.gameInstallStorageId);
    fillNumber(displayWidthInput, profile.display.widthPx);
    fillNumber(displayHeightInput, profile.display.heightPx);
    fillNumber(displayRefreshInput, profile.display.refreshRateHz);
    profile.display.additionalDisplays.forEach((display) => additionalDisplays.append(createDisplayCard(display)));
    motherboardInput.value = profile.optional.motherboard || "";
    fillNumber(psuInput, profile.optional.powerSupplyW);
    coolingInput.value = profile.optional.coolingConfiguration || "";
  }

  function beginCreate() {
    setError("");
    editingId = null;
    fillForm(window.NeonCoreMyRig.blankProfile());
    formTitle.textContent = "Create profile";
    overviewPanel.hidden = true;
    form.hidden = false;
    nameInput.focus();
  }

  function beginEdit() {
    const profile = activeProfile();
    if (!profile) return;
    setError("");
    editingId = profile.id;
    fillForm(profile);
    formTitle.textContent = "Edit profile";
    overviewPanel.hidden = true;
    form.hidden = false;
    nameInput.focus();
  }

  function endEdit() {
    form.hidden = true;
    overviewPanel.hidden = false;
    editingId = null;
    setError("");
  }

  function collectGraphics() {
    const devices = [];
    graphicsList.querySelectorAll(".my-rig-device-card").forEach((card) => {
      const catalogue = card.querySelector('[data-field="catalogue"]');
      const manual = card.querySelector('[data-field="manual"]');
      const role = card.querySelector('[data-field="role"]');
      const vram = card.querySelector('[data-field="vram"]');
      const capabilities = window.NeonCoreMyRig.blankCapabilities();
      let anyValue = !!readCatalogueId(catalogue, "gpus") || !!normalizeText(manual.value) ||
        role.value !== "unknown" || readNumber(vram) !== null;
      card.querySelectorAll("[data-api-name]").forEach((select) => {
        capabilities.graphicsApis[select.dataset.apiName] = select.value;
        if (select.value !== "unknown") anyValue = true;
      });
      card.querySelectorAll("[data-capability]").forEach((control) => {
        capabilities[control.dataset.capability] = control.dataset.capability === "shaderModel"
          ? normalizeText(control.value)
          : control.value;
        if (control.value && control.value !== "unknown") anyValue = true;
      });
      if (!anyValue) return;
      devices.push({
        id: card.dataset.deviceId,
        catalogueId: readCatalogueId(catalogue, "gpus"),
        manualModel: normalizeText(manual.value),
        role: role.value,
        vramGB: readNumber(vram),
        capabilities,
      });
    });
    return devices;
  }

  function collectStorage() {
    const devices = [];
    storageList.querySelectorAll(".my-rig-device-card").forEach((card) => {
      const label = card.querySelector('[data-field="label"]').value.trim();
      const technology = card.querySelector('[data-field="technology"]').value;
      const total = card.querySelector('[data-field="total"]');
      const available = card.querySelector('[data-field="available"]');
      const intended = card.querySelector('[data-field="intended"]');
      if (!label && technology === "unknown" && readNumber(total) === null &&
          readNumber(available) === null && !intended.checked) return;
      devices.push({
        id: card.dataset.deviceId,
        label: label || `Storage device ${devices.length + 1}`,
        technology,
        totalCapacityGB: readNumber(total),
        availableCapacityGB: readNumber(available),
        intendedForGames: intended.checked,
      });
    });
    return devices;
  }

  function collectDisplays() {
    const displays = [];
    additionalDisplays.querySelectorAll(".my-rig-device-card").forEach((card) => {
      const width = card.querySelector('[data-field="width"]');
      const height = card.querySelector('[data-field="height"]');
      const refresh = card.querySelector('[data-field="refresh"]');
      if (readNumber(width) === null && readNumber(height) === null && readNumber(refresh) === null) return;
      displays.push({
        id: card.dataset.deviceId,
        widthPx: readNumber(width),
        heightPx: readNumber(height),
        refreshRateHz: readNumber(refresh),
      });
    });
    return displays;
  }

  function collectProfile() {
    const enteredCpuCatalogue = cpuCatalogueInput.value.trim();
    if (enteredCpuCatalogue && !readCatalogueId(cpuCatalogueInput, "cpus")) {
      throw new Error("Choose the CPU from a complete catalogue suggestion, or clear this field and use the manual model field.");
    }
    graphicsList.querySelectorAll('[data-field="catalogue"]').forEach((input) => {
      if (input.value.trim() && !readCatalogueId(input, "gpus")) {
        throw new Error("Choose each catalogue GPU from a complete suggestion, or clear that field and use its manual model field.");
      }
    });
    const graphicsDevices = collectGraphics();
    const storageDevices = collectStorage();
    const profile = window.NeonCoreMyRig.blankProfile();
    profile.name = nameInput.value.trim();
    profile.deviceCategory = categoryInput.value;
    profile.operatingSystem = osInput.value;
    profile.osVersion = normalizeText(osVersionInput.value);
    profile.architecture = architectureInput.value;
    profile.processor.catalogueId = readCatalogueId(cpuCatalogueInput, "cpus");
    profile.processor.manualModel = normalizeText(cpuManualInput.value);
    Object.keys(cpuCoreInputs).forEach((key) => {
      profile.processor.userSpecifications[key] = readNumber(cpuCoreInputs[key]);
    });
    profile.graphics.devices = graphicsDevices;
    profile.memory.capacityGB = readNumber(memoryInput);
    profile.memory.type = memoryTypeInput.value;
    profile.memory.speedMTs = readNumber(memorySpeedInput);
    profile.storage.devices = storageDevices;
    profile.storage.gameInstallStorageId = storageDevices.some((device) => device.id === gameDriveSelect.value)
      ? gameDriveSelect.value
      : null;
    profile.display.widthPx = readNumber(displayWidthInput);
    profile.display.heightPx = readNumber(displayHeightInput);
    profile.display.refreshRateHz = readNumber(displayRefreshInput);
    profile.display.additionalDisplays = collectDisplays();
    profile.optional.motherboard = normalizeText(motherboardInput.value);
    profile.optional.powerSupplyW = readNumber(psuInput);
    profile.optional.coolingConfiguration = normalizeText(coolingInput.value);
    return profile;
  }

  function formatValue(value, unit) {
    if (value === null || value === undefined || value === "") return "Unknown";
    return unit ? `${value} ${unit}` : String(value);
  }

  function componentDescription(family, id, manualModel, fieldLabel) {
    const map = family === "cpus" ? projection && projection.cpus : projection && projection.gpus;
    const record = map && map.find((component) => component.id === id);
    if (record) {
      const status = record.fields.name ? record.fields.name.publicationStatus : "unknown";
      const catalogued = `${record.name} — catalogue identity (${status} publication status)`;
      return manualModel ? `${catalogued}; alternate user label: ${manualModel}` : catalogued;
    }
    if (id) {
      const missing = `${fieldLabel} catalogue item unavailable; saved ID ${id} is retained`;
      return manualModel ? `${missing}; user-entered label: ${manualModel}` : missing;
    }
    return manualModel ? `${manualModel} — user-entered, not independently verified` : "Unknown";
  }

  function addOverviewItem(label, value) {
    const wrapper = document.createElement("div");
    wrapper.className = "my-rig-overview-item";
    const term = textElement("dt", "", label);
    const description = textElement("dd", "", value);
    wrapper.append(term, description);
    overview.append(wrapper);
  }

  function renderOverview(profile) {
    overview.replaceChildren();
    if (!profile) {
      addOverviewItem("Profile", "No active configuration");
      return;
    }
    addOverviewItem("Device", profile.deviceCategory);
    addOverviewItem("Operating system", `${profile.operatingSystem}${profile.osVersion ? ` ${profile.osVersion}` : ""}`);
    addOverviewItem("Architecture", profile.architecture);
    addOverviewItem("Processor", componentDescription(
      "cpus",
      profile.processor.catalogueId,
      profile.processor.manualModel,
      "CPU",
    ));
    addOverviewItem("Installed RAM", formatValue(profile.memory.capacityGB, "GB"));
    addOverviewItem("Memory type", profile.memory.type);
    if (profile.graphics.devices.length) {
      profile.graphics.devices.forEach((device, index) => {
        const label = componentDescription("gpus", device.catalogueId, device.manualModel, "GPU");
        addOverviewItem(`Graphics ${index + 1} (${device.role})`, `${label}; user VRAM ${formatValue(device.vramGB, "GB")}`);
      });
    } else {
      addOverviewItem("Graphics", "Unknown");
    }
    if (profile.storage.devices.length) {
      profile.storage.devices.forEach((device, index) => {
        addOverviewItem(
          `Storage ${index + 1} (${device.label})`,
          `${device.technology}; ${formatValue(device.availableCapacityGB, "GB")} available of ${formatValue(device.totalCapacityGB, "GB")} total`,
        );
      });
    } else {
      addOverviewItem("Storage", "Unknown");
    }
    addOverviewItem("Display", profile.display.widthPx && profile.display.heightPx
      ? `${profile.display.widthPx} × ${profile.display.heightPx}; ${formatValue(profile.display.refreshRateHz, "Hz")}`
      : "Unknown");
  }

  function renderState(message) {
    if (!state || !state.ok) {
      status.textContent = state && state.error ? state.error : "Local profile storage is unavailable.";
      setError(state && state.error ? state.error : "Profiles cannot be read or changed in this browser.");
      activeSelect.disabled = true;
      createButton.disabled = true;
      importInput.disabled = true;
      editButton.disabled = true;
      duplicateButton.disabled = true;
      exportButton.disabled = true;
      deleteButton.disabled = true;
      disableEditor(true);
      activeTitle.textContent = "Profiles unavailable";
      summary.textContent = "No saved profile data was changed.";
      renderOverview(null);
      return;
    }
    setError("");
    disableEditor(false);
    const profiles = state.profiles;
    const active = activeProfile();
    activeSelect.replaceChildren();
    optionElement(activeSelect, "", "No profile selected");
    profiles.forEach((profile) => optionElement(activeSelect, profile.id, profile.name));
    activeSelect.value = state.activeProfileId || "";
    activeSelect.disabled = profiles.length === 0;
    createButton.disabled = profiles.length >= 50;
    importInput.disabled = profiles.length >= 50;
    editButton.disabled = !active;
    duplicateButton.disabled = !active || profiles.length >= 50;
    exportButton.disabled = !active;
    deleteButton.disabled = !active;
    activeTitle.textContent = active ? active.name : "No profile selected";
    if (active) {
      summary.textContent = `${active.deviceCategory} · ${active.operatingSystem}${active.osVersion ? ` ${active.osVersion}` : ""} · saved only in this browser.`;
      renderOverview(active);
    } else {
      summary.textContent = profiles.length
        ? "Choose a profile to make it active, or create a new configuration."
        : "Create a profile to store a configuration on this browser.";
      renderOverview(null);
    }
    status.textContent = message || `${profiles.length} local profile${profiles.length === 1 ? "" : "s"} loaded. Profile information stays in this browser.`;
  }

  function closeConflictDialog() {
    pendingImportText = null;
    if (typeof conflictDialog.close === "function" && conflictDialog.open) conflictDialog.close();
    else conflictDialog.removeAttribute("open");
  }

  function finishImport(result) {
    if (!result.ok) {
      setError(result.error || "Profile import failed.");
      status.textContent = "Import was not completed.";
      return;
    }
    state = manager.load();
    renderState(`Imported “${result.profile.name}” into local storage.`);
    setError("");
  }

  function resolveImport(resolution) {
    if (!pendingImportText) return;
    if (resolution === "replace") {
      const accepted = window.confirm("Replace the saved profile with the imported profile? This cannot be undone unless you exported a copy.");
      if (!accepted) {
        status.textContent = "Replacement was not confirmed. Choose another import option or cancel.";
        return;
      }
    }
    const text = pendingImportText;
    closeConflictDialog();
    finishImport(manager.importProfile(text, resolution));
  }

  function readImportFile(file) {
    if (!file) return;
    if (file.size > window.NeonCoreMyRig.maxImportBytes) {
      setError("Import file exceeds the 128 KB size limit.");
      importInput.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      setError("The selected import file could not be read.");
      importInput.value = "";
    };
    reader.onload = () => {
      const text = String(reader.result || "");
      const result = manager.importProfile(text);
      if (result.conflict) {
        pendingImportText = text;
        setError("");
        if (typeof conflictDialog.showModal === "function") conflictDialog.showModal();
        else conflictDialog.setAttribute("open", "");
        keepBothButton.focus();
      } else {
        finishImport(result);
      }
      importInput.value = "";
    };
    reader.readAsText(file);
  }

  function exportActiveProfile() {
    const profile = activeProfile();
    if (!profile) return;
    const exported = manager.exportProfile(profile.id);
    if (!exported.ok) {
      setError(exported.error);
      return;
    }
    try {
      const blob = new Blob([exported.text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = exported.fileName;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      status.textContent = `Exported “${profile.name}”. The JSON contains this profile only, not catalogue records or other browser data.`;
    } catch (error) {
      setError(`Could not create the profile download: ${error.message}`);
    }
  }

  async function loadCatalogues() {
    try {
      const entries = await Promise.all(files.map(async ({ key, url }) => {
        const response = await fetch(url, { headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
        return [key, await response.json()];
      }));
      const catalogues = Object.fromEntries(entries);
      const validator = window.NeonCoreCatalogueValidation;
      const hardware = window.NeonCoreHardwareComparison;
      if (!validator || !hardware) throw new Error("Catalogue validation or hardware selection is unavailable.");
      const validation = validator.validateCatalogues(catalogues);
      if (!validation.valid) throw new Error(`Catalogue validation failed: ${validation.errors.slice(0, 5).join("; ")}`);
      const result = hardware.projectCatalogues(catalogues, "public");
      if (!result.valid) throw new Error(`Catalogue projection failed: ${result.errors.join("; ")}`);
      projection = result;
      addCatalogueOptions(projection.cpus, cpuOptions, "cpus", "variant");
      addCatalogueOptions(projection.gpus, gpuOptions, "gpus", "variant");
      if (state && state.ok) renderState();
      if (projection.cpus.length === 0 && projection.gpus.length === 0) {
        status.textContent = "No CPU or GPU catalogues are published. Enter labels and specifications yourself.";
      }
    } catch (error) {
      projection = null;
      status.textContent = `Profiles remain available, but catalogue labels could not be loaded: ${error.message}`;
    }
  }

  createButton.addEventListener("click", beginCreate);
  editButton.addEventListener("click", beginEdit);
  cancelButton.addEventListener("click", endEdit);
  cancelBottomButton.addEventListener("click", endEdit);
  addGpuButton.addEventListener("click", () => graphicsList.append(createGpuCard()));
  addStorageButton.addEventListener("click", () => {
    storageList.append(createStorageCard());
    refreshGameDriveOptions();
  });
  addDisplayButton.addEventListener("click", () => additionalDisplays.append(createDisplayCard()));
  storageList.addEventListener("input", () => refreshGameDriveOptions());
  storageList.addEventListener("change", () => refreshGameDriveOptions());
  activeSelect.addEventListener("change", () => {
    const result = manager.setActiveProfile(activeSelect.value || null);
    if (!result.ok) setError(result.error);
    state = manager.load();
    renderState();
  });
  duplicateButton.addEventListener("click", () => {
    const profile = activeProfile();
    if (!profile) return;
    const result = manager.duplicateProfile(profile.id);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    state = manager.load();
    renderState(`Duplicated “${profile.name}” as “${result.profile.name}”.`);
  });
  deleteButton.addEventListener("click", () => {
    const profile = activeProfile();
    if (!profile || !window.confirm(`Delete “${profile.name}” from this browser? This cannot be undone unless you exported a copy.`)) return;
    const result = manager.deleteProfile(profile.id);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    state = manager.load();
    renderState(`Deleted “${profile.name}” from this browser.`);
  });
  exportButton.addEventListener("click", exportActiveProfile);
  importInput.addEventListener("change", () => readImportFile(importInput.files && importInput.files[0]));
  keepBothButton.addEventListener("click", () => resolveImport("keep-both"));
  replaceButton.addEventListener("click", () => resolveImport("replace"));
  cancelImportButton.addEventListener("click", () => {
    closeConflictDialog();
    status.textContent = "Import cancelled; saved profiles were not changed.";
  });
  conflictDialog.addEventListener("cancel", () => { pendingImportText = null; });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    setError("");
    try {
      const profile = collectProfile();
      const result = editingId
        ? manager.updateProfile(editingId, profile)
        : manager.createProfile(profile);
      if (!result.ok) {
        setError(result.error);
        status.textContent = "Profile was not saved.";
        return;
      }
      const action = editingId ? "Updated" : "Created";
      endEdit();
      state = manager.load();
      renderState(`${action} “${result.profile.name}” in this browser.`);
    } catch (error) {
      setError(error.message);
    }
  });

  state = manager.load();
  renderState();
  loadCatalogues();
})();
