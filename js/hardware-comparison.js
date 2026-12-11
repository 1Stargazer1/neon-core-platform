(function (global) {
  "use strict";

  var APPROVED_LICENSES = ["open-license", "permission-granted", "public-domain"];
  var CPU_ROWS = [
    { key: "manufacturer", label: "Manufacturer", unit: null, type: "text", explanation: "A manufacturer name identifies the reported product and does not establish performance." },
    { key: "model", label: "Model", unit: null, type: "text", explanation: "Model names are identifying information, not performance evidence." },
    { key: "formFactor", label: "Hardware category", unit: null, type: "category", explanation: "A desktop, laptop, or not-stated label is shown only when supported by the recorded variant; it does not establish interchangeable performance." },
    { key: "architecture", label: "Architecture", path: "architecture", unit: null, type: "text", explanation: "Architecture names identify designs; they are not a cross-vendor performance scale." },
    { key: "physicalCores", label: "Physical cores", path: "physicalCores", unit: "cores", type: "number", explanation: "More cores can help software that parallelizes work; the count alone does not predict game performance." },
    { key: "performanceCores", label: "Performance cores", path: "performanceCores", unit: "cores", type: "vendor-architecture-count", explanation: "Performance-core counts describe a CPU design, not measured application performance." },
    { key: "efficiencyCores", label: "Efficiency cores", path: "efficiencyCores", unit: "cores", type: "vendor-architecture-count", explanation: "Efficiency-core counts describe a CPU design and are not interchangeable with performance cores." },
    { key: "cacheMB", label: "Other cache capacity", path: "cacheMB", unit: "MB", type: "cache-capacity", explanation: "Compared only when both entries state the same cache level and aggregation scope; per-core and aggregate capacities are not equated." },
    { key: "cacheLevel", label: "Cache level", path: "cacheLevel", unit: null, type: "text", explanation: "Cache level must be stated; unlike levels are not combined into one capacity." },
    { key: "cacheScope", label: "Cache capacity scope", path: "cacheScope", unit: null, type: "text", explanation: "Per-core and aggregate capacities are distinct measurements; an unstated scope cannot establish comparability." },
    { key: "threads", label: "Threads", path: "threads", unit: "threads", type: "number", explanation: "Threads can help concurrent workloads, but scheduling and software support affect results." },
    { key: "baseClockMHz", label: "Base frequency", path: "baseClockMHz", unit: "MHz", type: "number", explanation: "A higher listed frequency does not by itself establish better performance." },
    { key: "boostClockMHz", label: "Maximum boost frequency", path: "boostClockMHz", unit: "MHz", type: "number", explanation: "Maximum boost depends on workload, temperature, power limits, and platform configuration." },
    { key: "l2CacheMB", label: "L2 cache", path: "l2CacheMB", unit: "MB", type: "cache-capacity", explanation: "Only matching cache-capacity scope can be compared; larger cache does not guarantee a gaming benefit." },
    { key: "l3CacheMB", label: "L3 cache", path: "l3CacheMB", unit: "MB", type: "cache-capacity", explanation: "Only matching cache-capacity scope can be compared; cache size is not a universal performance score." },
    { key: "socket", label: "Socket", path: "socket", unit: null, type: "text", explanation: "A socket label alone does not confirm motherboard or BIOS compatibility." },
    { key: "memoryTypes", label: "Supported memory types", path: "memoryTypes", unit: null, type: "list", explanation: "Memory generation and motherboard support constrain upgrade options; check the board specification." },
    { key: "maximumMemoryGB", label: "Maximum memory capacity", path: "maximumMemoryGB", unit: "GB", type: "number", explanation: "Capacity limits matter for memory-heavy workloads and multitasking, but are not a performance result." },
    { key: "integratedGraphics", label: "Integrated graphics availability", path: "integratedGraphics", unit: null, type: "text", explanation: "Integrated graphics availability is shown only when explicitly stated." }
  ];
  var GPU_ROWS = [
    { key: "manufacturer", label: "Manufacturer", unit: null, type: "text", explanation: "A manufacturer name identifies the reported product and does not establish performance." },
    { key: "model", label: "Model", unit: null, type: "text", explanation: "Model names are identifying information, not performance evidence." },
    { key: "formFactor", label: "Hardware category", unit: null, type: "category", explanation: "Laptop power and cooling limits vary by system; desktop and laptop models are not performance-equivalent." },
    { key: "gpuType", label: "GPU type", path: "gpuType", unit: null, type: "text", explanation: "Dedicated and integrated graphics use different system designs and memory arrangements." },
    { key: "architecture", label: "Architecture", path: "architecture", unit: null, type: "text", explanation: "Architecture names identify designs; they are not a cross-vendor performance scale." },
    { key: "memoryCapacityGB", label: "Dedicated graphics memory capacity", path: "memoryCapacityGB", unit: "GB", type: "number", explanation: "Dedicated graphics memory is shown separately from shared system memory and does not by itself indicate speed." },
    { key: "sharedMemoryGB", label: "Shared system memory", path: "sharedMemoryGB", unit: "GB", type: "number", explanation: "Shared system memory is distinct from dedicated VRAM and is never substituted for it." },
    { key: "memoryType", label: "Graphics memory type", path: "memoryType", unit: null, type: "text", explanation: "Memory types have different characteristics and cannot be ranked by name alone." },
    { key: "memoryBusWidthBits", label: "Memory bus width", path: "memoryBusWidthBits", unit: "bits", type: "number", explanation: "Bus width alone is not memory bandwidth or a performance measure." },
    { key: "memoryDataRateGbpsPerPin", label: "Memory data rate", path: "memoryDataRateGbpsPerPin", unit: "Gbps/pin", type: "number", explanation: "The recorded per-pin rate is used with bus width to calculate theoretical bandwidth, not game performance." },
    { key: "memoryBandwidthGBs", label: "Theoretical memory bandwidth", path: "memoryBandwidthGBs", unit: "GB/s", type: "number", explanation: "Calculated as data rate × bus width ÷ 8; theoretical peak bandwidth is not measured workload performance." },
    { key: "baseClockMHz", label: "Base frequency", path: "baseClockMHz", unit: "MHz", type: "number", explanation: "A higher listed frequency does not by itself establish better performance." },
    { key: "boostClockMHz", label: "Maximum boost frequency", path: "boostClockMHz", unit: "MHz", type: "number", explanation: "Maximum boost depends on workload, temperature, power limits, and platform configuration." },
    { key: "boardPowerW", label: "Board power rating", path: "boardPowerW", unit: "W", type: "number", explanation: "A rated power value informs power and cooling planning; it is not a measurement of every workload." },
    { key: "recommendedSystemPowerW", label: "Recommended system power", path: "recommendedSystemPowerW", unit: "W", type: "number", explanation: "This is a manufacturer system recommendation, not the GPU's measured power draw." },
    { key: "computeUnits", label: "Architecture-specific compute units", path: "computeUnitCount", unit: null, type: "architecture-count", explanation: "CUDA cores, Compute Units, and other architecture-specific counts are not universal performance measures." },
    { key: "graphicsApis", label: "Supported graphics APIs", path: "graphicsApis", unit: null, type: "list", explanation: "API support is shown only when explicitly stated; it is not inferred from model names." },
    { key: "supportedFeatures", label: "Supported graphics features", path: "supportedFeatures", unit: null, type: "list", explanation: "Feature support is shown only when explicitly recorded and sourced; it is not inferred from a product name." }
  ];

  function isArray(value) {
    return Object.prototype.toString.call(value) === "[object Array]";
  }

  function isObject(value) {
    return value !== null && typeof value === "object" && !isArray(value);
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

  function getValue(object, path) {
    var parts = path.split(".");
    var current = object;
    var index;
    for (index = 0; index < parts.length; index += 1) {
      if (!isObject(current) || !Object.prototype.hasOwnProperty.call(current, parts[index])) return null;
      current = current[parts[index]];
    }
    return current === undefined ? null : current;
  }

  function makeSourceMap(sources) {
    var result = {};
    var index;
    for (index = 0; isArray(sources) && index < sources.length; index += 1) {
      if (isObject(sources[index]) && typeof sources[index].id === "string") {
        result["$" + sources[index].id] = sources[index];
      }
    }
    return result;
  }

  function sourceCovers(source, scope) {
    var index;
    var cover;
    if (!isArray(source.covers)) return false;
    for (index = 0; index < source.covers.length; index += 1) {
      cover = source.covers[index];
      if (cover === scope || (scope.indexOf("specifications.") === 0 && cover === "specifications")) return true;
      if (cover === scope) return true;
    }
    return false;
  }

  function fieldProvenance(sourceIds, sourceMap, scope, mode) {
    var ids = unique(sourceIds);
    var sources = [];
    var allCleared = ids.length > 0;
    var index;
    var source;
    for (index = 0; index < ids.length; index += 1) {
      source = sourceMap["$" + ids[index]];
      if (!source || !sourceCovers(source, scope)) {
        allCleared = false;
        continue;
      }
      sources.push({
        id: source.id,
        url: source.url,
        verifiedAt: source.verifiedAt,
        licenseStatus: source.licenseStatus,
        publicationStatus: source.publicationStatus
      });
      if (source.publicationStatus !== "cleared" || !includes(APPROVED_LICENSES, source.licenseStatus)) {
        allCleared = false;
      }
    }
    if (!sources.length) allCleared = false;
    if (mode === "public" && !allCleared) {
      return { status: "not-cleared", sourceIds: [], sources: [] };
    }
    return {
      status: allCleared ? "cleared" : "not-cleared",
      sourceIds: ids,
      sources: sources
    };
  }

  function makeField(value, unit, sourceIds, sourceMap, scope, mode) {
    var provenance = fieldProvenance(sourceIds, sourceMap, scope, mode);
    var outputValue = value === undefined ? null : value;
    if (mode === "public" && provenance.status !== "cleared") outputValue = null;
    return {
      value: outputValue,
      unit: unit,
      publicationStatus: provenance.status,
      sourceIds: provenance.sourceIds,
      sources: provenance.sources
    };
  }

  function makeUnavailableField(reason) {
    return {
      value: null,
      unit: null,
      publicationStatus: "not-recorded",
      sourceIds: [],
      sources: [],
      reason: reason
    };
  }

  function manualText(value, label) {
    if (value === undefined || value === null || value === "") return { valid: true, value: null };
    if (typeof value !== "string") return { valid: false, error: label + " must be text." };
    value = value.replace(/^\s+|\s+$/g, "");
    if (value.length > 160) return { valid: false, error: label + " must be 160 characters or fewer." };
    return { valid: true, value: value || null };
  }

  function manualNumber(value, label, integer) {
    if (value === undefined || value === null || value === "") return { valid: true, value: null };
    if (typeof value === "string") {
      value = value.replace(/^\s+|\s+$/g, "");
      if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return { valid: false, error: label + " must be a non-negative number." };
      value = Number(value);
    }
    if (typeof value !== "number" || !isFinite(value) || value < 0 || (integer && Math.floor(value) !== value)) {
      return { valid: false, error: label + " must be a non-negative " + (integer ? "whole number." : "number.") };
    }
    return { valid: true, value: value };
  }

  function manualList(value, label) {
    var values;
    var output = [];
    var index;
    var item;
    if (value === undefined || value === null || value === "") return { valid: true, value: null };
    values = isArray(value) ? value : String(value).split(/[\r\n,]+/);
    for (index = 0; index < values.length; index += 1) {
      if (typeof values[index] !== "string") return { valid: false, error: label + " entries must be text." };
      item = values[index].replace(/^\s+|\s+$/g, "");
      if (item && !includes(output, item)) output.push(item);
    }
    if (output.length > 32 || output.join("").length > 1600) return { valid: false, error: label + " is too long." };
    output.sort();
    return { valid: true, value: output.length ? output : null };
  }

  function manualField(value, unit, reason) {
    if (value === null || value === undefined) {
      return makeUnavailableField(reason || "No user-provided value is available for this field.");
    }
    return { value: value, unit: unit, publicationStatus: "user-provided", sourceIds: [], sources: [], reason: "User-provided; independently unverified." };
  }

  function convertManualNumber(value, field, units) {
    if (value === null) return null;
    if ((field === "baseClockMHz" || field === "boostClockMHz") && units.frequency === "GHz") return value * 1000;
    if ((field === "l2CacheMB" || field === "l3CacheMB" || field === "cacheMB") && units.cache === "GB") return value * 1000;
    if ((field === "maximumMemoryGB" || field === "memoryCapacityGB" || field === "sharedMemoryGB") && units.memory === "MB") return value / 1000;
    if (field === "memoryBandwidthGBs" && units.bandwidth === "TB/s") return value * 1000;
    return value;
  }

  function createManualComponent(family, values) {
    var input = isObject(values) ? values : {};
    var units = isObject(input.units) ? input.units : {};
    var fields = {};
    var textKeys;
    var numberRules;
    var listKeys;
    var index;
    var parsed;
    var value;
    var key;
    var fieldUnit;
    var formFactors;
    var powerName;
    var powerValue;
    var componentName;
    var defaultKeys;
    var defaultUnits;
    if (family !== "cpu" && family !== "gpu") return { valid: false, error: "Choose CPU or GPU for manual specifications." };
    if (!isObject(values)) return { valid: false, error: "Manual specifications must be an object." };
    if (!includes([undefined, "MHz", "GHz"], units.frequency) || !includes([undefined, "MB", "GB"], units.cache) ||
        !includes([undefined, "GB", "MB"], units.memory) || !includes([undefined, "GB/s", "TB/s"], units.bandwidth)) {
      return { valid: false, error: "A manual measurement unit is not supported." };
    }
    textKeys = family === "cpu"
      ? ["manufacturer", "model", "architecture", "cacheLevel", "cacheScope", "socket", "integratedGraphics", "formFactor", "powerDefinition"]
      : ["manufacturer", "model", "architecture", "formFactor", "gpuType", "memoryType", "computeUnitLabel"];
    numberRules = family === "cpu"
      ? { physicalCores: true, performanceCores: true, efficiencyCores: true, threads: true, baseClockMHz: false, boostClockMHz: false, l2CacheMB: false, l3CacheMB: false, cacheMB: false, maximumMemoryGB: false, powerValueW: false }
      : { memoryCapacityGB: false, sharedMemoryGB: false, memoryBusWidthBits: true, memoryBandwidthGBs: false, baseClockMHz: false, boostClockMHz: false, boardPowerW: false, recommendedSystemPowerW: false, computeUnitCount: true };
    listKeys = family === "cpu" ? ["memoryTypes"] : ["graphicsApis", "supportedFeatures"];
    for (index = 0; index < textKeys.length; index += 1) {
      key = textKeys[index];
      parsed = manualText(input[key], key);
      if (!parsed.valid) return parsed;
      value = parsed.value;
      if (key === "formFactor" && value !== null) {
        formFactors = family === "cpu" ? ["desktop", "laptop", "other", "not-stated"] : ["desktop", "laptop", "integrated", "other", "not-stated"];
        if (!includes(formFactors, value)) return { valid: false, error: "Hardware category is not supported." };
      }
      if (key === "gpuType" && value !== null && !includes(["dedicated", "integrated", "other", "unknown"], value)) {
        return { valid: false, error: "Graphics hardware type is not supported." };
      }
      if (key === "integratedGraphics" && value !== null && !includes(["yes", "no"], value.toLowerCase())) {
        return { valid: false, error: "Integrated graphics must be yes or no when specified." };
      }
      if (key === "cacheScope" && value !== null) {
        value = value.toLowerCase();
        if (!includes(["aggregate", "per-core", "not stated"], value)) {
          return { valid: false, error: "Cache capacity scope must be aggregate, per-core, or not stated." };
        }
      }
      fields[key] = manualField(key === "integratedGraphics" && value !== null ? value.toLowerCase() : value, null);
    }
    for (key in numberRules) {
      if (!Object.prototype.hasOwnProperty.call(numberRules, key)) continue;
      parsed = manualNumber(input[key], key, numberRules[key]);
      if (!parsed.valid) return parsed;
      value = convertManualNumber(parsed.value, key, units);
      fieldUnit = key === "physicalCores" || key === "performanceCores" || key === "efficiencyCores" ? "cores"
        : key === "threads" ? "threads"
          : key === "baseClockMHz" || key === "boostClockMHz" ? "MHz"
            : key === "l2CacheMB" || key === "l3CacheMB" || key === "cacheMB" ? "MB"
              : key === "maximumMemoryGB" || key === "memoryCapacityGB" || key === "sharedMemoryGB" ? "GB"
                : key === "memoryBusWidthBits" ? "bits"
                  : key === "memoryBandwidthGBs" ? "GB/s"
                    : key === "computeUnitCount" ? null
                      : key === "powerValueW" || key === "boardPowerW" || key === "recommendedSystemPowerW" ? "W" : null;
      if (key === "computeUnitCount" && value !== null) {
        var computeLabel = fields.computeUnitLabel ? fields.computeUnitLabel.value : null;
        value = { count: value, label: computeLabel || "user-reported units" };
      }
      fields[key] = manualField(value, fieldUnit);
    }
    for (index = 0; index < listKeys.length; index += 1) {
      key = listKeys[index];
      parsed = manualList(input[key], key);
      if (!parsed.valid) return parsed;
      fields[key] = manualField(parsed.value, null);
    }
    if (family === "cpu") {
      defaultKeys = ["physicalCores", "performanceCores", "efficiencyCores", "threads", "baseClockMHz", "boostClockMHz", "l2CacheMB", "l3CacheMB", "cacheMB", "maximumMemoryGB"];
      defaultUnits = { physicalCores: "cores", performanceCores: "cores", efficiencyCores: "cores", threads: "threads", baseClockMHz: "MHz", boostClockMHz: "MHz", l2CacheMB: "MB", l3CacheMB: "MB", cacheMB: "MB", maximumMemoryGB: "GB" };
      for (index = 0; index < defaultKeys.length; index += 1) {
        key = defaultKeys[index];
        if (!fields[key]) fields[key] = manualField(null, defaultUnits[key]);
      }
      fields.memoryTypes = fields.memoryTypes || manualField(null, null);
      fields.integratedGraphics = fields.integratedGraphics || manualField(null, null);
      fields.socket = fields.socket || manualField(null, null);
    } else {
      defaultKeys = ["memoryCapacityGB", "sharedMemoryGB", "memoryBusWidthBits", "memoryBandwidthGBs", "baseClockMHz", "boostClockMHz", "boardPowerW", "recommendedSystemPowerW"];
      defaultUnits = { memoryCapacityGB: "GB", sharedMemoryGB: "GB", memoryBusWidthBits: "bits", memoryBandwidthGBs: "GB/s", baseClockMHz: "MHz", boostClockMHz: "MHz", boardPowerW: "W", recommendedSystemPowerW: "W" };
      for (index = 0; index < defaultKeys.length; index += 1) {
        key = defaultKeys[index];
        if (!fields[key]) fields[key] = manualField(null, defaultUnits[key]);
      }
      fields.gpuType = fields.gpuType || manualField(null, null);
      fields.memoryType = fields.memoryType || manualField(null, null);
      fields.computeUnits = fields.computeUnitCount || manualField(null, null);
      fields.graphicsApis = fields.graphicsApis || manualField(null, null);
      fields.supportedFeatures = fields.supportedFeatures || manualField(null, null);
    }
    parsed = manualText(input.manufacturer, "manufacturer");
    if (!parsed.valid) return parsed;
    fields.manufacturer = manualField(parsed.value, null);
    parsed = manualText(input.model, "model");
    if (!parsed.valid) return parsed;
    fields.model = manualField(parsed.value, null);
    fields.architecture = fields.architecture || manualField(null, null);
    fields.formFactor = fields.formFactor || manualField(null, null);
    powerName = family === "cpu" && fields.powerDefinition ? fields.powerDefinition.value : null;
    powerValue = family === "cpu" && fields.powerValueW ? fields.powerValueW.value : null;
    if (family === "cpu" && powerValue !== null && !powerName) return { valid: false, error: "Name the CPU power measurement before entering its watt value." };
    componentName = parsed.value || (family === "cpu" ? "Manual CPU" : "Manual GPU");
    return {
      valid: true,
      component: {
        id: null,
        family: family,
        mode: "development",
        origin: "user-provided",
        name: componentName,
        formFactor: fields.formFactor.value,
        fields: fields,
        _powerRatings: family === "cpu" && powerName ? [{ name: powerName, field: fields.powerValueW }] : []
      }
    };
  }
  function classifyCpu(record) {
    var variant = typeof record.variant === "string" ? record.variant.toLowerCase() : "";
    if (variant.indexOf("laptop") !== -1) return "laptop";
    if (variant.indexOf("desktop") !== -1) return "desktop";
    return "not-stated";
  }

  function classifyGpu(record) {
    var specifications = record.specifications;
    var variant = typeof record.variant === "string" ? record.variant.toLowerCase() : "";
    if (specifications.gpuType === "integrated") return "integrated";
    if (variant.indexOf("laptop") !== -1) return "laptop";
    if (variant.indexOf("desktop") !== -1 || variant.indexOf("founders edition") !== -1 ||
        variant.indexOf("reference specification") !== -1) return "desktop";
    return "not-stated";
  }

  function projectComponent(record, family, sourceMap, mode) {
    var specifications = record.specifications;
    var sourceIds = isArray(specifications.sourceIds) ? specifications.sourceIds : [];
    var identitySourceIds = isArray(record.sourceIds) ? record.sourceIds : [];
    var fields = {};
    var fieldDefinitions = family === "cpu" ? CPU_ROWS : GPU_ROWS;
    var index;
    var definition;
    var value;
    var formFactor;
    var formFactorSources;
    var component;

    fields.name = makeField(record.name, null, identitySourceIds, sourceMap, "identity", mode);
    fields.model = makeField(record.model, null, identitySourceIds, sourceMap, "identity", mode);
    fields.manufacturer = makeField(record.manufacturer, null, identitySourceIds, sourceMap, "identity", mode);
    fields.variant = makeField(record.variant, null, identitySourceIds, sourceMap, "identity", mode);

    for (index = 0; index < fieldDefinitions.length; index += 1) {
      definition = fieldDefinitions[index];
      if (definition.key === "formFactor" || definition.key === "manufacturer" || definition.key === "model" ||
          definition.key === "integratedGraphics") continue;
      if (definition.key === "memoryBandwidthGBs") continue;
      if (definition.key === "computeUnits") {
        value = specifications.computeUnitCount === null || specifications.computeUnitCount === undefined
          ? null
          : { count: specifications.computeUnitCount, label: specifications.computeUnitLabel || "unit" };
        fields[definition.key] = makeField(value, null, sourceIds, sourceMap, "specifications.computeUnitCount", mode);
        continue;
      }
      if (definition.key === "supportedFeatures") {
        fields[definition.key] = makeUnavailableField("Supported features are not recorded in the current GPU schema.");
        continue;
      }
      if (definition.key === "cacheMB" || definition.key === "cacheLevel" || definition.key === "cacheScope") {
        fields[definition.key] = makeUnavailableField("A general cache level, capacity, and per-core/aggregate scope are not recorded in the current CPU schema.");
        continue;
      }
      if (definition.key === "sharedMemoryGB") {
        fields[definition.key] = makeUnavailableField("Shared system memory is not recorded in the current GPU schema.");
        continue;
      }
      if (definition.key === "graphicsApis") {
        fields[definition.key] = makeUnavailableField("Graphics API support is not recorded in the current GPU schema.");
        continue;
      }
      fields[definition.key] = makeField(
        getValue(specifications, definition.path),
        definition.unit,
        sourceIds,
        sourceMap,
        "specifications." + definition.path,
        mode
      );
    }

    if (family === "cpu") {
      formFactor = classifyCpu(record);
      formFactorSources = identitySourceIds;
      fields.integratedGraphics = makeUnavailableField("Integrated graphics availability is not recorded in the current CPU schema.");
    } else {
      formFactor = classifyGpu(record);
      formFactorSources = formFactor === "integrated" ? sourceIds : identitySourceIds;
      fields.gpuType = makeField(
        specifications.gpuType,
        null,
        sourceIds,
        sourceMap,
        "specifications.gpuType",
        mode
      );
    }
    fields.formFactor = makeField(
      formFactor,
      null,
      formFactorSources,
      sourceMap,
      family === "cpu" || formFactor !== "integrated" ? "identity" : "specifications.gpuType",
      mode
    );

    if (family === "gpu") {
      var rate = fields.memoryDataRateGbpsPerPin;
      var bus = fields.memoryBusWidthBits;
      var bandwidth = rate.value === null || bus.value === null ? null : rate.value * bus.value / 8;
      var bandwidthSources = unique(rate.sourceIds.concat(bus.sourceIds));
      var bandwidthStatus = rate.publicationStatus === "cleared" && bus.publicationStatus === "cleared";
      fields.memoryBandwidthGBs = makeField(
        bandwidth,
        "GB/s",
        bandwidthSources,
        sourceMap,
        "specifications",
        mode
      );
      if (!bandwidthStatus) {
        fields.memoryBandwidthGBs.publicationStatus = "not-cleared";
        if (mode === "public") fields.memoryBandwidthGBs.value = null;
      }
    }

    component = {
      id: record.id,
      family: family,
      mode: mode,
      name: fields.name.value,
      formFactor: fields.formFactor.value,
      fields: fields
    };
    component._powerRatings = family === "cpu" ? makePowerFields(record, sourceMap, mode) : [];
    if (mode === "public") {
      var clearedPowerRatings = [];
      for (var fieldName in fields) {
        if (Object.prototype.hasOwnProperty.call(fields, fieldName) &&
            fields[fieldName].publicationStatus !== "cleared") {
          delete fields[fieldName];
        }
      }
      for (index = 0; index < component._powerRatings.length; index += 1) {
        if (component._powerRatings[index].field.publicationStatus === "cleared") {
          clearedPowerRatings.push(component._powerRatings[index]);
        }
      }
      component._powerRatings = clearedPowerRatings;
    }
    return component;
  }

  function projectCatalogues(catalogues, mode) {
    var errors = [];
    var sourceMap;
    var cpus = [];
    var gpus = [];
    var index;
    var record;

    if (mode !== "development" && mode !== "public") {
      return { valid: false, mode: mode, cpus: [], gpus: [], errors: ["mode must be development or public"] };
    }
    if (!isObject(catalogues) || !isObject(catalogues.cpus) || !isArray(catalogues.cpus.records) ||
        !isObject(catalogues.gpus) || !isArray(catalogues.gpus.records) ||
        !isObject(catalogues.sources) || !isArray(catalogues.sources.records)) {
      return { valid: false, mode: mode, cpus: [], gpus: [], errors: ["CPU, GPU, and source records are required"] };
    }
    sourceMap = makeSourceMap(catalogues.sources.records);
    for (index = 0; index < catalogues.cpus.records.length; index += 1) {
      record = catalogues.cpus.records[index];
      if (!isObject(record) || !isObject(record.specifications)) {
        errors.push("cpus.records[" + index + "] is invalid");
        continue;
      }
      var cpu = projectComponent(record, "cpu", sourceMap, mode);
      if (mode !== "public" || cpu.name !== null) cpus.push(cpu);
    }
    for (index = 0; index < catalogues.gpus.records.length; index += 1) {
      record = catalogues.gpus.records[index];
      if (!isObject(record) || !isObject(record.specifications)) {
        errors.push("gpus.records[" + index + "] is invalid");
        continue;
      }
      var gpu = projectComponent(record, "gpu", sourceMap, mode);
      if (mode !== "public" || gpu.name !== null) gpus.push(gpu);
    }
    return { valid: errors.length === 0, mode: mode, cpus: cpus, gpus: gpus, errors: errors };
  }

  function findComponent(projection, family, id) {
    var records;
    var index;
    if (!isObject(projection) || (family !== "cpu" && family !== "gpu") || typeof id !== "string") return null;
    records = family === "cpu" ? projection.cpus : projection.gpus;
    for (index = 0; isArray(records) && index < records.length; index += 1) {
      if (records[index].id === id) return records[index];
    }
    return null;
  }

  function convertComparableUnits(valueA, unitA, valueB, unitB) {
    var groups = [
      { units: ["MHz", "GHz"], factor: { MHz: 1, GHz: 1000 } },
      { units: ["GB", "MB"], factor: { GB: 1, MB: 0.001 } },
      { units: ["GB/s", "TB/s"], factor: { "GB/s": 1, "TB/s": 1000 } }
    ];
    var index;
    var group;
    if (typeof valueA !== "number" || typeof valueB !== "number") return null;
    for (index = 0; index < groups.length; index += 1) {
      group = groups[index];
      if (includes(group.units, unitA) && includes(group.units, unitB)) {
        return { a: valueA * group.factor[unitA], b: valueB * group.factor[unitB] };
      }
    }
    return null;
  }

  function compareFieldValues(fieldA, fieldB, mode, policy) {
    var valueA;
    var valueB;
    var absolute;
    var percentage;
    if ((fieldA && fieldA.publicationStatus === "not-recorded") ||
        (fieldB && fieldB.publicationStatus === "not-recorded")) {
      return { status: "missing", absolute: null, percentage: null, message: "This value is not recorded in the catalogue." };
    }
    if (mode === "public" &&
        ((!fieldA || fieldA.publicationStatus !== "cleared") ||
          (!fieldB || fieldB.publicationStatus !== "cleared"))) {
      return { status: "not-cleared", absolute: null, percentage: null, message: "Field is not cleared for publication." };
    }
    if (!fieldA || !fieldB || fieldA.value === null || fieldB.value === null) {
      return { status: "missing", absolute: null, percentage: null, message: "One or both values are not recorded." };
    }
    if (policy === "incomparable") {
      return { status: "incomparable", absolute: null, percentage: null, message: "Values are not directly comparable." };
    }
    valueA = fieldA.value;
    valueB = fieldB.value;
    if (fieldA.unit !== fieldB.unit) {
      var converted = convertComparableUnits(valueA, fieldA.unit, valueB, fieldB.unit);
      if (!converted) return { status: "incomparable", absolute: null, percentage: null, message: "Units differ; no calculation was made." };
      valueA = converted.a;
      valueB = converted.b;
    }
    if (typeof valueA === "number" && typeof valueB === "number") {
      if (!isFinite(valueA) || !isFinite(valueB) || valueA < 0 || valueB < 0) {
        return { status: "incomparable", absolute: null, percentage: null, message: "Values must be finite, non-negative numbers before comparison." };
      }
      absolute = valueB - valueA;
      if (!isFinite(absolute)) {
        return { status: "incomparable", absolute: null, percentage: null, message: "The absolute difference cannot be represented as a finite number." };
      }
      if (valueA === 0) {
        return {
          status: "available",
          absolute: absolute,
          percentage: null,
          message: "Percentage difference is undefined because Component A is zero."
        };
      }
      percentage = (absolute / valueA) * 100;
      if (!isFinite(percentage)) {
        return {
          status: "available",
          absolute: absolute,
          percentage: null,
          message: "The absolute difference is available, but the percentage difference cannot be represented as a finite number."
        };
      }
      return { status: "available", absolute: absolute, percentage: percentage, message: "Difference is Component B minus Component A; percentage is relative to A." };
    }
    return {
      status: "qualitative",
      absolute: null,
      percentage: null,
      message: sameValue(valueA, valueB) ? "Values match." : "Values differ; no numeric ranking is implied."
    };
  }

  function cacheLevel(component, key) {
    var field;
    var value;
    if (key === "l2CacheMB") return "l2";
    if (key === "l3CacheMB") return "l3";
    field = component.fields.cacheLevel;
    if (!field || typeof field.value !== "string") return null;
    value = field.value.replace(/^\s+|\s+$/g, "").toLowerCase();
    return includes(["l1", "l2", "l3", "total"], value) ? value : null;
  }

  function cacheCapacityScope(component) {
    var field = component.fields.cacheScope;
    var value;
    if (!field || typeof field.value !== "string") return null;
    value = field.value.replace(/^\s+|\s+$/g, "").toLowerCase();
    return includes(["aggregate", "per-core"], value) ? value : null;
  }

  function compareCacheCapacity(key, componentA, componentB, mode) {
    var fieldA = componentA.fields[key] || null;
    var fieldB = componentB.fields[key] || null;
    var unavailable = compareFieldValues(fieldA, fieldB, mode, "incomparable");
    var levelA;
    var levelB;
    var scopeA;
    var scopeB;
    if (unavailable.status === "missing" || unavailable.status === "not-cleared") return unavailable;
    levelA = cacheLevel(componentA, key);
    levelB = cacheLevel(componentB, key);
    if (!levelA || !levelB) {
      return { status: "incomparable", absolute: null, percentage: null, message: "Cache level is missing or not specific enough; no subtraction was made." };
    }
    if (levelA !== levelB) {
      return { status: "incomparable", absolute: null, percentage: null, message: "Cache levels differ; no subtraction was made." };
    }
    scopeA = cacheCapacityScope(componentA);
    scopeB = cacheCapacityScope(componentB);
    if (!scopeA || !scopeB) {
      return { status: "incomparable", absolute: null, percentage: null, message: "Per-core or aggregate cache scope is missing; no subtraction was made." };
    }
    if (scopeA !== scopeB) {
      return { status: "incomparable", absolute: null, percentage: null, message: "Cache measurement scopes differ; no subtraction was made." };
    }
    return compareFieldValues(fieldA, fieldB, mode);
  }

  function sameValue(left, right) {
    if (isArray(left) || isArray(right)) {
      if (!isArray(left) || !isArray(right) || left.length !== right.length) return false;
      var index;
      for (index = 0; index < left.length; index += 1) {
        if (left[index] !== right[index]) return false;
      }
      return true;
    }
    if (isObject(left) || isObject(right)) return false;
    return left === right;
  }

  function createRow(definition, componentA, componentB, mode) {
    var fieldA = componentA.fields[definition.key] || null;
    var fieldB = componentB.fields[definition.key] || null;
    return {
      key: definition.key,
      label: definition.label,
      unit: definition.unit,
      a: fieldA,
      b: fieldB,
      difference: definition.type === "cache-capacity"
        ? compareCacheCapacity(definition.key, componentA, componentB, mode)
        : compareFieldValues(fieldA, fieldB, mode, definition.comparisonPolicy),
      explanation: definition.explanation || ""
    };
  }

  function buildPowerRows(componentA, componentB, mode) {
    var names = [];
    var result = [];
    var index;
    var rating;
    var key;
    var fieldA;
    var fieldB;
    var left;
    var right;
    var allNames = [];
    var manufacturerA = componentA.fields.manufacturer;
    var manufacturerB = componentB.fields.manufacturer;
    var sameManufacturer = !!manufacturerA && !!manufacturerB &&
      manufacturerA.value !== null && manufacturerA.value === manufacturerB.value &&
      (mode !== "public" ||
        (manufacturerA.publicationStatus === "cleared" && manufacturerB.publicationStatus === "cleared"));

    left = componentA._powerRatings || [];
    right = componentB._powerRatings || [];
    for (index = 0; index < left.length; index += 1) allNames.push(left[index].name);
    for (index = 0; index < right.length; index += 1) allNames.push(right[index].name);
    names = unique(allNames);
    for (index = 0; index < names.length; index += 1) {
      key = names[index];
      rating = { label: "Power rating: " + key, key: "powerRating:" + key, unit: "W", explanation: "Power-rating labels are not interchangeable. Only identically named entries are compared; matching labels still do not prove standardized definitions." };
      fieldA = findPowerField(left, key);
      fieldB = findPowerField(right, key);
      var exactNameOnBoth = !!fieldA && !!fieldB;
      rating.a = fieldA;
      rating.b = fieldB;
      rating.difference = exactNameOnBoth && sameManufacturer
        ? compareFieldValues(fieldA, fieldB, mode)
        : {
          status: "incomparable",
          absolute: null,
          percentage: null,
          message: exactNameOnBoth
            ? "Power-rating definitions are not established as equivalent across manufacturers or are not available; no subtraction was made."
            : "No matching rating definition on both components; no subtraction was made."
        };
      result.push(rating);
    }
    return result;
  }

  function findPowerField(ratings, name) {
    var index;
    for (index = 0; index < ratings.length; index += 1) {
      if (ratings[index].name === name) return ratings[index].field;
    }
    return null;
  }

  function makePowerFields(record, sourceMap, mode) {
    var ratings = record.specifications.powerRatings;
    var sourceIds = isArray(record.specifications.sourceIds) ? record.specifications.sourceIds : [];
    var result = [];
    var index;
    var rating;
    if (!isArray(ratings)) return result;
    for (index = 0; index < ratings.length; index += 1) {
      rating = ratings[index];
      result.push({
        name: rating.name,
        field: makeField(
          rating.watts,
          "W",
          sourceIds,
          sourceMap,
          "specifications.powerRatings",
          mode
        )
      });
    }
    return result;
  }

  function identicalSpecifications(componentA, componentB) {
    var keys = [];
    var key;
    var fieldA;
    var fieldB;
    var known = false;
    var index;
    for (key in componentA.fields) if (Object.prototype.hasOwnProperty.call(componentA.fields, key)) keys.push(key);
    for (key in componentB.fields) if (Object.prototype.hasOwnProperty.call(componentB.fields, key) && !includes(keys, key)) keys.push(key);
    for (index = 0; index < keys.length; index += 1) {
      fieldA = componentA.fields[keys[index]];
      fieldB = componentB.fields[keys[index]];
      if (!fieldA || !fieldB) return false;
      if (fieldA.value === null || fieldA.value === undefined || fieldB.value === null || fieldB.value === undefined) {
        if (fieldA.value !== fieldB.value) return false;
        continue;
      }
      known = true;
      if (fieldA.unit !== fieldB.unit) {
        var compared = compareFieldValues(fieldA, fieldB, componentA.mode);
        if (compared.status !== "available" || compared.absolute !== 0) return false;
      } else if (!sameValue(fieldA.value, fieldB.value)) return false;
    }
    return known;
  }
  function compareComponents(componentA, componentB) {
    var definitions;
    var rows = [];
    var index;
    var row;
    var sameSelection;
    var context;
    if (!isObject(componentA) || !isObject(componentB)) {
      return { valid: false, error: "Select two catalogue components.", rows: [] };
    }
    if (componentA.family !== componentB.family) {
      return { valid: false, error: "CPUs and GPUs cannot be compared against one another.", rows: [] };
    }
    if (componentA.mode !== componentB.mode) {
      return { valid: false, error: "Comparison modes must match.", rows: [] };
    }
    sameSelection = componentA.id !== null && componentA.id !== undefined && componentA.id === componentB.id;
    definitions = componentA.family === "cpu" ? CPU_ROWS : GPU_ROWS;
    for (index = 0; index < definitions.length; index += 1) {
      row = createRow(definitions[index], componentA, componentB, componentA.mode);
      if (definitions[index].type === "architecture-count") {
        row.difference = {
          status: "incomparable",
          absolute: null,
          percentage: null,
          message: "Architecture-specific core counts are not universal performance measures."
        };
      } else if (definitions[index].type === "vendor-architecture-count") {
        var manufacturerA = componentA.fields.manufacturer;
        var manufacturerB = componentB.fields.manufacturer;
        if (!manufacturerA || !manufacturerB || !manufacturerA.value || manufacturerA.value !== manufacturerB.value) {
          row.difference = {
            status: "incomparable",
            absolute: null,
            percentage: null,
            message: "Performance/efficiency core definitions are not established as equivalent across manufacturers."
          };
        }
      }
      rows.push(row);
    }
    if (componentA.family === "cpu") {
      if (componentA.fields.integratedGraphics || componentB.fields.integratedGraphics) {
        rows.push({
          key: "integratedGraphics",
          label: "Integrated graphics availability",
          unit: null,
          a: componentA.fields.integratedGraphics,
          b: componentB.fields.integratedGraphics,
          difference: { status: "missing", absolute: null, percentage: null, message: "Not recorded in the CPU catalogue." },
          explanation: "Integrated graphics are not recorded in this catalogue; no availability is inferred from model names."
        });
      }
      rows = rows.concat(buildPowerRows(componentA, componentB, componentA.mode));
    }
    context = componentA.formFactor === componentB.formFactor
      ? "Both selections have the same recorded hardware category. This does not imply equivalent performance."
      : "Recorded hardware categories differ or are not stated. Specification differences do not imply equivalent platform performance.";
    return {
      valid: true,
      family: componentA.family,
      mode: componentA.mode,
      sameSelection: sameSelection,
      identicalSpecifications: sameSelection || identicalSpecifications(componentA, componentB),
      nameA: componentA.name || "Component A",
      nameB: componentB.name || "Component B",
      categoryA: componentA.formFactor,
      categoryB: componentB.formFactor,
      context: context,
      rows: rows,
      disclaimer: "These are recorded specifications, not benchmarks. No FPS, bottleneck estimate, compatibility result, performance ranking, or purchasing recommendation is produced."
    };
  }

  function compareById(projection, family, idA, idB) {
    var a = findComponent(projection, family, idA);
    var b = findComponent(projection, family, idB);
    if (!a || !b) {
      return { valid: false, error: "A selected component identifier is not present in this catalogue.", rows: [] };
    }
    return compareComponents(a, b);
  }

  function sameValueForInternal(left, right) {
    return sameValue(left, right);
  }

  function componentFromMyRig(family, profile, device, projection) {
    var catalogueId;
    var specs;
    var values;
    var result;
    var apis = [];
    var apiName;
    if (!isObject(profile) || (family !== "cpu" && family !== "gpu")) return { valid: false, error: "A valid My Rig profile and component family are required." };
    if (family === "cpu") {
      if (!isObject(profile.processor) || !isObject(profile.processor.userSpecifications)) return { valid: false, error: "The profile does not contain CPU specifications." };
      catalogueId = profile.processor.catalogueId;
      if (catalogueId && projection) {
        result = findComponent(projection, "cpu", catalogueId);
        if (result) return { valid: true, component: result };
      }
      specs = profile.processor.userSpecifications;
      values = {
        model: profile.processor.manualModel || "",
        physicalCores: specs.physicalCores,
        performanceCores: specs.performanceCores,
        efficiencyCores: specs.efficiencyCores,
        threads: specs.threads,
        baseClockMHz: specs.baseClockMHz,
        boostClockMHz: specs.boostClockMHz,
        cacheMB: specs.cacheMB,
        cacheLevel: "not stated",
        units: { cache: "MB" }
      };
      return createManualComponent("cpu", values);
    }
    if (!isObject(profile.graphics) || !isArray(profile.graphics.devices) || !isObject(device)) return { valid: false, error: "Choose a graphics device from the My Rig profile." };
    catalogueId = device.catalogueId;
    if (catalogueId && projection) {
      result = findComponent(projection, "gpu", catalogueId);
      if (result) return { valid: true, component: result };
    }
    if (isObject(device.capabilities) && isObject(device.capabilities.graphicsApis)) {
      for (apiName in device.capabilities.graphicsApis) {
        if (Object.prototype.hasOwnProperty.call(device.capabilities.graphicsApis, apiName) && device.capabilities.graphicsApis[apiName] === "supported") apis.push(apiName);
      }
    }
    values = {
      model: device.manualModel || "",
      gpuType: device.role === "dedicated" || device.role === "integrated" ? device.role : null,
      formFactor: device.role === "integrated" ? "integrated" : null,
      memoryCapacityGB: device.role === "dedicated" ? device.vramGB : null,
      graphicsApis: apis,
      supportedFeatures: []
    };
    return createManualComponent("gpu", values);
  }
  var api = {
    projectCatalogues: projectCatalogues,
    createManualComponent: createManualComponent,
    componentFromMyRig: componentFromMyRig,
    findComponent: findComponent,
    compareFieldValues: compareFieldValues,
    compareComponents: compareComponents,
    compareById: compareById,
    sameValue: sameValueForInternal
  };
  global.NeonCoreHardwareComparison = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
}(typeof window !== "undefined" ? window : this));
