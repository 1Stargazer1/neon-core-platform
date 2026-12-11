(() => {
  "use strict";

  const files = [
    { key: "games", url: "data/manual-runtime/games.json" },
    { key: "cpus", url: "data/manual-runtime/cpus.json" },
    { key: "gpus", url: "data/manual-runtime/gpus.json" },
    { key: "sources", url: "data/manual-runtime/sources.json" },
  ];
  const workspace = document.querySelector(".hardware-comparison-workspace");
  const form = document.querySelector("#hardware-comparison-form");
  const familySelect = document.querySelector("#hardware-comparison-family");
  const submitButton = document.querySelector("#hardware-comparison-submit");
  const status = document.querySelector("#hardware-comparison-status");
  const retryButton = document.querySelector("#hardware-comparison-retry");
  const errorNotice = document.querySelector("#hardware-comparison-error");
  const output = document.querySelector("#hardware-comparison-output");
  const resultTitle = document.querySelector("#hardware-comparison-result-title");
  const context = document.querySelector("#hardware-comparison-context");
  const disclaimer = document.querySelector("#hardware-comparison-disclaimer");
  const nameA = document.querySelector("#hardware-comparison-name-a");
  const nameB = document.querySelector("#hardware-comparison-name-b");
  const rowsBody = document.querySelector("#hardware-comparison-rows");
  const formatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  const slots = {};
  const units = {
    cpu: [
      { key: "frequency", label: "Frequency units", options: [["MHz", "MHz"], ["GHz", "GHz"]], value: "MHz" },
      { key: "cache", label: "Cache capacity units", options: [["MB", "MB"], ["GB", "GB"]], value: "MB" },
      { key: "memory", label: "Maximum memory units", options: [["GB", "GB"], ["MB", "MB"]], value: "GB" },
    ],
    gpu: [
      { key: "frequency", label: "Frequency units", options: [["MHz", "MHz"], ["GHz", "GHz"]], value: "MHz" },
      { key: "memory", label: "Graphics memory units", options: [["GB", "GB"], ["MB", "MB"]], value: "GB" },
      { key: "bandwidth", label: "Bandwidth units", options: [["GB/s", "GB/s"], ["TB/s", "TB/s"]], value: "GB/s" },
    ],
  };
  const manualFields = {
    cpu: [
      { key: "manufacturer", label: "Manufacturer", type: "text" },
      { key: "model", label: "Model name", type: "text" },
      { key: "formFactor", label: "Hardware category", type: "select", options: [["desktop", "Desktop"], ["laptop", "Laptop"], ["other", "Other"]] },
      { key: "architecture", label: "Architecture", type: "text", advanced: true },
      { key: "physicalCores", label: "Total physical cores", type: "number", integer: true, advanced: true },
      { key: "performanceCores", label: "Performance cores", type: "number", integer: true, advanced: true },
      { key: "efficiencyCores", label: "Efficiency cores", type: "number", integer: true, advanced: true },
      { key: "threads", label: "Threads", type: "number", integer: true, advanced: true },
      { key: "baseClockMHz", label: "Base frequency", type: "number", unit: "frequency", advanced: true },
      { key: "boostClockMHz", label: "Maximum boost frequency", type: "number", unit: "frequency", advanced: true },
      { key: "l2CacheMB", label: "L2 cache capacity", type: "number", unit: "cache", advanced: true },
      { key: "l3CacheMB", label: "L3 cache capacity", type: "number", unit: "cache", advanced: true },
      { key: "cacheMB", label: "Other cache capacity", type: "number", unit: "cache", advanced: true },
      { key: "cacheLevel", label: "Other cache level", type: "select", options: [["not stated", "Not stated"], ["L1", "L1"], ["L2", "L2"], ["L3", "L3"], ["total", "Total"], ["other", "Other"]], advanced: true },
      { key: "cacheScope", label: "Cache capacity scope", type: "select", options: [["not stated", "Not stated"], ["aggregate", "Aggregate"], ["per-core", "Per core"]], advanced: true },
      { key: "socket", label: "Socket", type: "text", advanced: true },
      { key: "memoryTypes", label: "Supported memory types", type: "textarea", advanced: true },
      { key: "maximumMemoryGB", label: "Maximum supported memory", type: "number", unit: "memory", advanced: true },
      { key: "integratedGraphics", label: "Integrated graphics available", type: "select", options: [["yes", "Yes"], ["no", "No"]], advanced: true },
      { key: "powerDefinition", label: "Power measurement definition", type: "text", advanced: true },
      { key: "powerValueW", label: "Power value (W)", type: "number", advanced: true },
    ],
    gpu: [
      { key: "manufacturer", label: "Manufacturer", type: "text" },
      { key: "model", label: "Model name", type: "text" },
      { key: "formFactor", label: "Hardware category", type: "select", options: [["desktop", "Desktop"], ["laptop", "Laptop"], ["integrated", "Integrated"], ["other", "Other"]] },
      { key: "gpuType", label: "Graphics type", type: "select", options: [["dedicated", "Dedicated"], ["integrated", "Integrated"], ["other", "Other"], ["unknown", "Unknown"]] },
      { key: "architecture", label: "Architecture", type: "text", advanced: true },
      { key: "memoryCapacityGB", label: "Dedicated graphics memory", type: "number", unit: "memory", advanced: true },
      { key: "sharedMemoryGB", label: "Shared system memory", type: "number", unit: "memory", advanced: true },
      { key: "memoryType", label: "Memory type", type: "text", advanced: true },
      { key: "memoryBusWidthBits", label: "Memory bus width (bits)", type: "number", integer: true, advanced: true },
      { key: "memoryBandwidthGBs", label: "Memory bandwidth", type: "number", unit: "bandwidth", advanced: true },
      { key: "baseClockMHz", label: "Base frequency", type: "number", unit: "frequency", advanced: true },
      { key: "boostClockMHz", label: "Maximum boost frequency", type: "number", unit: "frequency", advanced: true },
      { key: "boardPowerW", label: "Board power rating (W)", type: "number", advanced: true },
      { key: "recommendedSystemPowerW", label: "Recommended system power (W)", type: "number", advanced: true },
      { key: "computeUnitCount", label: "Architecture-specific unit count", type: "number", integer: true, advanced: true },
      { key: "computeUnitLabel", label: "Unit name (for example CUDA cores or Compute Units)", type: "text", advanced: true },
      { key: "graphicsApis", label: "Supported graphics APIs", type: "textarea", advanced: true },
      { key: "supportedFeatures", label: "Supported features", type: "textarea", advanced: true },
    ],
  };
  let projection = null;
  let profileState = null;

  if (!workspace || !form || !familySelect || !submitButton || !status || !retryButton ||
      !errorNotice || !output || !resultTitle || !context || !disclaimer || !nameA || !nameB || !rowsBody) {
    console.error("Hardware comparison markup is incomplete.");
    return;
  }

  ["a", "b"].forEach((side) => {
    slots[side] = {
      source: document.querySelector(`#hardware-comparison-source-${side}`),
      cataloguePanel: document.querySelector(`#hardware-comparison-catalogue-fields-${side}`),
      catalogueInput: document.querySelector(`#hardware-comparison-${side}`),
      datalist: document.querySelector(`#hardware-comparison-options-${side}`),
      manualPanel: document.querySelector(`#hardware-comparison-manual-fields-${side}`),
      profilePanel: document.querySelector(`#hardware-comparison-profile-fields-${side}`),
      profileSelect: document.querySelector(`#hardware-profile-select-${side}`),
      profileComponent: document.querySelector(`#hardware-profile-component-${side}`),
      profileStatus: document.querySelector(`#hardware-profile-status-${side}`),
      labels: new Map(),
    };
    if (!slots[side].source || !slots[side].cataloguePanel || !slots[side].catalogueInput ||
        !slots[side].datalist || !slots[side].manualPanel || !slots[side].profilePanel ||
        !slots[side].profileSelect || !slots[side].profileComponent || !slots[side].profileStatus) {
      throw new Error(`Hardware comparison markup is incomplete for Component ${side.toUpperCase()}.`);
    }
  });

  function textElement(tagName, className, value) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    element.textContent = value;
    return element;
  }

  function setError(message) {
    errorNotice.textContent = message;
    errorNotice.hidden = !message;
  }

  function formatValue(field) {
    if (!field || field.value === null || field.value === undefined || field.value === "") {
      if (field && field.publicationStatus === "not-recorded") return "Not recorded in schema";
      return "Not recorded";
    }
    let value = field.value;
    if (typeof value === "number") value = formatter.format(value);
    else if (Array.isArray(value)) value = value.join(", ");
    else if (typeof value === "object" && typeof value.count === "number") value = `${formatter.format(value.count)} ${value.label}`;
    return field.unit ? `${value} ${field.unit}` : String(value);
  }

  function formatDifference(difference, unit) {
    if (!difference) return "Not available";
    if (difference.status === "available") {
      const absolute = `${difference.absolute > 0 ? "+" : ""}${formatter.format(difference.absolute)}${unit ? ` ${unit}` : ""}`;
      if (difference.percentage === null) return `${absolute}; percentage not defined`;
      const percentage = `${difference.percentage > 0 ? "+" : ""}${formatter.format(difference.percentage)}%`;
      return `${absolute} (${percentage})`;
    }
    return difference.message || "No numeric difference calculated";
  }

  function createSourceDetails(field) {
    const details = document.createElement("details");
    details.className = "hardware-comparison-provenance";
    const summary = document.createElement("summary");
    summary.textContent = field ? `Provenance: ${field.publicationStatus || "unknown"}` : "Provenance: value unavailable";
    details.append(summary);
    if (!field) return details;
    const list = document.createElement("ul");
    list.className = "hardware-comparison-source-list";
    if (!field.sources || field.sources.length === 0) {
      list.append(textElement("li", "", field.reason || "No supporting source details are recorded."));
    } else {
      field.sources.forEach((source) => {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = source.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = source.id;
        item.append(link);
        item.append(textElement("span", "", `Verified ${source.verifiedAt || "date not recorded"} · ${source.licenseStatus || "licence unknown"} · ${source.publicationStatus || "publication status unknown"}`));
        list.append(item);
      });
    }
    details.append(list);
    return details;
  }

  function appendValueCell(field) {
    const cell = document.createElement("td");
    cell.append(textElement("span", "hardware-comparison-value", formatValue(field)));
    if (field && field.publicationStatus === "user-provided") {
      cell.append(textElement("span", "hardware-comparison-field-status", "USER-PROVIDED · UNVERIFIED"));
    } else if (field && field.publicationStatus === "not-cleared") {
      cell.append(textElement("span", "hardware-comparison-field-status", "NOT CLEARED · NOT PUBLISHED"));
    } else if (field && field.publicationStatus === "cleared") {
      cell.append(textElement("span", "hardware-comparison-field-status", "CLEARED FIELD"));
    }
    cell.append(createSourceDetails(field));
    return cell;
  }

  function renderComparison(result) {
    if (!result.valid) {
      setError(result.error || "The selected components could not be compared.");
      output.hidden = true;
      return;
    }
    setError("");
    resultTitle.textContent = `${result.nameA} vs ${result.nameB}`;
    nameA.textContent = `${result.nameA} (${result.categoryA || "category not stated"})`;
    nameB.textContent = `${result.nameB} (${result.categoryB || "category not stated"})`;
    context.textContent = result.context;
    disclaimer.textContent = result.disclaimer;
    rowsBody.replaceChildren();
    result.rows.forEach((row) => {
      const tableRow = document.createElement("tr");
      const rowHeading = textElement("th", "", row.label);
      rowHeading.scope = "row";
      tableRow.append(rowHeading, appendValueCell(row.a), appendValueCell(row.b));
      const differenceCell = document.createElement("td");
      differenceCell.append(textElement("span", "hardware-comparison-difference", formatDifference(row.difference, row.unit)));
      tableRow.append(differenceCell, textElement("td", "", row.explanation || ""));
      rowsBody.append(tableRow);
    });
    if (result.sameSelection) {
      status.textContent = "The same catalogue component was selected twice. Its available numeric differences are zero.";
    } else if (result.identicalSpecifications) {
      status.textContent = "The provided specifications are identical. This does not establish that the components are physically identical.";
    } else {
      status.textContent = "Comparison updated. Differences are Component B minus Component A; no performance winner is calculated.";
    }
    output.hidden = false;
  }

  function selectedCatalogueAvailable() {
    if (!projection) return false;
    const records = familySelect.value === "cpu" ? projection.cpus : projection.gpus;
    return records.length > 0;
  }

  function updateSlotVisibility(side) {
    const slot = slots[side];
    const source = slot.source.value;
    const catalogueAvailable = selectedCatalogueAvailable();
    const catalogueOption = Array.from(slot.source.options).find((option) => option.value === "catalogue");
    catalogueOption.disabled = !catalogueAvailable;
    if (source === "catalogue" && !catalogueAvailable) slot.source.value = "manual";
    const active = slot.source.value;
    slot.cataloguePanel.hidden = active !== "catalogue";
    slot.manualPanel.hidden = active !== "manual";
    slot.profilePanel.hidden = active !== "profile";
    slot.catalogueInput.disabled = active !== "catalogue" || !catalogueAvailable;
    slot.manualPanel.querySelectorAll("input,select,textarea").forEach((control) => { control.disabled = active !== "manual"; });
    slot.profileSelect.disabled = active !== "profile" || !profileState || !profileState.ok || profileState.profiles.length === 0;
    slot.profileComponent.disabled = active !== "profile" || !profileState || !profileState.ok || !slot.profileComponent.options.length;
  }

  function createManualInput(side, family, definition, parent) {
    const wrapper = document.createElement("label");
    wrapper.className = "hardware-comparison-field";
    const caption = textElement("span", "mono-label", definition.label);
    const inputId = `hardware-manual-${side}-${family}-${definition.key}`;
    const control = definition.type === "textarea" ? document.createElement("textarea") :
      definition.type === "select" ? document.createElement("select") : document.createElement("input");
    control.id = inputId;
    control.dataset.manualKey = definition.key;
    control.className = "form-control";
    if (definition.type === "number") {
      control.type = "number";
      control.min = "0";
      control.step = definition.integer ? "1" : "any";
      control.inputMode = "decimal";
    } else if (definition.type === "text") {
      control.type = "text";
      control.maxLength = 160;
      control.autocomplete = "off";
    } else if (definition.type === "select") {
      control.append(new Option("Not provided", ""));
      definition.options.forEach(([value, label]) => control.append(new Option(label, value)));
    } else {
      control.rows = 2;
      control.maxLength = 1600;
    }
    wrapper.htmlFor = inputId;
    wrapper.append(caption, control);
    parent.append(wrapper);
  }

  function createManualEditors() {
    ["a", "b"].forEach((side) => {
      const host = slots[side].manualPanel;
      const intro = textElement("p", "hardware-comparison-help", "Every field is optional. User-entered values are local and independently unverified.");
      host.append(intro);
      ["cpu", "gpu"].forEach((family) => {
        const group = document.createElement("div");
        group.dataset.manualFamily = family;
        const basic = document.createElement("div");
        basic.className = "hardware-comparison-manual-basic";
        const advanced = document.createElement("details");
        advanced.className = "hardware-comparison-manual-advanced";
        const summary = textElement("summary", "", "Optional technical specifications");
        advanced.append(summary);
        const advancedFields = document.createElement("div");
        advancedFields.className = "hardware-comparison-manual-grid";
        units[family].forEach((unitDefinition) => {
          const unitLabel = document.createElement("label");
          unitLabel.className = "hardware-comparison-field hardware-comparison-unit";
          const controlId = `hardware-manual-${side}-${family}-unit-${unitDefinition.key}`;
          unitLabel.htmlFor = controlId;
          unitLabel.append(textElement("span", "mono-label", unitDefinition.label));
          const select = document.createElement("select");
          select.id = controlId;
          select.dataset.unitKey = unitDefinition.key;
          select.className = "form-control";
          unitDefinition.options.forEach(([value, label]) => select.append(new Option(label, value)));
          select.value = unitDefinition.value;
          unitLabel.append(select);
          advancedFields.append(unitLabel);
        });
        manualFields[family].forEach((definition) => {
          createManualInput(side, family, definition, definition.advanced ? advancedFields : basic);
        });
        advanced.append(advancedFields);
        group.append(basic, advanced);
        host.append(group);
      });
      updateSlotVisibility(side);
    });
  }

  function updateManualFamily() {
    ["a", "b"].forEach((side) => {
      slots[side].manualPanel.querySelectorAll("[data-manual-family]").forEach((group) => {
        group.hidden = group.dataset.manualFamily !== familySelect.value;
      });
    });
  }

  function updateCatalogueOptions() {
    const records = projection && familySelect.value === "cpu" ? projection.cpus :
      projection && familySelect.value === "gpu" ? projection.gpus : [];
    ["a", "b"].forEach((side) => {
      const slot = slots[side];
      slot.labels = new Map();
      slot.datalist.replaceChildren();
      records.forEach((component) => {
        const variant = component.fields.variant && component.fields.variant.value;
        const label = `${component.name}${variant ? ` — ${variant}` : ""} [${component.id}]`;
        slot.labels.set(label, component.id);
        slot.datalist.append(new Option(label, label));
      });
      slot.catalogueInput.value = "";
      updateSlotVisibility(side);
    });
  }

  function updateProfileComponents(side) {
    const slot = slots[side];
    const selected = profileState && profileState.ok
      ? profileState.profiles.find((profile) => profile.id === slot.profileSelect.value)
      : null;
    slot.profileComponent.replaceChildren();
    slot.profileComponent.append(new Option("Choose profile hardware", ""));
    if (!selected) {
      slot.profileStatus.textContent = profileState && profileState.ok && profileState.profiles.length
        ? "Choose a saved profile to select hardware."
        : "No usable local profile is selected; manual entry remains available.";
      updateSlotVisibility(side);
      return;
    }
    if (familySelect.value === "cpu") {
      const cpu = selected.processor;
      const label = cpu.manualModel || cpu.catalogueId || "Saved CPU details";
      slot.profileComponent.append(new Option(`CPU — ${label}`, "cpu"));
    } else {
      selected.graphics.devices.forEach((device) => {
        const label = device.manualModel || device.catalogueId || "Saved graphics device";
        slot.profileComponent.append(new Option(`GPU (${device.role}) — ${label}`, device.id));
      });
    }
    updateSlotVisibility(side);
  }

  function loadSavedProfiles() {
    const profileApi = window.NeonCoreMyRig;
    ["a", "b"].forEach((side) => {
      slots[side].profileSelect.replaceChildren();
      slots[side].profileSelect.append(new Option("Choose a profile", ""));
    });
    if (!profileApi || typeof profileApi.createManager !== "function") {
      profileState = { ok: false, error: "The local profile module is unavailable." };
      ["a", "b"].forEach((side) => { slots[side].profileStatus.textContent = profileState.error; });
    } else {
      profileState = profileApi.createManager().load();
      if (!profileState.ok) {
        ["a", "b"].forEach((side) => { slots[side].profileStatus.textContent = profileState.error; });
      } else if (profileState.profiles.length === 0) {
        ["a", "b"].forEach((side) => { slots[side].profileStatus.textContent = "No local profiles found. Manual comparison does not require one."; });
      }
      else {
        ["a", "b"].forEach((side) => {
          profileState.profiles.forEach((profile) => slots[side].profileSelect.append(new Option(profile.name, profile.id)));
          const initial = profileState.activeProfileId || (profileState.profiles[0] && profileState.profiles[0].id);
          if (initial) slots[side].profileSelect.value = initial;
          updateProfileComponents(side);
          slots[side].profileStatus.textContent = "Profile hardware is read locally and is not changed by comparison.";
        });
      }
    }
    ["a", "b"].forEach(updateSlotVisibility);
  }

  function readManualValues(side) {
    const host = slots[side].manualPanel;
    const family = familySelect.value;
    const values = { units: {} };
    host.querySelectorAll(`[data-manual-family="${family}"] [data-manual-key]`).forEach((control) => {
      values[control.dataset.manualKey] = control.value;
    });
    host.querySelectorAll(`[data-manual-family="${family}"] [data-unit-key]`).forEach((control) => {
      values.units[control.dataset.unitKey] = control.value;
    });
    return values;
  }

  function readProfileComponent(side) {
    if (!profileState || !profileState.ok) throw new Error("My Rig profile storage is unavailable. Use manual specifications instead.");
    const slot = slots[side];
    const profile = profileState.profiles.find((item) => item.id === slot.profileSelect.value);
    if (!profile) throw new Error("Choose a saved My Rig profile.");
    const selected = slot.profileComponent.value;
    if (!selected) throw new Error("Choose CPU or graphics hardware from the selected profile.");
    const device = familySelect.value === "gpu"
      ? profile.graphics.devices.find((item) => item.id === selected)
      : null;
    const result = window.NeonCoreHardwareComparison.componentFromMyRig(familySelect.value, profile, device, projection);
    if (!result.valid) throw new Error(result.error);
    if (result.component.origin === "user-provided") {
      slot.profileStatus.textContent = "My Rig specifications are user-provided and independently unverified; they have not been saved or changed by this comparison.";
    }
    return result.component;
  }

  function readComponent(side) {
    const slot = slots[side];
    const engine = window.NeonCoreHardwareComparison;
    if (slot.source.value === "catalogue") {
      const id = slot.labels.get(slot.catalogueInput.value);
      if (!id || !projection) throw new Error(`Choose Component ${side.toUpperCase()} from the local catalogue suggestions.`);
      const component = engine.findComponent(projection, familySelect.value, id);
      if (!component) throw new Error(`Component ${side.toUpperCase()} is no longer available in the local catalogue.`);
      return component;
    }
    if (slot.source.value === "manual") {
      const result = engine.createManualComponent(familySelect.value, readManualValues(side));
      if (!result.valid) throw new Error(result.error);
      return result.component;
    }
    return readProfileComponent(side);
  }

  function setCatalogueFailure(message) {
    projection = null;
    updateCatalogueOptions();
    ["a", "b"].forEach((side) => {
      const option = Array.from(slots[side].source.options).find((item) => item.value === "catalogue");
      option.disabled = true;
      if (slots[side].source.value === "catalogue") slots[side].source.value = "manual";
      updateSlotVisibility(side);
    });
    workspace.setAttribute("aria-busy", "false");
    status.textContent = "Catalogue comparison is unavailable. Manual components and My Rig profiles remain available.";
    setError(`Could not load a valid local catalogue. ${message} Choose manual specifications or My Rig profile, or retry catalogue loading.`);
    retryButton.hidden = false;
  }

  async function loadCatalogues() {
    workspace.setAttribute("aria-busy", "true");
    retryButton.hidden = true;
    output.hidden = true;
    setError("");
    status.textContent = "Loading local catalogue. Manual comparison and saved profiles remain available.";
    try {
      const entries = await Promise.all(files.map(async ({ key, url }) => {
        const response = await fetch(url, { headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
        return [key, await response.json()];
      }));
      const catalogues = Object.fromEntries(entries);
      const validator = window.NeonCoreCatalogueValidation;
      if (!validator || typeof validator.validateCatalogues !== "function") throw new Error("Catalogue validation is unavailable.");
      const validation = validator.validateCatalogues(catalogues);
      if (!validation.valid) throw new Error(`Catalogue validation failed: ${validation.errors.slice(0, 5).join("; ")}`);
      const engine = window.NeonCoreHardwareComparison;
      if (!engine || typeof engine.projectCatalogues !== "function") throw new Error("The comparison engine is unavailable.");
      const result = engine.projectCatalogues(catalogues, "public");
      if (!result.valid) throw new Error(`Catalogue projection failed: ${result.errors.join("; ")}`);
      projection = result;
      updateCatalogueOptions();
      ["a", "b"].forEach(updateSlotVisibility);
      workspace.setAttribute("aria-busy", "false");
      if (result.cpus.length === 0 && result.gpus.length === 0) {
        status.textContent = "No CPU or GPU catalogues are published. Enter specifications or choose a saved My Rig profile.";
        return;
      }
      status.textContent = "Local catalogue loaded. Manual entry and saved My Rig components are also available.";
    } catch (error) {
      setCatalogueFailure(error.message);
    }
  }

  familySelect.addEventListener("change", () => {
    updateManualFamily();
    updateCatalogueOptions();
    ["a", "b"].forEach((side) => updateProfileComponents(side));
  });
  ["a", "b"].forEach((side) => {
    slots[side].source.addEventListener("change", () => {
      updateSlotVisibility(side);
    });
    slots[side].profileSelect.addEventListener("change", () => updateProfileComponents(side));
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    output.hidden = true;
    setError("");
    try {
      const result = window.NeonCoreHardwareComparison.compareComponents(readComponent("a"), readComponent("b"));
      renderComparison(result);
    } catch (error) {
      setError(error.message);
    }
  });
  retryButton.addEventListener("click", loadCatalogues);
  createManualEditors();
  updateManualFamily();
  loadSavedProfiles();
  updateCatalogueOptions();
  loadCatalogues();
})();