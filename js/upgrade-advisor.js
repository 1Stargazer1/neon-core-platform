(function (global) {
  "use strict";

  var OBJECTIVES = [
    "gamingPerformance",
    "visualQuality",
    "higherResolution",
    "multitasking",
    "storageCapacity",
    "powerEfficiency",
    "platformLongevity"
  ];
  var DEVICE_CATEGORIES = ["desktop", "laptop", "handheld", "mac", "unknown"];
  var PLATFORMS = ["windows", "linux", "macos", "steam-deck"];

  function isArray(value) {
    return Object.prototype.toString.call(value) === "[object Array]";
  }

  function isObject(value) {
    return value !== null && typeof value === "object" && !isArray(value);
  }

  function isNumber(value) {
    return typeof value === "number" && isFinite(value);
  }

  function includes(values, value) {
    var index;
    for (index = 0; index < values.length; index += 1) {
      if (values[index] === value) return true;
    }
    return false;
  }

  function knownNumber(value, minimum, maximum) {
    return value === null || value === undefined ||
      (isNumber(value) && value >= minimum && value <= maximum);
  }

  function component(projection, family, id, hardwareApi) {
    if (!id || !hardwareApi || typeof hardwareApi.findComponent !== "function") return null;
    return hardwareApi.findComponent(projection, family, id);
  }

  function fieldValue(record, key) {
    var field = record && record.fields && record.fields[key];
    if (!field || field.value === null || field.value === undefined) return null;
    return field.value;
  }

  function resultCheck(key, status, explanation) {
    return { key: key, status: status, explanation: explanation };
  }

  function emptyProjection() {
    return { valid: true, mode: "development", games: [], cpus: [], gpus: [] };
  }

  function hasManualValues(values) {
    var key;
    if (!isObject(values)) return false;
    for (key in values) {
      if (Object.prototype.hasOwnProperty.call(values, key) && key !== "units" &&
          values[key] !== null && values[key] !== undefined && values[key] !== "") return true;
    }
    return false;
  }

  function currentComponent(projection, configuration, family, hardwareApi) {
    var id = configuration.compatibility[family + "Id"];
    var values = configuration.manualComponents && configuration.manualComponents[family];
    var name = family === "cpu" ? configuration.cpuManualModel : configuration.gpuManualModel;
    var created;
    if (id) return component(projection, family, id, hardwareApi);
    if (isObject(values) && hasManualValues(values)) {
      created = hardwareApi.createManualComponent(family, values);
      return created.valid ? created.component : null;
    }
    if (name) {
      created = hardwareApi.createManualComponent(family, { model: name });
      return created.valid ? created.component : null;
    }
    return null;
  }

  function proposedComponent(projection, candidate, hardwareApi) {
    var created;
    if (isObject(candidate.manualSpecifications)) {
      created = hardwareApi.createManualComponent(candidate.family, candidate.manualSpecifications);
      return created.valid ? created.component : null;
    }
    return component(projection, candidate.family, candidate.candidateId, hardwareApi);
  }

  function copyProperties(source) {
    var result = {};
    var key;
    for (key in source) {
      if (Object.prototype.hasOwnProperty.call(source, key)) result[key] = source[key];
    }
    return result;
  }
  function candidateAssessmentName(candidateHardware) {
    var name = candidateHardware && candidateHardware.name || null;
    var category = candidateHardware && candidateHardware.formFactor;
    if (name && (category === "desktop" || category === "laptop") &&
        !/\b(?:desktop|laptop|mobile|notebook)\b/i.test(name)) {
      name += " " + category;
    }
    return name;
  }

  function candidateAssessment(projection, input, gameAssessment, candidate, candidateHardware, compatibilityApi) {
    var compatibility = copyProperties(input.configuration.compatibility);
    var idKey = candidate.family + "Id";
    var nameKey = candidate.family + "Name";
    var candidateName = candidateAssessmentName(candidateHardware);
    var additional;

    compatibility[idKey] = candidate.candidateId || null;
    compatibility[nameKey] = candidate.candidateId ? null : candidateName;
    if (candidate.family === "cpu") {
      compatibility.cpuThreads = fieldValue(candidateHardware, "threads");
    } else {
      compatibility.gpuMemoryGB = fieldValue(candidateHardware, "memoryCapacityGB");
      compatibility.graphicsApiSupport = {};
      additional = copyProperties(compatibility.additionalCapabilities || {});
      additional.shaderModel = "";
      additional.metalCapable = "unknown";
      additional.driverStatus = "unknown";
      compatibility.additionalCapabilities = additional;
    }
    if (gameAssessment.mode === "manual") {
      return compatibilityApi.assessManualGame(input.manualRequirements, compatibility, projection);
    }
    return compatibilityApi.assessGame(projection, gameAssessment.game.id, compatibility);
  }
  function candidateFamilyForShortfall(shortfall) {
    if (shortfall.key === "cpu" || shortfall.key === "gpu") return shortfall.key;
    if (shortfall.label === "Hardware CPU threads") return "cpu";
    if (shortfall.key === "graphicsApi" || shortfall.label === "Graphics memory qualification" ||
        shortfall.label === "Graphics memory requirement" || shortfall.label === "Shader Model" ||
        shortfall.label === "Metal capability" || shortfall.label === "Graphics drivers") return "gpu";
    return null;
  }
  function addCandidateImpactShortfall(shortfalls, shortfall) {
    var index;
    for (index = 0; index < shortfalls.length; index += 1) {
      if (shortfalls[index].gameId === shortfall.gameId &&
          shortfalls[index].key === shortfall.key &&
          shortfalls[index].tier === shortfall.tier) return;
    }
    shortfalls.push(shortfall);
  }
  function impactForCandidate(projection, input, candidate, candidateHardware, gameAssessments, shortfalls, compatibilityApi) {
    var impacts = [];
    var index;
    var gameIndex;
    var shortfall;
    var gameAssessment;
    var evaluated;
    var rowIndex;
    var row;
    var status;
    var explanation;
    var tier;
    var assessedTier;
    for (index = 0; index < shortfalls.length; index += 1) {
      shortfall = shortfalls[index];
      tier = shortfall.tier || "minimum";
      if (candidateFamilyForShortfall(shortfall) !== candidate.family) {
        impacts.push({
          gameId: shortfall.gameId,
          gameName: shortfall.gameName,
          requirement: shortfall.label,
          tier: tier,
          status: "does-not-address",
          explanation: "A " + candidate.family.toUpperCase() + " candidate does not address this recorded " + shortfall.label + " shortfall."
        });
        continue;
      }
      gameAssessment = null;
      for (gameIndex = 0; gameIndex < gameAssessments.length; gameIndex += 1) {
        if (gameAssessments[gameIndex].game && gameAssessments[gameIndex].game.id === shortfall.gameId) {
          gameAssessment = gameAssessments[gameIndex];
          break;
        }
      }
      if (!gameAssessment || !gameAssessment.valid) {
        impacts.push({ gameId: shortfall.gameId, gameName: shortfall.gameName, requirement: shortfall.label, tier: tier, status: "unknown", explanation: "The candidate could not be assessed against this game requirement." });
        continue;
      }
      evaluated = candidateAssessment(projection, input, gameAssessment, candidate, candidateHardware, compatibilityApi);
      assessedTier = evaluated.valid && evaluated[tier];
      row = null;
      if (assessedTier && assessedTier.rows) {
        for (rowIndex = 0; rowIndex < assessedTier.rows.length; rowIndex += 1) {
          if (assessedTier.rows[rowIndex].key === shortfall.key) row = assessedTier.rows[rowIndex];
        }
      }
      if (!row) {
        status = "unknown";
        explanation = "The candidate result does not contain a comparable " + shortfall.label + " check.";
      } else if (row.status === compatibilityApi.states.MEETS) {
        status = "addresses-check";
        explanation = gameAssessment.mode === "manual"
          ? "The candidate matches this user-provided requirement entry only; the requirement is independently unverified and this is not a playability guarantee."
          : "The candidate satisfies this recorded model check only; that does not establish a performance improvement or guarantee playability.";
      } else if (row.status === compatibilityApi.states.BELOW) {
        status = "does-not-address";
        explanation = "The candidate remains below this recorded requirement check.";
      } else {
        status = "unknown";
        explanation = row.explanation || "The candidate cannot be compared with enough evidence.";
      }
      impacts.push({ gameId: shortfall.gameId, gameName: shortfall.gameName, requirement: shortfall.label, tier: tier, status: status, explanation: explanation });
    }
    return impacts;
  }
  function validateInput(projection, input, compatibilityApi, hardwareApi) {
    var configuration;
    var objectives;
    var candidateFamilies = {};
    var index;
    var candidate;
    var gameId;
    var manualResult;
    var family;

    if (projection === null || projection === undefined) projection = emptyProjection();
    if (!isObject(projection) || !projection.valid ||
        (projection.mode !== "development" && projection.mode !== "public")) {
      return "A valid, publication-filtered catalogue projection is required.";
    }
    if (!isObject(input) || !isObject(input.configuration)) {
      return "A current or temporary configuration is required.";
    }
    configuration = input.configuration;
    if (!hardwareApi || typeof hardwareApi.createManualComponent !== "function") return "The hardware comparison engine is required.";
    if (configuration.cpuManualModel !== undefined && (typeof configuration.cpuManualModel !== "string" || configuration.cpuManualModel.length > 160)) return "CPU label must be text no longer than 160 characters.";
    if (configuration.gpuManualModel !== undefined && (typeof configuration.gpuManualModel !== "string" || configuration.gpuManualModel.length > 160)) return "GPU label must be text no longer than 160 characters.";
    if (configuration.manualComponents !== undefined) {
      if (!isObject(configuration.manualComponents)) return "Manual current components must be an object.";
      for (family in configuration.manualComponents) {
        if (Object.prototype.hasOwnProperty.call(configuration.manualComponents, family) &&
            (family !== "cpu" && family !== "gpu")) return "Manual current component family is invalid.";
        if (Object.prototype.hasOwnProperty.call(configuration.manualComponents, family)) {
          manualResult = hardwareApi.createManualComponent(family, configuration.manualComponents[family]);
          if (!manualResult.valid) return manualResult.error;
        }
      }
    }
    if (!includes(DEVICE_CATEGORIES, configuration.deviceCategory || "unknown")) {
      return "Device category is invalid.";
    }
    if (!isObject(configuration.compatibility) ||
        (configuration.compatibility.platform && !includes(PLATFORMS, configuration.compatibility.platform))) {
      return "A supported operating-system platform is required.";
    }
    if (!compatibilityApi || typeof compatibilityApi.assessGame !== "function" ||
        typeof compatibilityApi.assessManualGame !== "function" ||
        !hardwareApi || typeof hardwareApi.compareById !== "function") {
      return "Compatibility and hardware comparison engines are required.";
    }
    objectives = input.objectives || {};
    if (!isObject(objectives)) return "Objectives must be an object.";
    for (index = 0; index < OBJECTIVES.length; index += 1) {
      if (objectives[OBJECTIVES[index]] !== undefined &&
          typeof objectives[OBJECTIVES[index]] !== "boolean") {
        return "Objective preferences must be selected or cleared.";
      }
    }
    if (objectives.currentProblems !== undefined &&
        (typeof objectives.currentProblems !== "string" || objectives.currentProblems.length > 1000)) {
      return "Current problems must be text no longer than 1000 characters.";
    }
    if (!isArray(objectives.gameIds || []) || (objectives.gameIds || []).length > 20) {
      return "Choose no more than 20 target games.";
    }
    for (index = 0; index < (objectives.gameIds || []).length; index += 1) {
      gameId = objectives.gameIds[index];
      if (typeof gameId !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(gameId)) {
        return "Target game identifiers must be valid catalogue identifiers.";
      }
    }
    if (!knownNumber(configuration.compatibility.memoryGB, 0, 100000) ||
        !knownNumber(configuration.compatibility.availableStorageGB, 0, 100000000) ||
        !knownNumber(configuration.powerSupplyW, 0, 100000) ||
        !knownNumber(input.budget && input.budget.amount, 0, 1000000000)) {
      return "RAM, storage, power supply, and budget values must be finite non-negative numbers.";
    }
    if (configuration.motherboard !== undefined &&
        (typeof configuration.motherboard !== "string" || configuration.motherboard.length > 120)) {
      return "Motherboard must be text no longer than 120 characters.";
    }
    if (configuration.coolingConfiguration !== undefined &&
        (typeof configuration.coolingConfiguration !== "string" || configuration.coolingConfiguration.length > 240)) {
      return "Cooling information must be text no longer than 240 characters.";
    }
    if (input.budget && input.budget.currency !== undefined &&
        (typeof input.budget.currency !== "string" || !/^[A-Z]{3}$/.test(input.budget.currency))) {
      return "Currency must be a three-letter uppercase code.";
    }
    if (input.manualRequirements !== undefined && input.manualRequirements !== null) {
      if (!isObject(input.manualRequirements)) return "Manual game requirements must be an object.";
      manualResult = compatibilityApi.assessManualGame(input.manualRequirements, configuration.compatibility, projection);
      if (!manualResult.valid) return manualResult.error;
    }
    if (!isArray(input.proposedUpgrades || []) || (input.proposedUpgrades || []).length > 2) {
      return "Select no more than one CPU and one GPU candidate.";
    }
    for (index = 0; index < (input.proposedUpgrades || []).length; index += 1) {
      candidate = input.proposedUpgrades[index];
      if (!isObject(candidate) || (candidate.family !== "cpu" && candidate.family !== "gpu")) {
        return "Each candidate must be a CPU or GPU.";
      }
      if (candidateFamilies[candidate.family]) return "Choose no more than one candidate for each component family.";
      candidateFamilies[candidate.family] = true;
      if ((typeof candidate.candidateId === "string" && isObject(candidate.manualSpecifications)) ||
          (typeof candidate.candidateId !== "string" && !isObject(candidate.manualSpecifications))) {
        return "Choose either a catalogue candidate or manual candidate specifications.";
      }
      if (typeof candidate.candidateId === "string" && !component(projection, candidate.family, candidate.candidateId, hardwareApi)) {
        return "A selected candidate is unavailable in the current publication-filtered catalogue.";
      }
      if (isObject(candidate.manualSpecifications)) {
        if (!hasManualValues(candidate.manualSpecifications)) return "Enter a manual candidate model or at least one specification.";
        manualResult = hardwareApi.createManualComponent(candidate.family, candidate.manualSpecifications);
        if (!manualResult.valid) return manualResult.error;
      }
      if (!knownNumber(candidate.price, 0, 1000000000)) {
        return "Candidate prices must be blank or finite non-negative numbers.";
      }
    }
    if (input.observedPerformance !== undefined) {
      if (!isObject(input.observedPerformance) ||
          !knownNumber(input.observedPerformance.fps, 0, 1000000) ||
          !knownNumber(input.observedPerformance.gpuUtilizationPercent, 0, 100) ||
          !knownNumber(input.observedPerformance.memoryUsageGB, 0, 100000)) {
        return "Observed FPS, GPU utilisation, and memory use must be valid non-negative values.";
      }
    }
    return null;
  }

  function requirementCategory(row) {
    if (row.key === "cpu") return "cpu";
    if (row.key === "gpu") return "gpu";
    if (row.key === "memoryGB") return "ram";
    if (row.key === "storageGB") return "storage";
    if (row.label === "Storage type") return "storage";
    if (row.key === "operatingSystem" || row.key === "osBitness" ||
        row.key === "architecture" || row.key === "graphicsApi") return "platform";
    return "compatibility";
  }

  function recommendationFor(row, gameName) {
    var category = requirementCategory(row);
    var established;
    var uncertainty;
    if (row.key === "memoryGB") {
      established = "Raising installed RAM to the documented minimum would address this numeric requirement check, if the device supports an upgrade.";
      uncertainty = "The catalogue does not establish whether RAM is upgradeable or whether more RAM would improve FPS.";
    } else if (row.key === "storageGB") {
      established = "Freeing space or adding a drive could address the available-capacity shortfall; check the selected installation drive before buying.";
      uncertainty = "Drive availability and upgradeability are device-specific. A capacity change does not establish a performance improvement.";
    } else if (row.label === "Storage type") {
      established = "An SSD would satisfy the documented storage-type check if the device accepts one.";
      uncertainty = "The tool cannot establish device support, installation options, or an FPS benefit.";
    } else if (category === "cpu" || category === "gpu") {
      established = "The selected component does not satisfy this recorded model requirement.";
      uncertainty = "The catalogue has no comparable gaming benchmarks; no replacement candidate is claimed to resolve this shortfall or improve FPS.";
    } else {
      established = "The requirement assessment has identified a documented shortfall.";
      uncertainty = "This result does not establish that a hardware purchase can resolve it.";
    }
    return {
      category: category,
      title: row.label + " requirement for " + gameName,
      issue: row.explanation,
      evidence: "The selected " + gameName + " minimum-requirement assessment returned a documented below-requirement result.",
      establishedImprovement: established,
      uncertain: uncertainty,
      compatibility: "Check device-specific compatibility and upgradability before purchasing.",
      cost: null,
      sourceEvidence: row.sources || []
    };
  }

  function candidateCompatibility(projection, configuration, candidate, hardwareApi) {
    var selectedCurrent;
    var selectedCandidate;
    var currentSocket;
    var candidateSocket;
    var supportedMemory;
    var memoryType;
    var requiredPower;
    var powerSupply;
    var checks = [];
    var category = configuration.deviceCategory || "unknown";

    selectedCurrent = currentComponent(projection, configuration, candidate.family, hardwareApi);
    selectedCandidate = proposedComponent(projection, candidate, hardwareApi);

    if (candidate.family === "cpu") {
      if (category !== "desktop") {
        checks.push(resultCheck(
          "device",
          "unknown",
          category === "mac"
            ? "CPU replacement is not assumed for Macs, including Apple Silicon."
            : "CPU replacement is not assumed for laptops or handhelds; check the device maker's service documentation."
        ));
      } else {
        checks.push(resultCheck(
          "device",
          "unknown",
          "A desktop category does not establish motherboard, BIOS, cooling, or power compatibility."
        ));
      }
      currentSocket = fieldValue(selectedCurrent, "socket");
      candidateSocket = fieldValue(selectedCandidate, "socket");
      if (!currentSocket || !candidateSocket) {
        checks.push(resultCheck("socket", "unknown", "Current and candidate socket information is incomplete."));
      } else if (currentSocket !== candidateSocket) {
        checks.push(resultCheck(
          "socket",
          "concern",
          "Candidate socket " + candidateSocket + " differs from the current CPU's recorded socket " + currentSocket + "; a socket match would still not prove motherboard or BIOS support."
        ));
      } else {
        checks.push(resultCheck(
          "socket",
          "unknown",
          "The recorded socket labels match, but motherboard model and BIOS support are not established."
        ));
      }
      memoryType = configuration.memoryType;
      supportedMemory = fieldValue(selectedCandidate, "memoryTypes");
      if (!memoryType || memoryType === "unknown" || !isArray(supportedMemory)) {
        checks.push(resultCheck("memory", "unknown", "Memory type or candidate memory support is not recorded."));
      } else if (!includes(supportedMemory, memoryType)) {
        checks.push(resultCheck(
          "memory",
          "concern",
          "The candidate CPU's recorded memory types do not include the selected " + memoryType + " memory."
        ));
      } else {
        checks.push(resultCheck(
          "memory",
          "unknown",
          "The candidate CPU lists " + memoryType + " support; motherboard and memory configuration support still need checking."
        ));
      }
      checks.push(resultCheck("cooling", "unknown", "CPU cooler compatibility and thermal capacity are not assessed by the available catalogue."));
    } else {
      if (category !== "desktop") {
        checks.push(resultCheck(
          "device",
          "unknown",
          category === "mac"
            ? "A discrete GPU replacement is not assumed for Macs; Apple Silicon graphics are not treated as an upgrade socket."
            : "GPU replacement is not assumed for laptops or handhelds; check the device maker's service documentation."
        ));
      } else {
        checks.push(resultCheck(
          "device",
          "unknown",
          "A desktop GPU still needs physical clearance, interface, cabling, and board compatibility checks."
        ));
      }
      requiredPower = fieldValue(selectedCandidate, "recommendedSystemPowerW");
      powerSupply = configuration.powerSupplyW;
      if (!isNumber(requiredPower) || !isNumber(powerSupply)) {
        checks.push(resultCheck("power", "unknown", "Candidate recommended system power or user-entered PSU rating is missing."));
      } else if (powerSupply < requiredPower) {
        checks.push(resultCheck(
          "power",
          "concern",
          "The candidate lists " + requiredPower + " W recommended system power; the user-entered PSU rating is " + powerSupply + " W. This comparison alone does not determine PSU suitability."
        ));
      } else {
        checks.push(resultCheck(
          "power",
          "unknown",
          "The candidate lists " + requiredPower + " W recommended system power and the user-entered PSU rating is " + powerSupply + " W; rating, quality, cabling, and system load still need checking."
        ));
      }
      checks.push(resultCheck("cooling", "unknown", "Cooling needs depend on the device, case, and workload and are not confirmed by these catalogue values."));
    }
    return {
      checks: checks,
      note: "No check in this preview is a compatibility guarantee."
    };
  }

  function nextStepsFor(input, hasSelectedGames, hasBelow, hasUnknown, selectedCandidates, shortfalls) {
    var steps = [];
    var observed = input.observedPerformance || {};
    var hasReportedProblem = !!(input.objectives && input.objectives.currentProblems) ||
      observed.fps !== undefined && observed.fps !== null ||
      observed.gpuUtilizationPercent !== undefined && observed.gpuUtilizationPercent !== null ||
      observed.memoryUsageGB !== undefined && observed.memoryUsageGB !== null;
    if (!hasSelectedGames) {
      steps.push("Choose a catalogue game or enter manual minimum/recommended requirements to assess a specific documented threshold.");
    }
    if (hasReportedProblem) {
      steps.push("Treat symptoms and measurements as user-reported context. Before buying hardware, repeat measurements consistently and check temperatures, power limits, drivers, settings, background tasks, and available storage.");
    }
    if (hasBelow) {
      steps.push("Check whether a supported configuration change, freed storage, or a verified device-compatible upgrade addresses the specific shortfall; a below-requirement result alone does not justify a purchase.");
    }
    if (hasUnknown) {
      steps.push("Gather the missing system or requirement information, or confirm it with the game publisher or device manufacturer. Unknown results are not passing results.");
    }
    if (selectedCandidates.length && !shortfalls.length) {
      steps.push("Candidate specification comparisons do not establish that an upgrade is needed or faster. Compare against a documented requirement before considering a purchase.");
    }
    if (!steps.length) {
      steps.push("No selected requirement shortfall is demonstrated. Keep the current configuration unless a specific, measurable need is established.");
    }
    return steps;
  }
  function assess(projection, input, compatibilityApi, hardwareApi) {
    var validationError;

    var gameIds;
    var gameAssessments = [];
    var shortfalls = [];
    var candidateImpactShortfalls = [];
    var recommendations = [];
    var candidateResults = [];
    var minStatuses = [];
    var hasBelow = false;
    var hasUnknown = false;
    var index;
    var rowIndex;
    var gameAssessment;
    var row;
    var candidate;
    var comparison;
    var budget;
    var totalCost = 0;
    var hasUnknownPrice = false;
    var unknownPriceCount = 0;
    var selectedCandidates = input && input.proposedUpgrades || [];
    var objectives = input && input.objectives || {};
    var currentProblems = objectives.currentProblems || "";
    var candidateHardware;
    var currentHardware;
    var observed = input && input.observedPerformance || {};
    var hasSelectedGames;

    if (projection === null || projection === undefined) projection = emptyProjection();
    validationError = validateInput(projection, input, compatibilityApi, hardwareApi);
    if (validationError) return { valid: false, error: validationError };
    gameIds = objectives.gameIds || [];
    hasSelectedGames = gameIds.length > 0;
    for (index = 0; index < gameIds.length; index += 1) {
      gameAssessment = compatibilityApi.assessGame(
        projection,
        gameIds[index],
        input.configuration.compatibility
      );
      if (!gameAssessment.valid) {
        gameAssessments.push({
          gameId: gameIds[index],
          valid: false,
          error: gameAssessment.error
        });
        hasUnknown = true;
        continue;
      }
      gameAssessments.push(gameAssessment);
      if (!gameAssessment.minimum || !gameAssessment.minimum.exists) {
        hasUnknown = true;
        continue;
      }
      for (rowIndex = 0; rowIndex < gameAssessment.minimum.rows.length; rowIndex += 1) {
        row = gameAssessment.minimum.rows[rowIndex];
        if (row.status === compatibilityApi.states.BELOW) {
          hasBelow = true;
          shortfalls.push({
            gameId: gameAssessment.game.id,
            gameName: gameAssessment.game.name,
            key: row.key,
            label: row.label,
            tier: "minimum",
            status: row.status,
            requirement: row.requirement,
            explanation: row.explanation,
            sources: row.sources || []
          });
          addCandidateImpactShortfall(candidateImpactShortfalls, shortfalls[shortfalls.length - 1]);
          recommendations.push(recommendationFor(row, gameAssessment.game.name));
        } else if (row.status === compatibilityApi.states.UNKNOWN ||
            row.status === compatibilityApi.states.INCOMPARABLE) {
          hasUnknown = true;
        }
      }
      if (gameAssessment.platformAssessment.status === compatibilityApi.states.BELOW) {
        hasBelow = true;
        shortfalls.push({
          gameId: gameAssessment.game.id,
          gameName: gameAssessment.game.name,
          key: "platformSupport",
          label: "Platform support",
          tier: "minimum",
          status: "below",
          requirement: gameAssessment.platformAssessment.requirement,
          explanation: gameAssessment.platformAssessment.explanation,
          sources: gameAssessment.platformAssessment.sources || []
        });
        addCandidateImpactShortfall(candidateImpactShortfalls, shortfalls[shortfalls.length - 1]);
        recommendations.push(recommendationFor({
          key: "platformSupport",
          label: "Platform support",
          explanation: gameAssessment.platformAssessment.explanation,
          sources: gameAssessment.platformAssessment.sources || []
        }, gameAssessment.game.name));
      } else if (gameAssessment.platformAssessment.status === compatibilityApi.states.UNKNOWN ||
          gameAssessment.platformAssessment.status === compatibilityApi.states.INCOMPARABLE) {
        hasUnknown = true;
      }
    }

    if (input.manualRequirements !== undefined && input.manualRequirements !== null) {
      gameAssessment = compatibilityApi.assessManualGame(
        input.manualRequirements,
        input.configuration.compatibility,
        projection
      );
      if (!gameAssessment.valid) return { valid: false, error: gameAssessment.error };
      gameAssessments.push(gameAssessment);
      hasSelectedGames = true;
      if (!gameAssessment.minimum || !gameAssessment.minimum.exists) {
        hasUnknown = true;
      } else {
        for (rowIndex = 0; rowIndex < gameAssessment.minimum.rows.length; rowIndex += 1) {
          row = gameAssessment.minimum.rows[rowIndex];
          if (row.status === compatibilityApi.states.BELOW) {
            hasBelow = true;
            shortfalls.push({
              gameId: gameAssessment.game.id,
              gameName: gameAssessment.game.name,
              key: row.key,
              label: row.label,
              tier: "minimum",
              status: row.status,
              requirement: row.requirement,
              explanation: row.explanation,
              sources: row.sources || [],
              provenance: "user-provided; independently unverified"
            });
            addCandidateImpactShortfall(candidateImpactShortfalls, shortfalls[shortfalls.length - 1]);
            recommendations.push(recommendationFor(row, gameAssessment.game.name));
          } else if (row.status === compatibilityApi.states.UNKNOWN ||
              row.status === compatibilityApi.states.INCOMPARABLE) {
            hasUnknown = true;
          }
        }
        if (gameAssessment.platformAssessment.status === compatibilityApi.states.BELOW) {
          hasBelow = true;
          shortfalls.push({
            gameId: gameAssessment.game.id,
            gameName: gameAssessment.game.name,
            key: "platformSupport",
            label: "Platform support",
            tier: "minimum",
            status: "below",
            requirement: gameAssessment.platformAssessment.requirement,
            explanation: gameAssessment.platformAssessment.explanation,
            sources: [],
            provenance: "user-provided; independently unverified"
          });
          addCandidateImpactShortfall(candidateImpactShortfalls, shortfalls[shortfalls.length - 1]);
          recommendations.push(recommendationFor({
            key: "platformSupport",
            label: "Platform support",
            explanation: gameAssessment.platformAssessment.explanation,
            sources: []
          }, gameAssessment.game.name));
        } else if (gameAssessment.platformAssessment.status === compatibilityApi.states.UNKNOWN ||
            gameAssessment.platformAssessment.status === compatibilityApi.states.INCOMPARABLE) {
          hasUnknown = true;
        }
      }
    }
    for (index = 0; index < gameAssessments.length; index += 1) {
      gameAssessment = gameAssessments[index];
      if (!gameAssessment || !gameAssessment.valid || !gameAssessment.recommended ||
          !gameAssessment.recommended.exists) continue;
      for (rowIndex = 0; rowIndex < gameAssessment.recommended.rows.length; rowIndex += 1) {
        row = gameAssessment.recommended.rows[rowIndex];
        if (row.status === compatibilityApi.states.BELOW) {
          addCandidateImpactShortfall(candidateImpactShortfalls, {
            gameId: gameAssessment.game.id,
            gameName: gameAssessment.game.name,
            key: row.key,
            label: row.label,
            tier: "recommended",
            status: row.status,
            requirement: row.requirement,
            explanation: row.explanation,
            sources: row.sources || [],
            provenance: gameAssessment.mode === "manual" ? "user-provided; independently unverified" : null
          });
        }
      }
    }
    for (index = 0; index < selectedCandidates.length; index += 1) {
      candidate = selectedCandidates[index];
      candidateHardware = proposedComponent(projection, candidate, hardwareApi);
      currentHardware = currentComponent(projection, input.configuration, candidate.family, hardwareApi);
      comparison = currentHardware
        ? hardwareApi.compareComponents(currentHardware, candidateHardware)
        : { valid: false, error: "Enter or select a current " + candidate.family.toUpperCase() + " to compare specifications.", rows: [] };
      candidateResults.push({
        family: candidate.family,
        candidateId: candidate.candidateId || null,
        name: candidateHardware ? candidateHardware.name : "Manual candidate",
        provenance: candidate.candidateId ? "catalogue" : "user-provided; independently unverified",
        price: candidate.price === undefined ? null : candidate.price,
        comparison: comparison,
        impacts: impactForCandidate(projection, input, candidate, candidateHardware, gameAssessments, candidateImpactShortfalls, compatibilityApi),
        compatibility: candidateCompatibility(projection, input.configuration, candidate, hardwareApi)
      });
      if (candidate.price === undefined || candidate.price === null) {
        hasUnknownPrice = true;
        unknownPriceCount += 1;
      } else {
        totalCost += candidate.price;
      }
    }
    budget = input.budget || {};
    if (selectedCandidates.length && hasUnknownPrice) totalCost = null;
    return {
      valid: true,
      mode: projection.mode,
      outcome: hasBelow
        ? "documented-shortfall"
        : !hasSelectedGames || hasUnknown ? "insufficient-evidence" : "no-demonstrated-need",
      summary: !hasSelectedGames
        ? "Select one or more target games to assess documented requirements. Preferences alone do not establish a hardware limitation."
        : hasBelow
          ? "One or more selected minimum requirements or platform checks are below the recorded requirement. This does not establish that a hardware purchase is necessary."
          : hasUnknown
            ? "The available evidence is incomplete. Unknown or incomparable results are not treated as passing."
            : "No selected minimum requirement shortfall is demonstrated by the available evidence. This does not guarantee playability or rule out a user-experienced problem.",
      assessments: gameAssessments,
      shortfalls: shortfalls,
      recommendations: recommendations,
      nextSteps: nextStepsFor(input, hasSelectedGames, hasBelow, hasUnknown, selectedCandidates, shortfalls),
      objectives: {
        gamingPerformance: objectives.gamingPerformance === true,
        visualQuality: objectives.visualQuality === true,
        higherResolution: objectives.higherResolution === true,
        multitasking: objectives.multitasking === true,
        storageCapacity: objectives.storageCapacity === true,
        powerEfficiency: objectives.powerEfficiency === true,
        platformLongevity: objectives.platformLongevity === true
      },
      userReported: {
        currentProblems: currentProblems,
        observedPerformance: {
          fps: observed.fps === undefined ? null : observed.fps,
          gpuUtilizationPercent: observed.gpuUtilizationPercent === undefined ? null : observed.gpuUtilizationPercent,
          memoryUsageGB: observed.memoryUsageGB === undefined ? null : observed.memoryUsageGB
        },
        provenance: "user-reported; not independently verified"
      },
      candidates: candidateResults,
      costSummary: {
        currency: budget.currency || "AUD",
        budget: budget.amount === undefined ? null : budget.amount,
        estimatedTotal: totalCost,
        remainingBudget: budget.amount === undefined || totalCost === null
          ? null
          : budget.amount - totalCost,
        unknownPriceCount: unknownPriceCount,
        explanation: totalCost === null
          ? "At least one selected candidate has an unknown price; the total and remaining budget are not calculated."
          : "Prices are entered by the user. No live retail price or availability is retrieved."
      },
      compatibilityNotes: [
        "A matching CPU socket does not establish motherboard or BIOS support.",
        "Laptop, handheld, and Mac component replacement is not assumed.",
        "RAM and storage are not upgradeable on every device; no memory or storage catalogue is available here.",
        "Cooling, physical fit, and full-system power suitability require device-specific checks."
      ],
      disclaimer: "Component specifications are not gaming benchmarks. No FPS prediction, bottleneck score, performance-per-dollar ranking, or guaranteed purchasing recommendation is produced."
    };
  }

  var api = {
    validateInput: validateInput,
    assess: assess
  };
  global.NeonCoreUpgradeAdvisor = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
}(typeof window !== "undefined" ? window : this));
