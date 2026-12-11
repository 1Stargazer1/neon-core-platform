(function (global) {
  "use strict";

  var STATES = {
    MEETS: "meets",
    BELOW: "below",
    UNKNOWN: "unknown",
    INCOMPARABLE: "incomparable",
    NOT_APPLICABLE: "not-applicable"
  };
  var PLATFORMS = ["windows", "linux", "macos", "steam-deck"];
  var MANUAL_REQUIREMENT_PLATFORMS = ["windows", "linux-native", "linux-proton", "macos", "steam-deck"];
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
  var PUBLICATION_LICENSES = ["open-license", "permission-granted", "public-domain"];

  function isArray(value) {
    return Object.prototype.toString.call(value) === "[object Array]";
  }

  function isObject(value) {
    return value !== null && typeof value === "object" && !isArray(value);
  }

  function hasOwn(value, key) {
    return Object.prototype.hasOwnProperty.call(value, key);
  }

  function includes(values, value) {
    var index;
    for (index = 0; index < values.length; index += 1) {
      if (values[index] === value) return true;
    }
    return false;
  }

  function unique(values) {
    var result = [];
    var seen = {};
    var index;
    var key;
    for (index = 0; isArray(values) && index < values.length; index += 1) {
      key = "$" + values[index];
      if (!seen[key]) {
        seen[key] = true;
        result.push(values[index]);
      }
    }
    return result;
  }

  function sourceCovers(source, scope) {
    var index;
    var cover;
    if (!source || !isArray(source.covers)) return false;
    for (index = 0; index < source.covers.length; index += 1) {
      cover = source.covers[index];
      if (cover === "*" || cover === scope || (typeof cover === "string" && scope.indexOf(cover + ".") === 0)) {
        return true;
      }
    }
    return false;
  }

  function sourceSummary(source) {
    return {
      id: source.id,
      url: source.url,
      verifiedAt: source.verifiedAt,
      evidenceType: source.evidenceType,
      licenseStatus: source.licenseStatus,
      licenseUrl: source.licenseUrl,
      publicationStatus: source.publicationStatus
    };
  }

  function sourceMapFor(records) {
    var result = {};
    var index;
    var source;
    for (index = 0; isArray(records) && index < records.length; index += 1) {
      source = records[index];
      if (isObject(source) && typeof source.id === "string") result["$" + source.id] = source;
    }
    return result;
  }

  function isSourceCleared(source) {
    return !!source &&
      source.publicationStatus === "cleared" &&
      includes(PUBLICATION_LICENSES, source.licenseStatus);
  }

  function provenance(ids, sourceMap, scope, mode) {
    var sources = [];
    var uniqueIds = unique(ids);
    var allCleared = uniqueIds.length > 0;
    var index;
    var source;

    for (index = 0; index < uniqueIds.length; index += 1) {
      source = sourceMap["$" + uniqueIds[index]];
      if (!source || !sourceCovers(source, scope)) {
        allCleared = false;
        continue;
      }
      sources.push(sourceSummary(source));
      if (!isSourceCleared(source)) allCleared = false;
    }
    if (sources.length !== uniqueIds.length) allCleared = false;
    if (mode === "public" && !allCleared) {
      return { status: "not-cleared", sourceIds: [], sources: [] };
    }
    return {
      status: allCleared ? "cleared" : "not-cleared",
      sourceIds: mode === "public" ? uniqueIds : uniqueIds,
      sources: sources
    };
  }

  function identitySourceIds(ids, sourceMap) {
    var result = [];
    var index;
    var source;
    for (index = 0; isArray(ids) && index < ids.length; index += 1) {
      source = sourceMap["$" + ids[index]];
      if (source && sourceCovers(source, "identity")) result.push(ids[index]);
    }
    return unique(result);
  }

  function copyParsed(parsed) {
    var keys = ["operatingSystem", "cpu", "gpu", "memoryGB", "storageGB", "storageType", "graphicsApi"];
    var result = {};
    var index;
    for (index = 0; index < keys.length; index += 1) {
      result[keys[index]] = parsed && parsed[keys[index]] !== undefined ? parsed[keys[index]] : null;
    }
    return result;
  }

  function projectRequirement(requirement, sourceMap, mode) {
    var scope = "requirements." + requirement.platform + "." + requirement.tier;
    var details = provenance(requirement.sourceIds, sourceMap, scope, mode);
    if (mode === "public" && details.status !== "cleared") return null;
    return {
      platform: requirement.platform,
      tier: requirement.tier,
      architecture: requirement.architecture || "unknown",
      parsed: copyParsed(requirement.parsed),
      qualifications: isArray(requirement.qualifications) ? requirement.qualifications.slice() : [],
      publicationStatus: details.status,
      sourceIds: details.sourceIds,
      sources: details.sources
    };
  }

  function projectClaim(claim, sourceMap, scope, mode) {
    var details;
    if (!claim || claim.status === "unknown") {
      return {
        status: "unknown",
        publicationStatus: "not-recorded",
        sourceIds: [],
        sources: []
      };
    }
    details = provenance(claim.sourceIds, sourceMap, scope, mode);
    if (mode === "public" && details.status !== "cleared") {
      return {
        status: "unknown",
        publicationStatus: "not-cleared",
        sourceIds: [],
        sources: []
      };
    }
    return {
      status: claim.status,
      publicationStatus: details.status,
      sourceIds: details.sourceIds,
      sources: details.sources
    };
  }

  function projectMacosClaim(claim, sourceMap, mode) {
    var projected = projectClaim(claim, sourceMap, "platformSupport.macos", mode);
    projected.architecture = projected.status === "listed" ? claim.architecture : "unknown";
    projected.executionMode = projected.status === "listed" ? claim.executionMode : "unknown";
    return projected;
  }

  function projectProton(claim, sourceMap, mode) {
    var observations = [];
    var allCleared = true;
    var index;
    var observation;
    var details;
    if (!claim || !isArray(claim.observations)) {
      return { status: "not-reported", publicationStatus: "not-recorded", observations: [] };
    }
    for (index = 0; index < claim.observations.length; index += 1) {
      observation = claim.observations[index];
      details = provenance(
        observation.sourceIds,
        sourceMap,
        "platformSupport.linuxProton.observations",
        mode
      );
      if (mode === "public" && details.status !== "cleared") continue;
      observations.push({
        result: observation.result,
        observedAt: observation.observedAt,
        gameVersion: observation.gameVersion || null,
        protonVersion: observation.protonVersion || null,
        systemContext: observation.systemContext || null,
        publicationStatus: details.status,
        sources: details.sources
      });
      if (details.status !== "cleared") allCleared = false;
    }
    if (mode === "public" && claim.observations.length && observations.length === 0) {
      return { status: "not-reported", publicationStatus: "not-cleared", observations: [] };
    }
    return {
      status: observations.length ? "observed" : claim.status || "not-reported",
      publicationStatus: observations.length ? (allCleared ? "cleared" : "not-cleared") : "not-recorded",
      observations: observations
    };
  }

  function projectDeck(claim, sourceMap, mode) {
    var projected;
    if (!claim || claim.rating === "unknown") {
      return { rating: "unknown", publicationStatus: "not-recorded", sourceIds: [], sources: [] };
    }
    projected = projectClaim(
      { status: "listed", sourceIds: claim.sourceIds },
      sourceMap,
      "platformSupport.steamDeck",
      mode
    );
    if (mode === "public" && projected.status !== "listed") {
      return { rating: "unknown", publicationStatus: "not-cleared", sourceIds: [], sources: [] };
    }
    return {
      rating: claim.rating,
      publicationStatus: projected.publicationStatus,
      sourceIds: projected.sourceIds,
      sources: projected.sources
    };
  }

  function projectGame(record, sourceMap, mode) {
    var identityIds = identitySourceIds(record.sourceIds, sourceMap);
    var identity = provenance(identityIds, sourceMap, "identity", mode);
    var requirements = [];
    var index;
    var requirement;
    var projectedRequirement;
    var platformSupport;
    var links = [];
    var storeLink;

    if (mode === "public" && identity.status !== "cleared") return null;
    for (index = 0; isArray(record.requirements) && index < record.requirements.length; index += 1) {
      requirement = record.requirements[index];
      projectedRequirement = projectRequirement(requirement, sourceMap, mode);
      if (projectedRequirement) requirements.push(projectedRequirement);
    }

    platformSupport = {
      windows: projectClaim(record.platformSupport.windows, sourceMap, "platformSupport.windows", mode),
      linuxNative: projectClaim(record.platformSupport.linuxNative, sourceMap, "platformSupport.linuxNative", mode),
      linuxProton: projectProton(record.platformSupport.linuxProton, sourceMap, mode),
      macos: projectMacosClaim(record.platformSupport.macos, sourceMap, mode),
      steamDeck: projectDeck(record.platformSupport.steamDeck, sourceMap, mode)
    };
    for (index = 0; mode === "development" && isArray(record.storeLinks) && index < record.storeLinks.length; index += 1) {
      storeLink = record.storeLinks[index];
      links.push({
        store: storeLink.store,
        productId: storeLink.productId || null,
        url: storeLink.url
      });
    }

    return {
      id: record.id,
      name: record.name,
      aliases: mode === "development" && isArray(record.aliases) ? record.aliases.slice() : [],
      storeLinks: links,
      requirements: requirements,
      platformSupport: platformSupport,
      identityPublicationStatus: identity.status,
      identitySources: identity.sources
    };
  }

  function projectCatalogues(catalogues, mode, hardwareComparison) {
    var errors = [];
    var sourceMap;
    var games = [];
    var hardware;
    var index;
    var game;
    var projected;

    if (mode !== "development" && mode !== "public") {
      return { valid: false, mode: mode, games: [], cpus: [], gpus: [], errors: ["mode must be development or public"] };
    }
    if (!isObject(catalogues) || !isObject(catalogues.games) || !isArray(catalogues.games.records) ||
        !isObject(catalogues.sources) || !isArray(catalogues.sources.records) ||
        !hardwareComparison || typeof hardwareComparison.projectCatalogues !== "function") {
      return {
        valid: false,
        mode: mode,
        games: [],
        cpus: [],
        gpus: [],
        errors: ["games, sources, and the hardware comparison projection are required"]
      };
    }
    hardware = hardwareComparison.projectCatalogues(catalogues, mode);
    if (!hardware.valid) {
      return {
        valid: false,
        mode: mode,
        games: [],
        cpus: [],
        gpus: [],
        errors: hardware.errors || ["Hardware catalogue projection failed"]
      };
    }
    sourceMap = sourceMapFor(catalogues.sources.records);
    for (index = 0; index < catalogues.games.records.length; index += 1) {
      game = catalogues.games.records[index];
      if (!isObject(game) || !isArray(game.requirements) || !isObject(game.platformSupport)) {
        errors.push("games.records[" + index + "] is invalid");
        continue;
      }
      projected = projectGame(game, sourceMap, mode);
      if (projected) games.push(projected);
    }
    return {
      valid: errors.length === 0,
      mode: mode,
      games: games,
      cpus: hardware.cpus,
      gpus: hardware.gpus,
      errors: errors
    };
  }

  function findById(records, id) {
    var index;
    for (index = 0; isArray(records) && index < records.length; index += 1) {
      if (records[index].id === id) return records[index];
    }
    return null;
  }

  function result(state, requirement, explanation, sources, key, label) {
    return {
      key: key,
      label: label,
      status: state,
      requirement: requirement === undefined ? null : requirement,
      explanation: explanation,
      sources: isArray(sources) ? sources : []
    };
  }

  function isNumber(value) {
    return typeof value === "number" && isFinite(value);
  }

  function validateConfiguration(projection, config) {
    var idFields = ["cpuId", "gpuId"];
    var index;
    var field;
    var additional;
    var apiName;
    if (!isObject(config)) return "Configuration must be an object.";
    if (!includes(PLATFORMS, config.platform)) return "Select a supported platform.";
    if (config.osVersion !== undefined && config.osVersion !== null &&
        (typeof config.osVersion !== "string" || config.osVersion.length > 120)) {
      return "Operating-system version must be text no longer than 120 characters.";
    }
    if (config.systemArchitecture !== undefined &&
        !includes(["x86", "x86_64", "arm64", "unknown"], config.systemArchitecture)) {
      return "System architecture is invalid.";
    }
    if (config.linuxRoute !== undefined && !includes(["native", "proton", "unknown"], config.linuxRoute)) {
      return "Linux execution route is invalid.";
    }
    if (config.storageType !== undefined && !includes(["ssd", "hdd", "other", "unknown"], config.storageType)) {
      return "Storage type is invalid.";
    }
    for (index = 0; index < idFields.length; index += 1) {
      field = idFields[index];
      if (config[field] !== undefined && config[field] !== null && typeof config[field] !== "string") {
        return field + " must be a catalogue identifier or null.";
      }
      if (config[field] && !findById(field === "cpuId" ? projection.cpus : projection.gpus, config[field])) {
        return field + " is not present in the projected catalogue.";
      }
    }
    if (config.cpuName !== undefined && config.cpuName !== null &&
        (typeof config.cpuName !== "string" || config.cpuName.length > 160)) {
      return "CPU name must be text no longer than 160 characters.";
    }
    if (config.gpuName !== undefined && config.gpuName !== null &&
        (typeof config.gpuName !== "string" || config.gpuName.length > 160)) {
      return "GPU name must be text no longer than 160 characters.";
    }
    if (config.memoryGB !== undefined && config.memoryGB !== null && (!isNumber(config.memoryGB) || config.memoryGB < 0)) {
      return "System memory must be a non-negative number of GB or null.";
    }
    if (config.availableStorageGB !== undefined && config.availableStorageGB !== null &&
        (!isNumber(config.availableStorageGB) || config.availableStorageGB < 0)) {
      return "Available storage must be a non-negative number of GB or null.";
    }
    if (config.gpuMemoryGB !== undefined && config.gpuMemoryGB !== null &&
        (!isNumber(config.gpuMemoryGB) || config.gpuMemoryGB < 0)) {
      return "Graphics memory must be a non-negative number of GB or null.";
    }
    if (config.cpuThreads !== undefined && config.cpuThreads !== null &&
        (!isNumber(config.cpuThreads) || config.cpuThreads < 0 || Math.floor(config.cpuThreads) !== config.cpuThreads)) {
      return "CPU threads must be a non-negative whole number or null.";
    }
    if (config.graphicsApiSupport !== undefined && !isObject(config.graphicsApiSupport)) {
      return "Graphics API support must be an object of explicit capability states.";
    }
    for (apiName in (config.graphicsApiSupport || {})) {
      if (hasOwn(config.graphicsApiSupport || {}, apiName) &&
          (!includes(API_NAMES, apiName) ||
            !includes(["supported", "not-supported", "unknown"], config.graphicsApiSupport[apiName]))) {
        return "Graphics API capability values must use a supported API name and explicit state.";
      }
    }
    additional = config.additionalCapabilities || {};
    if (!isObject(additional)) return "Additional capabilities must be an object.";
    if (additional.shaderModel !== undefined && additional.shaderModel !== null && additional.shaderModel !== "" &&
        (typeof additional.shaderModel !== "string" || !/^\d+(?:\.\d+)*$/.test(additional.shaderModel))) {
      return "Shader Model must be a dotted numeric version or left unknown.";
    }
    if (!includes(["supported", "not-supported", "unknown"], additional.metalCapable || "unknown")) {
      return "Metal capability state is invalid.";
    }
    if (!includes(["yes", "no", "unknown"], additional.usesVR || "unknown") ||
        !includes(["yes", "no", "unknown"], additional.steamVRInstalled || "unknown") ||
        !includes(["yes", "no", "unknown"], additional.driverStatus || "unknown")) {
      return "Additional capability states must be yes, no, or unknown.";
    }
    return null;
  }

  function normalizeHardwareName(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/\b(?:intel|amd|nvidia|qualcomm|geforce|radeon|core|processor|cpu|graphics|gpu)\b/g, " ")
      .replace(/[^a-z0-9]/g, "");
  }

  function splitAlternatives(value) {
    var cleaned = String(value || "").replace(/\s+or\s+(?:higher|better)\s*$/i, "");
    var parts = cleaned.split(/\s+\/\s+|\/|\s+or\s+/i);
    var resultParts = [];
    var index;
    for (index = 0; index < parts.length; index += 1) {
      if (parts[index].replace(/^\s+|\s+$/g, "")) resultParts.push(parts[index].replace(/^\s+|\s+$/g, ""));
    }
    return resultParts;
  }

  function explicitHardwareCategory(value) {
    var lower = String(value || "").toLowerCase();
    if (/\b(laptop|mobile|notebook)\b/.test(lower)) return "laptop";
    if (/\bdesktop\b/.test(lower)) return "desktop";
    return null;
  }

  function hardwareSources(component, requestedFields) {
    var fields = component && component.fields || {};
    var resultSources = [];
    var keys = requestedFields || ["name", "model", "variant"];
    var index;
    var sourceIndex;
    var field;
    var source;
    var seen = {};
    for (index = 0; index < keys.length; index += 1) {
      field = fields[keys[index]];
      for (sourceIndex = 0; field && isArray(field.sources) && sourceIndex < field.sources.length; sourceIndex += 1) {
        source = field.sources[sourceIndex];
        if (source && typeof source.id === "string" && !seen["$" + source.id]) {
          seen["$" + source.id] = true;
          resultSources.push(source);
        }
      }
    }
    return resultSources;
  }

  function mergeSources(first, second) {
    var resultSources = [];
    var seen = {};
    var lists = [first || [], second || []];
    var listIndex;
    var sourceIndex;
    var source;
    for (listIndex = 0; listIndex < lists.length; listIndex += 1) {
      for (sourceIndex = 0; sourceIndex < lists[listIndex].length; sourceIndex += 1) {
        source = lists[listIndex][sourceIndex];
        if (source && typeof source.id === "string" && !seen["$" + source.id]) {
          seen["$" + source.id] = true;
          resultSources.push(source);
        }
      }
    }
    return resultSources;
  }

  function identityIsVerified(component, mode) {
    var nameField = component && component.fields && component.fields.name;
    var modelField = component && component.fields && component.fields.model;
    var identitySources = hardwareSources(component);
    if (!nameField || !nameField.value || !identitySources.length) return false;
    if (mode === "public" &&
        (nameField.publicationStatus !== "cleared" ||
          (modelField && modelField.value !== null && modelField.publicationStatus !== "cleared"))) {
      return false;
    }
    return true;
  }

  function exactHardwareAlternative(alternative, component, family, mode) {
    var parsed = String(alternative || "");
    var memoryMatch;
    var requiredMemoryGB = null;
    var category = explicitHardwareCategory(parsed);
    var variantField = component && component.fields && component.fields.variant;
    var categoryValue = component && component.formFactor;
    var candidates = [];
    var index;
    var normalizedRequirement;
    var normalizedCandidate;
    var matched = false;

    if (!component || !identityIsVerified(component, mode)) return { matched: false, verified: false };
    if (category) {
      if (!variantField || !variantField.value || categoryValue !== category) return { matched: false, verified: true };
      parsed = parsed.replace(/\b(?:laptop|mobile|notebook|desktop)\b/gi, " ");
    } else if (family === "gpu" && categoryValue === "laptop") {
      return { matched: false, verified: true };
    }
    if (family === "gpu") {
      memoryMatch = /(\d+(?:\.\d+)?)\s*(GB|MB)\b/i.exec(parsed);
      if (memoryMatch) {
        requiredMemoryGB = Number(memoryMatch[1]) * (memoryMatch[2].toUpperCase() === "MB" ? 0.001 : 1);
        parsed = parsed.replace(memoryMatch[0], " ");
      }
    }
    candidates.push(component.fields.name.value);
    if (component.fields.model && component.fields.model.value) candidates.push(component.fields.model.value);
    normalizedRequirement = normalizeHardwareName(parsed);
    if (!normalizedRequirement) return { matched: false, verified: true };
    for (index = 0; index < candidates.length; index += 1) {
      normalizedCandidate = normalizeHardwareName(candidates[index]);
      if (normalizedCandidate && normalizedCandidate === normalizedRequirement) matched = true;
    }
    return { matched: matched, verified: true, requiredMemoryGB: requiredMemoryGB, matchedAlternative: alternative };
  }

  function assessManualModelRequirement(value, manualName, family, config, requirementSources, key, label) {
    var alternatives = splitAlternatives(value);
    var index;
    var alternative;
    var category;
    var actualCategory;
    var requiredMemoryGB;
    var memoryMatch;
    var normalizedRequirement;
    var normalizedActual;
    var number;
    var matchedAlternative = false;
    var belowAlternative = false;
    var unknownAlternative = false;

    for (index = 0; index < alternatives.length; index += 1) {
      alternative = alternatives[index];
      category = explicitHardwareCategory(alternative);
      actualCategory = explicitHardwareCategory(manualName);
      if (category && actualCategory !== category) continue;
      if (category) {
        alternative = alternative.replace(/\b(?:laptop|mobile|notebook|desktop)\b/gi, " ");
      }
      requiredMemoryGB = null;
      if (family === "gpu") {
        memoryMatch = /(\d+(?:\.\d+)?)\s*(GB|MB)\b/i.exec(alternative);
        if (memoryMatch) {
          requiredMemoryGB = Number(memoryMatch[1]) * (memoryMatch[2].toUpperCase() === "MB" ? 0.001 : 1);
          alternative = alternative.replace(memoryMatch[0], " ");
        }
      }
      normalizedRequirement = normalizeHardwareName(alternative);
      normalizedActual = normalizeHardwareName(manualName
        .replace(/\b(?:laptop|mobile|notebook|desktop)\b/gi, " ")
        .replace(family === "gpu" ? /\d+(?:\.\d+)?\s*(?:GB|MB)\b/gi : /$^/, " "));
      if (!normalizedRequirement || normalizedRequirement !== normalizedActual) continue;
      matchedAlternative = true;
      if (requiredMemoryGB !== null) {
        number = config.gpuMemoryGB;
        if (!isNumber(number)) {
          unknownAlternative = true;
          continue;
        }
        if (number < requiredMemoryGB) {
          belowAlternative = true;
          continue;
        }
      }
      return result(STATES.MEETS, value, "The manually entered hardware name exactly matches a requirement alternative. Both names are user-provided and independently unverified; no cross-model performance ranking was used.", requirementSources, key, label);
    }
    if (unknownAlternative) {
      return result(STATES.UNKNOWN, value, "An exact user-entered alternative matches, but its graphics-memory threshold cannot be assessed from the available capacity evidence.", requirementSources, key, label);
    }
    if (matchedAlternative && belowAlternative) {
      return result(STATES.BELOW, value, "Every exact user-entered alternative match has a graphics-memory threshold above the separately entered capacity.", requirementSources, key, label);
    }
    return result(STATES.UNKNOWN, value, "The manually entered hardware name does not exactly match a requirement alternative. Different models remain unknown without comparable gaming-performance evidence.", requirementSources, key, label);
  }

  function assessModelRequirement(value, component, family, mode, config, requirementSources, key, label, manualName) {
    var alternatives;
    var index;
    var match;
    var memoryField;
    var memoryState;
    var memoryResult;
    var exactMatchFound = false;
    var belowAlternative = false;
    var unknownAlternative = false;
    if (value === null || value === undefined || value === "") {
      return result(STATES.UNKNOWN, null, "No " + family.toUpperCase() + " model requirement is recorded.", requirementSources, key, label);
    }
    if (!component) {
      if (manualName) return assessManualModelRequirement(value, manualName, family, config, requirementSources, key, label);
      return result(STATES.UNKNOWN, value, "Enter a " + family.toUpperCase() + " name or select a catalogue match. A missing component is not treated as compatible.", requirementSources, key, label);
    }
    if (!identityIsVerified(component, mode)) {
      return result(STATES.UNKNOWN, value, "The selected component identity lacks supporting provenance in this projection.", requirementSources, key, label);
    }
    if (/metal-capable/i.test(value) && family === "gpu") {
      return assessMetalRequirement(value, component, config, mode, requirementSources, key, label);
    }
    alternatives = splitAlternatives(value);
    for (index = 0; index < alternatives.length; index += 1) {
      match = exactHardwareAlternative(alternatives[index], component, family, mode);
      if (match.matched) {
        exactMatchFound = true;
        memoryState = STATES.MEETS;
        if (match.requiredMemoryGB !== null) {
          memoryField = component.fields.memoryCapacityGB;
          if (!memoryField || memoryField.value === null) {
            memoryState = STATES.UNKNOWN;
          } else if (memoryField.value < match.requiredMemoryGB) {
            memoryState = STATES.BELOW;
          }
        }
        if (memoryState === STATES.BELOW) {
          belowAlternative = true;
          continue;
        }
        if (memoryState === STATES.UNKNOWN) {
          if (isNumber(config.gpuMemoryGB)) {
            if (config.gpuMemoryGB < match.requiredMemoryGB) {
              belowAlternative = true;
              continue;
            }
            return result(STATES.MEETS, value, "The exact model alternative matches and separately entered graphics memory meets its threshold (user-reported).", mergeSources(requirementSources, hardwareSources(component)), key, label);
          }
          unknownAlternative = true;
          continue;
        }
        return result(STATES.MEETS, value, mode === "manual"
          ? "The selected catalogue model exactly matches the user-entered requirement. The requirement is independently unverified; no cross-model performance ranking was used."
          : "The selected model exactly matches a sourced requirement alternative. No cross-model performance ranking was used.", mergeSources(requirementSources, hardwareSources(component)), key, label);
      }
    }
    if (unknownAlternative) {
      return result(STATES.UNKNOWN, value, "An exact model alternative matches, but its graphics-memory threshold is not recorded or publication-cleared.", mergeSources(requirementSources, mergeSources(hardwareSources(component), hardwareSources(component, ["memoryCapacityGB"]))), key, label);
    }
    if (exactMatchFound && belowAlternative) {
      return result(STATES.BELOW, value, "Every exact model alternative match has a recorded or user-reported graphics-memory capacity below its own threshold.", mergeSources(requirementSources, mergeSources(hardwareSources(component), hardwareSources(component, ["memoryCapacityGB"]))), key, label);
    }
    if (/video memory/i.test(value) && !/[a-z]{2,}\s*\d/i.test(value)) {
      var genericMemory = /(\d+(?:\.\d+)?)\s*(GB|MB)\s+video memory/i.exec(value);
      if (genericMemory) {
        memoryResult = assessGpuMemory(
          Number(genericMemory[1]) * (genericMemory[2].toUpperCase() === "MB" ? 0.001 : 1),
          component,
          key + "-memory",
          "Graphics memory requirement",
          value,
          mode,
          config.gpuMemoryGB
        );
        memoryResult.sources = mergeSources(requirementSources, memoryResult.sources);
        return memoryResult;
      }
    }
    return result(STATES.UNKNOWN, value, "The selected model differs from the listed alternatives and no comparable gaming-performance evidence is available. Model number, naming, clocks, core counts, and other component specifications are not used to infer equivalence.", mergeSources(requirementSources, hardwareSources(component)), key, label);
  }

  function assessMetalRequirement(requirementText, component, config, mode, requirementSources, key, label) {
    var manufacturerField = component.fields.manufacturer;
    var capability = (config.additionalCapabilities || {}).metalCapable || "unknown";
    var modelExact;
    var expectedModels = splitAlternatives(requirementText);
    var index;
    for (index = 0; index < expectedModels.length; index += 1) {
      modelExact = exactHardwareAlternative(expectedModels[index], component, "gpu", mode);
      if (modelExact.matched) {
        return result(STATES.MEETS, requirementText, "The selected GPU exactly matches a listed model alternative.", mergeSources(requirementSources, hardwareSources(component)), key, label);
      }
    }
    if (!manufacturerField || !manufacturerField.value) {
      return result(STATES.UNKNOWN, requirementText, "GPU manufacturer is not verified; the Metal-capable Intel/AMD alternative cannot be assessed.", mergeSources(requirementSources, hardwareSources(component)), key, label);
    }
    if (manufacturerField.value !== "Intel" && manufacturerField.value !== "AMD") {
      return result(STATES.BELOW, requirementText, "The selected GPU manufacturer is outside the documented Intel/AMD GPU alternatives.", mergeSources(requirementSources, hardwareSources(component)), key, label);
    }
    if (capability === "supported") {
      return result(STATES.MEETS, requirementText, "The selected Intel/AMD GPU's Metal capability is self-reported; it is not independently verified.", mergeSources(requirementSources, hardwareSources(component)), key, label);
    }
    if (capability === "not-supported") {
      return result(STATES.BELOW, requirementText, "The selected Intel/AMD GPU's Metal capability is self-reported as unavailable.", mergeSources(requirementSources, hardwareSources(component)), key, label);
    }
    return result(STATES.UNKNOWN, requirementText, "The selected model is in a listed vendor family, but Metal capability is unknown.", mergeSources(requirementSources, hardwareSources(component)), key, label);
  }

  function assessGpuMemory(requiredGB, component, key, label, requirement, mode, manualMemoryGB) {
    var field = component && component.fields && component.fields.memoryCapacityGB;
    var sources = hardwareSources(component, ["memoryCapacityGB"]);
    if (requiredGB === null || requiredGB === undefined) {
      return result(STATES.UNKNOWN, requirement, "The graphics-memory threshold could not be parsed.", sources, key, label);
    }
    if ((!component || !field || field.value === null) && isNumber(manualMemoryGB)) {
      if (manualMemoryGB < requiredGB) return result(STATES.BELOW, requirement, "The separately entered graphics-memory capacity is below the stated threshold (user-reported).", sources, key, label);
      return result(STATES.MEETS, requirement, "The separately entered graphics-memory capacity meets the stated threshold (user-reported).", sources, key, label);
    }
    if (!component) return result(STATES.UNKNOWN, requirement, "Enter a GPU and known graphics-memory capacity to assess this threshold.", sources, key, label);
    if (!field || field.value === null) {
      return result(STATES.UNKNOWN, requirement, "Graphics-memory capacity is not recorded or publication-cleared.", sources, key, label);
    }
    if (field.value < requiredGB) {
      return result(STATES.BELOW, requirement, "Recorded graphics memory is below the stated threshold.", sources, key, label);
    }
    return result(STATES.MEETS, requirement, "Recorded graphics memory meets the stated threshold.", sources, key, label);
  }

  function assessStorageType(required, actual, sourceList) {
    if (!required) return result(STATES.NOT_APPLICABLE, null, "No storage-type requirement is recorded.", sourceList, "storageType", "Storage type");
    if (actual === "unknown" || !actual) return result(STATES.UNKNOWN, required, "Storage type is unknown; it is not treated as meeting the entered requirement.", sourceList, "storageType", "Storage type");
    if (actual === required) return result(STATES.MEETS, required, "The selected storage type matches the entered requirement.", sourceList, "storageType", "Storage type");
    return result(STATES.BELOW, required, "The selected storage type differs from the entered requirement.", sourceList, "storageType", "Storage type");
  }

  function assessNumericRequirement(required, actual, label, key, sourceList, unit) {
    if (!isNumber(required)) {
      return result(STATES.UNKNOWN, required, "No numeric " + label.toLowerCase() + " requirement is recorded.", sourceList, key, label);
    }
    if (!isNumber(actual)) {
      return result(STATES.UNKNOWN, required, "Enter a known " + label.toLowerCase() + " value; missing input is not treated as passing.", sourceList, key, label);
    }
    if (actual < required) {
      return result(STATES.BELOW, required, "The entered value is below the documented minimum of " + required + " " + unit + ".", sourceList, key, label);
    }
    return result(STATES.MEETS, required, "The entered value meets the documented minimum of " + required + " " + unit + ".", sourceList, key, label);
  }

  function versionParts(value) {
    var match = String(value || "").match(/\d+(?:\.\d+)*/g);
    var resultParts = [];
    var index;
    if (!match) return [];
    for (index = 0; index < match.length; index += 1) resultParts.push(Number(match[index]));
    return resultParts;
  }

  function compareParts(left, right) {
    var length = Math.max(left.length, right.length);
    var index;
    var a;
    var b;
    for (index = 0; index < length; index += 1) {
      a = left[index] || 0;
      b = right[index] || 0;
      if (a < b) return -1;
      if (a > b) return 1;
    }
    return 0;
  }

  function osFamilyAndVersion(value, platform) {
    var text = String(value || "").toLowerCase();
    var family;
    var version = [];
    var windows;
    var release;
    var map;
    if (platform === "windows") {
      family = "windows";
      windows = /windows\s*(vista|xp|7|8\.1|8|10|11)(?:\s+version\s+(\d{2})h([12]))?/i.exec(text);
      if (!windows && /^(vista|xp|7|8\.1|8|10|11)$/.test(text.replace(/^\s+|\s+$/g, ""))) {
        windows = /^(vista|xp|7|8\.1|8|10|11)$/.exec(text.replace(/^\s+|\s+$/g, ""));
      }
      if (!windows) return null;
      map = { xp: [5, 1], vista: [6, 0], "7": [6, 1], "8": [6, 2], "8.1": [6, 3], "10": [10], "11": [11] };
      version = map[windows[1].toLowerCase()].slice();
      if (windows[2]) {
        release = [Number(windows[2]), Number(windows[3])];
        version = version.concat(release);
      } else {
        release = /(?:version\s*)?(\d{2})h([12])/i.exec(text);
        if (release && version[0] === 10) version = version.concat([Number(release[1]), Number(release[2])]);
      }
      return { family: family, version: version, hasRelease: version.length > map[windows[1].toLowerCase()].length };
    }
    if (platform === "macos") {
      family = "macos";
      if (/big sur/i.test(text)) version = [11];
      else if (/monterey/i.test(text)) version = [12];
      else {
        var mac = /(?:macos|mac os x|os x)\s*(\d+(?:\.\d+)*)/i.exec(text);
        if (mac) version = versionParts(mac[1]);
      }
      if (!version.length) return null;
      return { family: family, version: version, hasRelease: version.length > 1 };
    }
    if (platform === "linux") {
      var linux = /(ubuntu)\s*(\d+(?:\.\d+)*)/i.exec(text);
      if (!linux) return null;
      return { family: linux[1].toLowerCase(), version: versionParts(linux[2]), hasRelease: versionParts(linux[2]).length > 1 };
    }
    return null;
  }

  function assessOperatingSystem(requirementOS, config, requirementSources) {
    var alternatives;
    var allowNewer;
    var current;
    var index;
    var required;
    var comparison;
    var anyBelow = false;
    var comparable = false;
    if (!requirementOS) {
      return result(STATES.UNKNOWN, null, "No operating-system requirement is recorded.", requirementSources, "operatingSystem", "Operating system");
    }
    if (!config.osVersion) {
      return result(STATES.UNKNOWN, requirementOS, "Enter the operating-system version to compare it with the publisher's requirement.", requirementSources, "operatingSystem", "Operating system");
    }
    allowNewer = /\b(?:or newer|or later|or greater)\b|\+\s*$/i.test(requirementOS);
    alternatives = splitAlternatives(requirementOS.replace(/\s+or\s+(?:newer|later|greater)\s*$/i, "").replace(/\+\s*$/, ""));
    current = osFamilyAndVersion(config.osVersion, config.platform);
    if (!current) {
      return result(STATES.UNKNOWN, requirementOS, "The entered operating-system version could not be compared safely.", requirementSources, "operatingSystem", "Operating system");
    }
    for (index = 0; index < alternatives.length; index += 1) {
      var alternative = alternatives[index];
      if (config.platform === "windows" && !/windows/i.test(alternative)) alternative = "Windows " + alternative;
      required = osFamilyAndVersion(alternative, config.platform);
      if (!required) continue;
      if (required.family !== current.family) continue;
      comparable = true;
      comparison = compareParts(current.version, required.version);
      if (comparison === 0) {
        return result(STATES.MEETS, requirementOS, "The entered operating-system version matches a documented version alternative.", requirementSources, "operatingSystem", "Operating system");
      }
      if (comparison > 0 && allowNewer) {
        if (required.hasRelease && !current.hasRelease && current.version.length === required.version.length - 2) {
          continue;
        }
        return result(STATES.MEETS, requirementOS, "The entered operating-system version is newer than an explicit documented minimum.", requirementSources, "operatingSystem", "Operating system");
      }
      if (comparison < 0) anyBelow = true;
    }
    if (!comparable) {
      return result(STATES.INCOMPARABLE, requirementOS, "The requirement's operating-system family or version format is not supported by the conservative version comparator.", requirementSources, "operatingSystem", "Operating system");
    }
    if (anyBelow && alternatives.length === 1) {
      return result(STATES.BELOW, requirementOS, "The entered operating-system version is below the documented minimum.", requirementSources, "operatingSystem", "Operating system");
    }
    if (anyBelow && !allowNewer) {
      var allComparableAlternativesBelow = true;
      for (index = 0; index < alternatives.length; index += 1) {
        alternative = alternatives[index];
        if (config.platform === "windows" && !/windows/i.test(alternative)) alternative = "Windows " + alternative;
        required = osFamilyAndVersion(alternative, config.platform);
        if (required && required.family === current.family &&
            compareParts(current.version, required.version) >= 0) {
          allComparableAlternativesBelow = false;
        }
      }
      if (allComparableAlternativesBelow) {
        return result(STATES.BELOW, requirementOS, "The entered operating-system version is below all documented alternatives.", requirementSources, "operatingSystem", "Operating system");
      }
    }
    return result(STATES.UNKNOWN, requirementOS, "The entered version does not exactly match a listed alternative, and forward compatibility is not inferred unless the requirement explicitly says newer.", requirementSources, "operatingSystem", "Operating system");
  }

  function assessArchitecture(requirementArchitecture, config, requirementSources) {
    var required = requirementArchitecture || "unknown";
    var actual = config.systemArchitecture || "unknown";
    if (required === "unknown") {
      return result(STATES.UNKNOWN, required, "The requirement's system architecture is not documented.", requirementSources, "architecture", "System architecture");
    }
    if (actual === "unknown") {
      return result(STATES.UNKNOWN, required, "Select the system architecture to compare it with the documented architecture.", requirementSources, "architecture", "System architecture");
    }
    if (required === "universal") {
      return result(STATES.MEETS, required, "The documented requirement is universal across architectures.", requirementSources, "architecture", "System architecture");
    }
    if (required === actual) {
      return result(STATES.MEETS, required, "The entered system architecture matches the documented architecture.", requirementSources, "architecture", "System architecture");
    }
    return result(STATES.BELOW, required, "The entered system architecture differs from the explicitly documented requirement.", requirementSources, "architecture", "System architecture");
  }

  function assessOperatingSystemBitness(requirementOS, config, requirementSources) {
    var architecture = config.systemArchitecture || "unknown";
    if (!requirementOS || !/\b64[\s-]?bit\b/i.test(requirementOS)) {
      return result(STATES.NOT_APPLICABLE, null, "No operating-system bitness requirement is stated.", requirementSources, "osBitness", "Operating-system bitness");
    }
    if (architecture === "unknown") {
      return result(STATES.UNKNOWN, "64-bit", "The requirement specifies 64-bit operation; the system architecture is unknown.", requirementSources, "osBitness", "Operating-system bitness");
    }
    if (architecture === "x86") {
      return result(STATES.BELOW, "64-bit", "The selected system architecture is 32-bit; the requirement specifies 64-bit operation.", requirementSources, "osBitness", "Operating-system bitness");
    }
    return result(STATES.MEETS, "64-bit", "The selected system architecture is 64-bit.", requirementSources, "osBitness", "Operating-system bitness");
  }

  function apiNameFor(requirement) {
    var lower = String(requirement || "").toLowerCase().replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
    var index;
    var candidate;
    for (index = 0; index < API_NAMES.length; index += 1) {
      candidate = API_NAMES[index].toLowerCase();
      if (lower === candidate) return API_NAMES[index];
    }
    return null;
  }

  function assessGraphicsApi(requirement, config, sources) {
    var alternatives;
    var apiName;
    var capability;
    var support = config.graphicsApiSupport || {};
    var key;
    var index;
    var hasBelow = false;
    var hasUnknown = false;
    var hasIncomparable = false;
    var sameFamilySupported;
    if (!requirement) {
      return result(STATES.NOT_APPLICABLE, null, "No explicit graphics API requirement is recorded; no API is inferred.", sources, "graphicsApi", "Graphics API");
    }
    alternatives = splitAlternatives(requirement);
    for (index = 0; index < alternatives.length; index += 1) {
      apiName = apiNameFor(alternatives[index]);
      if (!apiName) {
        hasUnknown = true;
        continue;
      }
      capability = support[apiName] || "unknown";
      if (capability === "supported") {
        return result(STATES.MEETS, requirement, "At least one documented graphics API alternative is marked supported (user-reported).", sources, "graphicsApi", "Graphics API");
      }
      if (capability === "not-supported") {
        hasBelow = true;
        continue;
      }
      sameFamilySupported = false;
      for (key in support) {
        if (hasOwn(support, key) && support[key] === "supported" &&
            key.toLowerCase().split(" ")[0] === apiName.toLowerCase().split(" ")[0] && key !== apiName) {
          sameFamilySupported = true;
        }
      }
      if (sameFamilySupported) hasIncomparable = true;
      else hasUnknown = true;
    }
    if (hasUnknown) {
      return result(STATES.UNKNOWN, requirement, "Support for at least one potentially sufficient graphics API alternative is unknown.", sources, "graphicsApi", "Graphics API");
    }
    if (hasIncomparable) {
      return result(STATES.INCOMPARABLE, requirement, "A different version of a required API is marked supported. Version compatibility is not inferred.", sources, "graphicsApi", "Graphics API");
    }
    if (hasBelow) {
      return result(STATES.BELOW, requirement, "All documented graphics API alternatives are marked as not supported (user-reported).", sources, "graphicsApi", "Graphics API");
    }
    return result(STATES.UNKNOWN, requirement, "The documented graphics API could not be compared safely.", sources, "graphicsApi", "Graphics API");
  }

  function assessQualification(qualification, config, cpu, gpu, mode, key, requirementSources) {
    var match;
    var required;
    var optionMatch;
    var version;
    var actualVersion;
    if (/solid[- ]state drive|\bssd\b/i.test(qualification)) {
      if (config.storageType === "ssd") return result(STATES.MEETS, qualification, "A solid-state drive is selected.", requirementSources, key, "Storage type");
      if (config.storageType === "hdd") return result(STATES.BELOW, qualification, "A hard disk drive does not meet the stated solid-state drive requirement.", requirementSources, key, "Storage type");
      return result(STATES.UNKNOWN, qualification, "Storage type is unknown; the solid-state drive requirement is not treated as met.", requirementSources, key, "Storage type");
    }
    match = /at least\s+(\d+(?:\.\d+)?)\s+hardware CPU threads?/i.exec(qualification);
    if (match) {
      required = Number(match[1]);
      return assessNumericRequirement(
        required,
        cpu && cpu.fields.threads ? cpu.fields.threads.value : config.cpuThreads,
        "Hardware CPU threads",
        key,
        mergeSources(requirementSources, hardwareSources(cpu, ["threads"])),
        "threads"
      );
    }
    match = /at least\s+(\d+(?:\.\d+)?)\s*GB\s+of video memory/i.exec(qualification);
    if (match) {
      required = Number(match[1]);
      optionMatch = /the\s+(.+?)\s+option specifies/i.exec(qualification);
      if (optionMatch) {
        var option = exactHardwareAlternative(optionMatch[1], gpu, "gpu", mode);
        if (!gpu) return result(STATES.UNKNOWN, qualification, "Select a GPU to determine whether the named alternative applies.", requirementSources, key, "Graphics memory qualification");
        if (!identityIsVerified(gpu, mode)) return result(STATES.UNKNOWN, qualification, "The selected GPU identity is not verified in this projection.", requirementSources, key, "Graphics memory qualification");
        if (!option.matched) {
          return result(STATES.NOT_APPLICABLE, qualification, "This graphics-memory qualification applies only to the named GPU alternative, which is not the selected verified model.", mergeSources(requirementSources, hardwareSources(gpu)), key, "Graphics memory qualification");
        }
      }
      var gpuMemoryResult = assessGpuMemory(required, gpu, key, "Graphics memory qualification", qualification, mode, config.gpuMemoryGB);
      gpuMemoryResult.sources = mergeSources(requirementSources, gpuMemoryResult.sources);
      return gpuMemoryResult;
    }
    match = /shader model\s+(\d+(?:\.\d+)*)/i.exec(qualification);
    if (match) {
      version = versionParts(match[1]);
      actualVersion = versionParts((config.additionalCapabilities || {}).shaderModel);
      if (!actualVersion.length) return result(STATES.UNKNOWN, qualification, "Shader Model capability was not entered.", requirementSources, key, "Shader Model");
      var shaderResult = compareCapabilityVersion(actualVersion, version, qualification, key, "Shader Model");
      shaderResult.sources = requirementSources;
      return shaderResult;
    }
    if (/metal-capable/i.test(qualification)) {
      var metalStatus = (config.additionalCapabilities || {}).metalCapable || "unknown";
      if (metalStatus === "supported") return result(STATES.MEETS, qualification, "Metal capability is self-reported for this configuration.", requirementSources, key, "Metal capability");
      if (metalStatus === "not-supported") return result(STATES.BELOW, qualification, "Metal capability is self-reported as unavailable.", requirementSources, key, "Metal capability");
      return result(STATES.UNKNOWN, qualification, "Metal capability is not recorded in the hardware catalogue; self-reported capability is unknown.", requirementSources, key, "Metal capability");
    }
    if (/steamvr is required for virtual reality use/i.test(qualification)) {
      var additional = config.additionalCapabilities || {};
      if (additional.usesVR === "no") return result(STATES.NOT_APPLICABLE, qualification, "Virtual-reality use is not selected for this configuration.", requirementSources, key, "Virtual reality");
      if (additional.usesVR !== "yes") return result(STATES.UNKNOWN, qualification, "Whether this configuration will use virtual reality is unknown.", requirementSources, key, "Virtual reality");
      if (additional.steamVRInstalled === "yes") return result(STATES.MEETS, qualification, "SteamVR installation is self-reported for the selected VR use.", requirementSources, key, "SteamVR");
      if (additional.steamVRInstalled === "no") return result(STATES.BELOW, qualification, "SteamVR is self-reported as not installed although the selected use requires it.", requirementSources, key, "SteamVR");
      return result(STATES.UNKNOWN, qualification, "SteamVR installation is unknown.", requirementSources, key, "SteamVR");
    }
    if (/driver/i.test(qualification)) {
      var driverStatus = (config.additionalCapabilities || {}).driverStatus || "unknown";
      if (driverStatus === "yes") return result(STATES.MEETS, qualification, "Required driver state is self-reported as satisfied; the driver was not independently checked.", requirementSources, key, "Graphics drivers");
      if (driverStatus === "no") return result(STATES.BELOW, qualification, "Required driver state is self-reported as not satisfied.", requirementSources, key, "Graphics drivers");
      return result(STATES.UNKNOWN, qualification, "Driver version or currency is not verified by this catalogue.", requirementSources, key, "Graphics drivers");
    }
    return result(STATES.UNKNOWN, qualification, "This qualification is retained, but its condition is not supported by a structured input.", requirementSources, key, "Additional requirement");
  }

  function compareCapabilityVersion(actual, required, requirement, key, label) {
    var comparison = compareParts(actual, required);
    if (comparison >= 0) {
      return result(STATES.MEETS, requirement, label + " capability meets the documented minimum (self-reported).", [], key, label);
    }
    return result(STATES.BELOW, requirement, label + " capability is below the documented minimum (self-reported).", [], key, label);
  }

  function findRequirement(game, platform, tier) {
    var index;
    for (index = 0; index < game.requirements.length; index += 1) {
      if (game.requirements[index].platform === platform && game.requirements[index].tier === tier) {
        return game.requirements[index];
      }
    }
    return null;
  }

  function aggregate(results, hasRequirements, platformAssessment) {
    var index;
    var status;
    var hasBelow = false;
    var hasUnknown = false;
    if (!hasRequirements) {
      return {
        status: STATES.UNKNOWN,
        summary: "No documented requirements are available for this platform and tier."
      };
    }
    for (index = 0; index < results.length; index += 1) {
      status = results[index].status;
      if (status === STATES.BELOW) hasBelow = true;
      if (status === STATES.UNKNOWN || status === STATES.INCOMPARABLE) hasUnknown = true;
    }
    if (platformAssessment.status === STATES.BELOW) hasBelow = true;
    if (platformAssessment.status === STATES.UNKNOWN || platformAssessment.status === STATES.INCOMPARABLE) hasUnknown = true;
    if (hasBelow) {
      return { status: STATES.BELOW, summary: "One or more documented requirements or platform-support checks are not met." };
    }
    if (hasUnknown) {
      return { status: STATES.UNKNOWN, summary: "Further information or evidence is required; unknown values are not treated as passing." };
    }
    return { status: STATES.MEETS, summary: "All documented requirements assessed are met. This is not a guarantee of playability." };
  }

  function assessPlatformSupport(game, config) {
    var claim;
    var route;
    var details = [];
    if (game.manual) {
      return result(STATES.UNKNOWN, "User-entered requirements", "Manual requirements do not establish publisher support for this platform. Platform compatibility remains unknown.", [], "platformSupport", "Platform support");
    }
    if (config.platform === "windows") {
      claim = game.platformSupport.windows;
      if (claim.status === "listed") {
        return result(STATES.MEETS, "Windows storefront listing", "The catalogue records a Windows listing. A listing is not a performance or playability guarantee.", claim.sources, "platformSupport", "Platform support");
      }
      return result(STATES.UNKNOWN, claim.status, "Windows support is not confirmed by the current listing data; absence from a listing is not treated as incompatibility.", claim.sources, "platformSupport", "Platform support");
    }
    if (config.platform === "linux") {
      route = config.linuxRoute || "unknown";
      if (route === "native") {
        claim = game.platformSupport.linuxNative;
        if (claim.status === "listed") {
          return result(STATES.MEETS, "Native Linux listing", "A native Linux listing is recorded. Runtime success is not guaranteed.", claim.sources, "platformSupport", "Platform support");
        }
        return result(STATES.UNKNOWN, claim.status, "Native Linux support is not confirmed. A missing listing is not treated as incompatibility.", claim.sources, "platformSupport", "Platform support");
      }
      if (route === "proton") {
        claim = game.platformSupport.linuxProton;
        if (claim.observations.length) {
          var index;
          for (index = 0; index < claim.observations.length; index += 1) {
            details.push(claim.observations[index].result + " (" + claim.observations[index].observedAt + ")");
          }
          return result(STATES.UNKNOWN, details.join("; "), "Community Proton observations are setup- and version-specific; this tool does not convert them into a compatibility guarantee.", protonSources(claim), "platformSupport", "Platform support");
        }
        return result(STATES.UNKNOWN, "Proton not reported", "No Proton observations are recorded. Windows requirements are not reused as Proton requirements.", [], "platformSupport", "Platform support");
      }
      return result(STATES.UNKNOWN, "Linux route not selected", "Choose native Linux or Proton. Their requirements and compatibility evidence are not interchangeable.", [], "platformSupport", "Platform support");
    }
    if (config.platform === "macos") {
      claim = game.platformSupport.macos;
      var selectedArchitecture = config.systemArchitecture || "unknown";
      if (claim.status !== "listed") {
        return result(STATES.UNKNOWN, claim.status, "macOS support is not confirmed; a missing listing is not treated as incompatibility.", claim.sources, "platformSupport", "Platform support");
      }
      if (selectedArchitecture === "unknown") {
        return result(STATES.UNKNOWN, claim.architecture, "The catalogue records a macOS listing, but the selected Intel/Apple Silicon architecture is unknown.", claim.sources, "platformSupport", "Platform support");
      }
      if (claim.architecture !== "unknown" && claim.architecture !== "universal" &&
          claim.architecture !== selectedArchitecture) {
        return result(STATES.UNKNOWN, claim.architecture, "The macOS listing covers a different architecture; support for the selected architecture is not established.", claim.sources, "platformSupport", "Platform support");
      }
      if (claim.executionMode === "unknown") {
        return result(STATES.UNKNOWN, claim.executionMode, "A macOS listing covers the selected architecture, but native versus compatibility-layer execution is not documented.", claim.sources, "platformSupport", "Platform support");
      }
      return result(STATES.MEETS, claim.executionMode, "A macOS listing covers the selected architecture. Execution mode is shown separately and is not inferred.", claim.sources, "platformSupport", "Platform support");
    }
    claim = game.platformSupport.steamDeck;
    if (claim.rating === "verified" || claim.rating === "playable") {
      return result(STATES.MEETS, claim.rating, "Valve's catalogue rating is " + claim.rating + ". This rating is not a guarantee for every setup.", claim.sources, "platformSupport", "Steam Deck rating");
    }
    if (claim.rating === "unsupported") {
      return result(STATES.BELOW, claim.rating, "Valve's catalogue rating is Unsupported. This is a platform rating, not a component benchmark.", claim.sources, "platformSupport", "Steam Deck rating");
    }
    return result(STATES.UNKNOWN, claim.rating, "No documented Steam Deck rating is available.", claim.sources, "platformSupport", "Steam Deck rating");
  }

  function protonSources(claim) {
    var sources = [];
    var index;
    var obs;
    for (index = 0; claim && isArray(claim.observations) && index < claim.observations.length; index += 1) {
      obs = claim.observations[index];
      if (isArray(obs.sources)) sources = sources.concat(obs.sources);
    }
    return sources;
  }

  function requirementPlatformForConfig(config, mode) {
    if (mode === "manual") {
      if (config.platform === "windows") return "windows";
      if (config.platform === "macos") return "macos";
      if (config.platform === "steam-deck") return "steam-deck";
      if (config.platform === "linux" && config.linuxRoute === "native") return "linux-native";
      if (config.platform === "linux" && config.linuxRoute === "proton") return "linux-proton";
      return null;
    }
    if (config.platform === "windows") return "windows";
    if (config.platform === "macos") return "macos";
    if (config.platform === "linux" && config.linuxRoute === "native") return "linux";
    return null;
  }

  function assessTier(game, tier, config, projection, cpu, gpu, platformAssessment) {
    var requirementPlatform = requirementPlatformForConfig(config, projection.mode);
    var requirement = requirementPlatform ? findRequirement(game, requirementPlatform, tier) : null;
    var rows = [];
    var sources;
    var index;
    var qualificationResult;
    var architectureResult;
    var hasRequirements;
    var overall;
    if (!requirement) {
      var noRequirementReason;
      if (projection.mode === "manual") {
        noRequirementReason = "No manual " + tier + " requirements were entered for this platform and route.";
      } else if (config.platform === "steam-deck") {
        noRequirementReason = "No Steam Deck-specific system-requirement set is recorded. Linux requirements are not substituted.";
      } else if (config.platform === "linux" && config.linuxRoute === "proton") {
        noRequirementReason = "No Proton-specific system-requirement set is recorded. Windows and native Linux requirements are not substituted.";
      } else if (config.platform === "linux") {
        noRequirementReason = "Choose a Linux execution route; native requirements are not assumed for Proton.";
      } else {
        noRequirementReason = "No " + tier + " requirements are recorded for this platform.";
      }
      return {
        tier: tier,
        exists: false,
        requirement: null,
        rows: [],
        overall: { status: STATES.UNKNOWN, summary: noRequirementReason }
      };
    }
    sources = requirement.sources;
    rows.push(assessModelRequirement(requirement.parsed.cpu, cpu, "cpu", projection.mode, config, sources, "cpu", "CPU", config.cpuName));
    rows.push(assessModelRequirement(requirement.parsed.gpu, gpu, "gpu", projection.mode, config, sources, "gpu", "GPU", config.gpuName));
    rows.push(assessNumericRequirement(requirement.parsed.memoryGB, config.memoryGB, "System memory", "memoryGB", sources, "GB"));
    rows.push(assessNumericRequirement(requirement.parsed.storageGB, config.availableStorageGB, "Available storage", "storageGB", sources, "GB"));
    if (requirement.parsed.storageType) rows.push(assessStorageType(requirement.parsed.storageType, config.storageType, sources));
    rows.push(assessOperatingSystem(requirement.parsed.operatingSystem, config, sources));
    rows.push(assessOperatingSystemBitness(requirement.parsed.operatingSystem, config, sources));
    architectureResult = assessArchitecture(requirement.architecture, config, sources);
    if (requirement.architecture !== "unknown") rows.push(architectureResult);
    rows.push(assessGraphicsApi(requirement.parsed.graphicsApi, config, sources));

    for (index = 0; index < requirement.qualifications.length; index += 1) {
      qualificationResult = assessQualification(
        requirement.qualifications[index],
        config,
        cpu,
        gpu,
        projection.mode,
        "qualification-" + index,
        sources
      );
      rows.push(qualificationResult);
    }
    var hasSsdRequirement = false;
    for (index = 0; index < requirement.qualifications.length; index += 1) {
      if (/solid[- ]state drive|\bssd\b/i.test(requirement.qualifications[index])) hasSsdRequirement = true;
    }
    if (!hasSsdRequirement && !requirement.parsed.storageType) {
      rows.push(result(STATES.NOT_APPLICABLE, null, "No storage-type requirement is recorded for this tier.", sources, "storageType", "Storage type"));
    }
    hasRequirements = rows.length > 0;
    overall = aggregate(rows, hasRequirements, platformAssessment);
    return {
      tier: tier,
      exists: true,
      requirement: requirement,
      rows: rows,
      overall: overall
    };
  }

  function validateManualTier(tier, label) {
    var parsed = tier && tier.parsed;
    var textFields = ["operatingSystem", "cpu", "gpu", "graphicsApi"];
    var index;
    var value;
    if (!isObject(tier) || !isObject(parsed)) return label + " requirements must be an object.";
    for (index = 0; index < textFields.length; index += 1) {
      value = parsed[textFields[index]];
      if (value !== null && value !== undefined &&
          (typeof value !== "string" || value.length > 200)) {
        return label + " " + textFields[index] + " must be text no longer than 200 characters or blank.";
      }
    }
    if (parsed.memoryGB !== null && parsed.memoryGB !== undefined &&
        (!isNumber(parsed.memoryGB) || parsed.memoryGB < 0)) return label + " RAM must be a non-negative number of GB or blank.";
    if (parsed.storageGB !== null && parsed.storageGB !== undefined &&
        (!isNumber(parsed.storageGB) || parsed.storageGB < 0)) return label + " storage must be a non-negative number of GB or blank.";
    if (parsed.storageType !== null && parsed.storageType !== undefined &&
        !includes(["ssd", "hdd", "other"], parsed.storageType)) return label + " storage type is invalid.";
    if (tier.architecture !== undefined &&
        !includes(["unknown", "x86", "x86_64", "arm64", "universal"], tier.architecture)) {
      return label + " processor architecture is invalid.";
    }
    if (tier.qualifications !== undefined && !isArray(tier.qualifications)) return label + " qualifications must be a list.";
    for (index = 0; isArray(tier.qualifications) && index < tier.qualifications.length; index += 1) {
      value = tier.qualifications[index];
      if (typeof value !== "string" || value.length > 300) return label + " qualifications must be text no longer than 300 characters.";
    }
    return null;
  }

  function manualTierHasRequirements(tier) {
    var parsed = tier.parsed;
    var keys = ["operatingSystem", "cpu", "gpu", "memoryGB", "storageGB", "storageType", "graphicsApi"];
    var index;
    for (index = 0; index < keys.length; index += 1) {
      if (parsed[keys[index]] !== null && parsed[keys[index]] !== undefined && parsed[keys[index]] !== "") return true;
    }
    return (tier.architecture && tier.architecture !== "unknown") || (tier.qualifications && tier.qualifications.length > 0);
  }

  function assessManualGame(input, configuration, hardwareProjection) {
    var invalid;
    var config;
    var projection;
    var game;
    var requirement;
    var tiers = ["minimum", "recommended"];
    var index;
    var tierName;
    var tierInput;
    var platformAssessment;
    var cpu;
    var gpu;
    var minimum;
    var recommended;
    var name;
    if (!isObject(input)) return { valid: false, error: "Manual requirements must be an object." };
    if (input.name !== undefined && input.name !== null &&
        (typeof input.name !== "string" || input.name.length > 120)) {
      return { valid: false, error: "Game name must be text no longer than 120 characters." };
    }
    if (!includes(MANUAL_REQUIREMENT_PLATFORMS, input.platform)) {
      return { valid: false, error: "Choose a supported platform for the manual requirements." };
    }
    for (index = 0; index < tiers.length; index += 1) {
      tierName = tiers[index];
      invalid = validateManualTier(input[tierName], tierName);
      if (invalid) return { valid: false, error: invalid };
    }
    projection = {
      valid: true,
      mode: "manual",
      games: [],
      cpus: hardwareProjection && isArray(hardwareProjection.cpus) ? hardwareProjection.cpus : [],
      gpus: hardwareProjection && isArray(hardwareProjection.gpus) ? hardwareProjection.gpus : []
    };
    invalid = validateConfiguration(projection, configuration);
    if (invalid) return { valid: false, error: invalid };
    game = {
      id: "manual-game",
      name: input.name && input.name.replace(/^\s+|\s+$/g, "") || "Manual game",
      manual: true,
      requirements: [],
      storeLinks: [],
      platformSupport: {}
    };
    for (index = 0; index < tiers.length; index += 1) {
      tierName = tiers[index];
      tierInput = input[tierName];
      if (!manualTierHasRequirements(tierInput)) continue;
      requirement = {
        platform: input.platform,
        tier: tierName,
        architecture: tierInput.architecture || "unknown",
        parsed: copyParsed(tierInput.parsed),
        qualifications: isArray(tierInput.qualifications) ? tierInput.qualifications.slice() : [],
        sources: []
      };
      game.requirements.push(requirement);
    }
    config = configuration;
    cpu = config.cpuId ? findById(projection.cpus, config.cpuId) : null;
    gpu = config.gpuId ? findById(projection.gpus, config.gpuId) : null;
    platformAssessment = assessPlatformSupport(game, config);
    minimum = assessTier(game, "minimum", config, projection, cpu, gpu, platformAssessment);
    recommended = assessTier(game, "recommended", config, projection, cpu, gpu, platformAssessment);
    name = game.name;
    return {
      valid: true,
      mode: "manual",
      provenance: "user-provided",
      game: { id: game.id, name: name },
      platform: config.platform,
      platformAssessment: platformAssessment,
      minimum: minimum,
      recommended: recommended,
      references: [],
      disclaimer: "Requirements are user-provided and independently unverified; they are not represented as official publisher requirements. Assessment outcomes are not a guarantee of playability. No FPS estimate, benchmark, compatibility percentage, or cross-model performance ranking is generated."
    };
  }

  function assessGame(projection, gameId, configuration) {
    var invalid;
    var config;
    var game;
    var cpu;
    var gpu;
    var platformAssessment;
    var minimum;
    var recommended;
    var references = [];
    var index;
    var store;
    if (!isObject(projection) || !projection.valid) {
      return { valid: false, error: "A valid projected catalogue is required." };
    }
    invalid = validateConfiguration(projection, configuration);
    if (invalid) return { valid: false, error: invalid };
    if (typeof gameId !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(gameId)) {
      return { valid: false, error: "Select a valid game identifier." };
    }
    game = findById(projection.games, gameId);
    if (!game) return { valid: false, error: "The selected game is not present in this projected catalogue." };
    config = configuration;
    cpu = config.cpuId ? findById(projection.cpus, config.cpuId) : null;
    gpu = config.gpuId ? findById(projection.gpus, config.gpuId) : null;
    platformAssessment = assessPlatformSupport(game, config);
    minimum = assessTier(game, "minimum", config, projection, cpu, gpu, platformAssessment);
    recommended = assessTier(game, "recommended", config, projection, cpu, gpu, platformAssessment);

    for (index = 0; index < game.storeLinks.length; index += 1) {
      store = game.storeLinks[index];
      references.push({ label: "Official " + store.store + " listing", url: store.url, kind: "official" });
      if (store.store.toLowerCase() === "steam" && store.productId && /^\d+$/.test(store.productId)) {
        references.push({
          label: "ProtonDB community reports (not imported or independently verified)",
          url: "https://www.protondb.com/app/" + store.productId,
          kind: "community-reference"
        });
      }
    }
    return {
      valid: true,
      mode: projection.mode,
      game: { id: game.id, name: game.name },
      platform: config.platform,
      platformAssessment: platformAssessment,
      minimum: minimum,
      recommended: recommended,
      references: references,
      disclaimer: "Meeting minimum requirements does not guarantee playability. No FPS estimate, benchmark, compatibility percentage, or cross-model performance ranking is generated."
    };
  }

  var api = {
    states: STATES,
    apiNames: API_NAMES.slice(),
    projectCatalogues: projectCatalogues,
    assessGame: assessGame,
    assessManualGame: assessManualGame,
    normalizeHardwareName: normalizeHardwareName
  };
  global.NeonCoreGameCompatibility = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
}(typeof window !== "undefined" ? window : this));
