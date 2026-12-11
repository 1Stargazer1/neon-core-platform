(function (global) {
  "use strict";

  var ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  var SOURCE_KINDS = ["publisher", "manufacturer", "official-store", "valve", "community", "other"];
  var EVIDENCE_TYPES = [
    "official-requirements",
    "official-specification",
    "official-platform-listing",
    "valve-deck-rating",
    "community-observation",
    "other"
  ];
  var LICENSE_STATUSES = [
    "not-assessed",
    "all-rights-reserved",
    "open-license",
    "permission-granted",
    "public-domain",
    "unresolved"
  ];
  var PUBLICATION_STATUSES = ["not-cleared", "cleared"];
  var PUBLICATION_LICENSE_STATUSES = ["open-license", "permission-granted", "public-domain"];
  var errors;

  function isArray(value) {
    return Object.prototype.toString.call(value) === "[object Array]";
  }

  function isObject(value) {
    return value !== null && typeof value === "object" && !isArray(value);
  }

  function includes(values, value) {
    var index;
    if (!values || typeof values.length !== "number") return false;
    for (index = 0; index < values.length; index += 1) {
      if (values[index] === value) return true;
    }
    return false;
  }

  function addError(path, message) {
    errors.push(path + ": " + message);
  }

  function checkObject(value, path, requiredKeys, allowedKeys) {
    var index;
    var key;
    if (!isObject(value)) {
      addError(path, "must be an object");
      return false;
    }
    for (index = 0; index < requiredKeys.length; index += 1) {
      key = requiredKeys[index];
      if (!Object.prototype.hasOwnProperty.call(value, key)) {
        addError(path + "." + key, "is required");
      }
    }
    for (key in value) {
      if (Object.prototype.hasOwnProperty.call(value, key) && !includes(allowedKeys, key)) {
        addError(path + "." + key, "is not a supported field");
      }
    }
    return true;
  }

  function validIpv4Address(value) {
    var parts = value.split(".");
    var index;
    var number;
    if (parts.length !== 4) return false;
    for (index = 0; index < parts.length; index += 1) {
      if (!/^\d{1,3}$/.test(parts[index])) return false;
      if (parts[index].length > 1 && parts[index].charAt(0) === "0") return false;
      number = Number(parts[index]);
      if (number > 255) return false;
    }
    return true;
  }

  function validIpv6Address(value) {
    var compression = value.indexOf("::");
    var left;
    var right;
    var groups = [];
    var leftGroups;
    var rightGroups;
    var index;
    var groupCount = 0;
    var group;
    if (value.indexOf(":::") !== -1) return false;
    if (compression !== -1 && value.indexOf("::", compression + 2) !== -1) return false;
    left = compression === -1 ? value : value.slice(0, compression);
    right = compression === -1 ? "" : value.slice(compression + 2);
    leftGroups = left ? left.split(":") : [];
    rightGroups = right ? right.split(":") : [];
    groups = leftGroups.concat(rightGroups);
    for (index = 0; index < groups.length; index += 1) {
      group = groups[index];
      if (group.indexOf(".") !== -1) {
        if (index !== groups.length - 1 || !validIpv4Address(group)) return false;
        groupCount += 2;
      } else {
        if (!/^[0-9a-f]{1,4}$/i.test(group)) return false;
        groupCount += 1;
      }
    }
    return compression === -1 ? groupCount === 8 : groupCount < 8;
  }

  function checkText(value, path, nullable) {
    if (nullable && value === null) return;
    if (typeof value !== "string" || value.replace(/^\s+|\s+$/g, "") === "") {
      addError(path, "must be a non-empty string or an explicit null");
    }
  }

  function checkTextList(value, path, allowEmpty) {
    var index;
    var seen = {};
    if (!isArray(value)) {
      addError(path, "must be an array");
      return;
    }
    if (!allowEmpty && value.length === 0) addError(path, "must contain at least one value");
    for (index = 0; index < value.length; index += 1) {
      checkText(value[index], path + "[" + index + "]", false);
      if (typeof value[index] === "string") {
        if (Object.prototype.hasOwnProperty.call(seen, "$" + value[index])) {
          addError(path + "[" + index + "]", "must be unique");
        }
        seen["$" + value[index]] = true;
      }
    }
  }

  function checkId(value, path) {
    var match = typeof value === "string" ? ID_PATTERN.exec(value) : null;
    if (!match || match[0].length !== value.length) {
      addError(path, "must be a stable lowercase hyphenated ID");
      return false;
    }
    return true;
  }

  function validDate(value) {
    var match;
    var year;
    var month;
    var day;
    var date;
    var now = new Date();
    if (typeof value !== "string") return false;
    match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match || match[0].length !== value.length) return false;
    year = Number(match[1]);
    month = Number(match[2]);
    day = Number(match[3]);
    date = new Date(0);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCFullYear(year, month - 1, day);
    if (
      year < 1 ||
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return false;
    }
    return year < now.getFullYear() ||
      (year === now.getFullYear() && month < now.getMonth() + 1) ||
      (year === now.getFullYear() && month === now.getMonth() + 1 && day <= now.getDate());
  }

  function validHttpsUrl(value) {
    var match;
    var authority;
    var host;
    var remainder;
    var portMatch;
    var labels;
    var index;
    if (typeof value !== "string" || value.replace(/^\s+|\s+$/g, "") !== value) return false;
    if (/[^A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]/.test(value) || /%(?![0-9a-f]{2})/i.test(value)) return false;
    match = /^https:\/\/([^/?#\s]+)(?:[/?#][^\s]*)?$/i.exec(value);
    if (!match) return false;
    authority = match[1];
    remainder = value.slice(8 + authority.length);
    if (/[^A-Za-z0-9\-._~:/?#!$&'()*+,;=@%]/.test(remainder)) return false;
    if (authority.indexOf("@") !== -1) return false;
    if (authority.charAt(0) === "[") {
      portMatch = /^\[([0-9a-f:.]+)\](?::(\d{1,5}))?$/i.exec(authority);
      return !!portMatch && validIpv6Address(portMatch[1]) &&
        (!portMatch[2] || (Number(portMatch[2]) >= 1 && Number(portMatch[2]) <= 65535));
    }
    portMatch = /:(\d{1,5})$/.exec(authority);
    if (portMatch && (Number(portMatch[1]) < 1 || Number(portMatch[1]) > 65535)) return false;
    host = portMatch ? authority.slice(0, -portMatch[0].length) : authority;
    if (host.length > 253 || host.indexOf("..") !== -1) return false;
    labels = host.split(".");
    for (index = 0; index < labels.length; index += 1) {
      if (labels[index].length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(labels[index])) return false;
    }
    return true;
  }

  function checkEnum(value, choices, path) {
    if (!includes(choices, value)) {
      addError(path, "has an unsupported value");
      return false;
    }
    return true;
  }

  function checkNullableNumber(value, path, integer, minimum) {
    if (value === null) return;
    if (typeof value !== "number" || !isFinite(value) || value < minimum || (integer && Math.floor(value) !== value)) {
      addError(path, "must be a valid " + (integer ? "integer" : "number") + " or null");
    }
  }

  function checkRoot(value, name) {
    var path = name;
    var index;
    var seen = {};
    if (!checkObject(value, path, ["schemaVersion", "records"], ["schemaVersion", "records"])) return;
    if (value.schemaVersion !== 1) addError(path + ".schemaVersion", "must be version 1");
    if (!isArray(value.records)) {
      addError(path + ".records", "must be an array");
      return;
    }
    for (index = 0; index < value.records.length; index += 1) {
      if (isObject(value.records[index]) && typeof value.records[index].id === "string") {
        if (Object.prototype.hasOwnProperty.call(seen, value.records[index].id)) {
          addError(path + ".records[" + index + "].id", "duplicates ID " + value.records[index].id);
        }
        seen[value.records[index].id] = true;
      }
    }
  }

  function checkSourceRecord(record, path) {
    var keys = [
      "id", "recordType", "recordId", "kind", "evidenceType", "url", "verifiedAt",
      "attribution", "licenseId", "licenseStatus", "licenseUrl", "licenseAssessedAt", "licenseNotes",
      "publicationStatus", "upstreamReviewStatus", "upstreamUrls", "covers", "notes"
    ];
    if (!checkObject(record, path, [
      "id", "recordType", "recordId", "kind", "evidenceType", "url", "verifiedAt",
      "licenseStatus", "licenseUrl", "licenseAssessedAt", "licenseNotes",
      "publicationStatus", "covers"
    ], keys)) return;
    checkId(record.id, path + ".id");
    checkEnum(record.recordType, ["game", "gpu", "cpu"], path + ".recordType");
    checkId(record.recordId, path + ".recordId");
    checkEnum(record.kind, SOURCE_KINDS, path + ".kind");
    checkEnum(record.evidenceType, EVIDENCE_TYPES, path + ".evidenceType");
    if (!validHttpsUrl(record.url)) addError(path + ".url", "must be a valid HTTPS URL without embedded credentials");
    if (!validDate(record.verifiedAt)) addError(path + ".verifiedAt", "must be a real, non-future YYYY-MM-DD date");
    checkEnum(record.licenseStatus, LICENSE_STATUSES, path + ".licenseStatus");
    checkEnum(record.publicationStatus, PUBLICATION_STATUSES, path + ".publicationStatus");
    if (!validDate(record.licenseAssessedAt)) {
      addError(path + ".licenseAssessedAt", "must be a real, non-future YYYY-MM-DD date");
    }
    checkText(record.licenseNotes, path + ".licenseNotes", false);
    if (record.attribution !== undefined) checkText(record.attribution, path + ".attribution", true);
    if (record.licenseId !== undefined) checkText(record.licenseId, path + ".licenseId", false);
    if (record.notes !== undefined && record.notes !== null && typeof record.notes !== "string") {
      addError(path + ".notes", "must be a string or null");
    }
    if (!validHttpsUrl(record.licenseUrl)) addError(path + ".licenseUrl", "must be a valid HTTPS URL");
    if (record.licenseStatus === "open-license" && !record.licenseUrl) {
      addError(path + ".licenseUrl", "is required when licenseStatus is open-license");
    }
    if (
      record.publicationStatus === "cleared" &&
      !includes(PUBLICATION_LICENSE_STATUSES, record.licenseStatus)
    ) {
      addError(path + ".publicationStatus", "cannot be cleared without an explicit open licence, permission, or public-domain basis");
    }
    if (record.publicationStatus === "cleared") {
      var upstreamIndex;
      var blockedIndex;
      var hostMatch;
      var host;
      var excludedHosts = [
        "steampowered.com", "steamcommunity.com", "steamstatic.com", "steamgames.com",
        "valve.com", "valvesoftware.com", "techpowerup.com"
      ];
      if (!includes(["origin", "complete"], record.upstreamReviewStatus) ||
          !isArray(record.upstreamUrls) || typeof record.licenseId !== "string" ||
          !record.licenseId) {
        addError(path, "cleared source requires reviewed upstream lineage");
      } else if (
        (record.upstreamReviewStatus === "origin" && record.upstreamUrls.length !== 0) ||
        (record.upstreamReviewStatus === "complete" && record.upstreamUrls.length === 0)
      ) {
        addError(path + ".upstreamUrls", "does not match the upstream review status");
      }
      if (isArray(record.upstreamUrls)) {
        for (upstreamIndex = 0; upstreamIndex < record.upstreamUrls.length; upstreamIndex += 1) {
          if (!validHttpsUrl(record.upstreamUrls[upstreamIndex])) {
            addError(path + ".upstreamUrls[" + upstreamIndex + "]", "must be a valid HTTPS URL");
            continue;
          }
          hostMatch = /^https:\/\/([^/?#]+)/i.exec(record.upstreamUrls[upstreamIndex]);
          host = hostMatch ? hostMatch[1].replace(/:443$/, "").toLowerCase() : "";
          for (blockedIndex = 0; blockedIndex < excludedHosts.length; blockedIndex += 1) {
            if (host === excludedHosts[blockedIndex] ||
                host.slice(-(excludedHosts[blockedIndex].length + 1)) === "." + excludedHosts[blockedIndex]) {
              addError(path + ".upstreamUrls[" + upstreamIndex + "]", "uses excluded upstream material");
            }
          }
        }
      }
    }
    checkTextList(record.covers, path + ".covers", false);

    if (
      record.evidenceType === "official-requirements" &&
      (record.recordType !== "game" || !includes(["publisher", "official-store"], record.kind))
    ) {
      addError(path, "official requirements must come from a game publisher or official store");
    }
    if (
      record.evidenceType === "official-specification" &&
      (!includes(["gpu", "cpu"], record.recordType) || record.kind !== "manufacturer")
    ) {
      addError(path, "official hardware specifications must come from a manufacturer");
    }
    if (
      record.evidenceType === "official-platform-listing" &&
      (record.recordType !== "game" || !includes(["publisher", "official-store"], record.kind))
    ) {
      addError(path, "official platform listings must come from a publisher or official store");
    }
    if (record.evidenceType === "valve-deck-rating" && (record.recordType !== "game" || record.kind !== "valve")) {
      addError(path, "Steam Deck ratings must come from Valve");
    }
    if (
      record.evidenceType === "community-observation" &&
      (record.recordType !== "game" || record.kind !== "community")
    ) {
      addError(path, "community observations must be identified as community game evidence");
    }
  }

  function sourceHasCover(source, cover) {
    var index;
    var item;
    if (!isArray(source.covers)) return false;
    for (index = 0; index < source.covers.length; index += 1) {
      item = source.covers[index];
      if (item === "*" || item === cover || (typeof item === "string" && cover.indexOf(item + ".") === 0)) {
        return true;
      }
    }
    return false;
  }

  function hasAnySourceCover(ids, sourceMap, cover) {
    var index;
    var source;
    if (!isArray(ids)) return false;
    for (index = 0; index < ids.length; index += 1) {
      source = sourceMap["$" + ids[index]];
      if (source && sourceHasCover(source, cover)) return true;
    }
    return false;
  }

  function checkSourceReferences(ids, path, recordType, recordId, rootIds, sourceMap, required, cover, evidenceTypes) {
    var index;
    var source;
    var seen = {};
    if (!isArray(ids)) {
      addError(path, "must be an array of source IDs");
      return;
    }
    if (required && ids.length === 0) addError(path, "requires at least one source");
    for (index = 0; index < ids.length; index += 1) {
      if (!checkId(ids[index], path + "[" + index + "]")) continue;
      if (Object.prototype.hasOwnProperty.call(seen, ids[index])) {
        addError(path + "[" + index + "]", "must be unique");
        continue;
      }
      seen[ids[index]] = true;
      source = sourceMap["$" + ids[index]];
      if (!source) {
        addError(path + "[" + index + "]", "references missing source " + ids[index]);
        continue;
      }
      if (source.recordType !== recordType || source.recordId !== recordId) {
        addError(path + "[" + index + "]", "source target does not match this record");
      }
      if (!isArray(rootIds) || !includes(rootIds, ids[index])) {
        addError(path + "[" + index + "]", "must also appear in the record's sourceIds");
      }
      if (cover && !sourceHasCover(source, cover)) {
        addError(path + "[" + index + "]", "source does not declare coverage for " + cover);
      }
      if (evidenceTypes && !includes(evidenceTypes, source.evidenceType)) {
        addError(path + "[" + index + "]", "uses an inappropriate evidence type");
      }
    }
  }

  function checkSupportClaim(claim, path, record, sourceMap, cover) {
    if (!checkObject(claim, path, ["status", "sourceIds"], ["status", "sourceIds"])) return;
    if (!checkEnum(claim.status, ["listed", "not-listed", "unknown"], path + ".status")) return;
    checkSourceReferences(
      claim.sourceIds,
      path + ".sourceIds",
      "game",
      record.id,
      record.sourceIds,
      sourceMap,
      claim.status !== "unknown",
      cover,
      ["official-platform-listing"]
    );
    if (claim.status === "unknown" && isArray(claim.sourceIds) && claim.sourceIds.length) {
      addError(path + ".sourceIds", "must be empty when status is unknown");
    }
  }

  function checkRequirement(requirement, path, record, sourceMap, seenRequirements) {
    var allowedKeys = ["platform", "tier", "architecture", "parsed", "qualifications", "sourceIds"];
    var key;
    var parsedKeys = ["operatingSystem", "cpu", "gpu", "memoryGB", "storageGB", "graphicsApi"];
    if (!checkObject(requirement, path, ["platform", "tier", "parsed", "sourceIds"], allowedKeys)) return;
    checkEnum(requirement.platform, ["windows", "linux", "macos"], path + ".platform");
    checkEnum(requirement.tier, ["minimum", "recommended", "unspecified"], path + ".tier");
    if (requirement.architecture !== undefined) {
      checkEnum(requirement.architecture, ["x86", "x86_64", "arm64", "universal", "unknown"], path + ".architecture");
    }
    if (checkObject(requirement.parsed, path + ".parsed", parsedKeys, parsedKeys)) {
      for (key = 0; key < 3; key += 1) {
        var textKey = parsedKeys[key];
        checkText(requirement.parsed[textKey], path + ".parsed." + textKey, true);
      }
      checkNullableNumber(requirement.parsed.memoryGB, path + ".parsed.memoryGB", false, 0);
      checkNullableNumber(requirement.parsed.storageGB, path + ".parsed.storageGB", false, 0);
      checkText(requirement.parsed.graphicsApi, path + ".parsed.graphicsApi", true);
    }
    if (requirement.qualifications !== undefined) {
      checkTextList(requirement.qualifications, path + ".qualifications", true);
    }
    key = requirement.platform + "." + requirement.tier;
    if (Object.prototype.hasOwnProperty.call(seenRequirements, key)) {
      addError(path, "duplicates the " + key + " requirement set");
    }
    seenRequirements[key] = true;
    checkSourceReferences(
      requirement.sourceIds,
      path + ".sourceIds",
      "game",
      record.id,
      record.sourceIds,
      sourceMap,
      true,
      "requirements." + key,
      ["official-requirements"]
    );
  }

  function checkProtonObservation(observation, path, record, sourceMap, rootSourceIds) {
    if (!checkObject(
      observation,
      path,
      ["result", "observedAt", "sourceIds"],
      ["result", "observedAt", "gameVersion", "protonVersion", "systemContext", "sourceIds"]
    )) return;
    checkEnum(observation.result, ["works", "issues", "does-not-work", "unclear"], path + ".result");
    if (!validDate(observation.observedAt)) addError(path + ".observedAt", "must be a real, non-future YYYY-MM-DD date");
    if (observation.gameVersion !== undefined) checkText(observation.gameVersion, path + ".gameVersion", true);
    if (observation.protonVersion !== undefined) checkText(observation.protonVersion, path + ".protonVersion", true);
    if (observation.systemContext !== undefined) checkText(observation.systemContext, path + ".systemContext", true);
    checkSourceReferences(
      observation.sourceIds,
      path + ".sourceIds",
      "game",
      record.id,
      rootSourceIds,
      sourceMap,
      true,
      "platformSupport.linuxProton.observations",
      ["community-observation"]
    );
  }

  function validateGame(record, path, sourceMap) {
    var required = ["id", "name", "aliases", "developer", "publisher", "requirements", "platformSupport", "sourceIds"];
    var allowed = required.concat(["storeLinks"]);
    var support;
    var index;
    var requirement;
    var source;
    var seenRequirements = {};
    if (!checkObject(record, path, required, allowed)) return;
    checkId(record.id, path + ".id");
    checkText(record.name, path + ".name", false);
    checkTextList(record.aliases, path + ".aliases", true);
    checkText(record.developer, path + ".developer", true);
    checkText(record.publisher, path + ".publisher", true);
    checkSourceReferences(record.sourceIds, path + ".sourceIds", "game", record.id, record.sourceIds, sourceMap, true, null, null);
    if (!hasAnySourceCover(record.sourceIds, sourceMap, "identity")) {
      addError(path + ".sourceIds", "at least one source must cover identity fields");
    }

    if (record.storeLinks !== undefined) {
      if (!isArray(record.storeLinks)) {
        addError(path + ".storeLinks", "must be an array");
      } else {
        for (index = 0; index < record.storeLinks.length; index += 1) {
          var storeLink = record.storeLinks[index];
          var storePath = path + ".storeLinks[" + index + "]";
          var previousIndex;
          var previousLink;
          if (!checkObject(storeLink, storePath, ["store", "url"], ["store", "productId", "url"])) continue;
          checkText(storeLink.store, storePath + ".store", false);
          if (storeLink.productId !== undefined) checkText(storeLink.productId, storePath + ".productId", true);
          if (!validHttpsUrl(storeLink.url)) addError(storePath + ".url", "must be a valid HTTPS URL");
          for (previousIndex = 0; previousIndex < index; previousIndex += 1) {
            previousLink = record.storeLinks[previousIndex];
            if (
              isObject(previousLink) &&
              previousLink.store === storeLink.store &&
              previousLink.url === storeLink.url &&
              Object.prototype.hasOwnProperty.call(previousLink, "productId") ===
                Object.prototype.hasOwnProperty.call(storeLink, "productId") &&
              previousLink.productId === storeLink.productId
            ) {
              addError(storePath, "duplicates a store link");
              break;
            }
          }
        }
      }
    }

    if (!isArray(record.requirements)) {
      addError(path + ".requirements", "must be an array");
    } else {
      for (index = 0; index < record.requirements.length; index += 1) {
        requirement = record.requirements[index];
        checkRequirement(requirement, path + ".requirements[" + index + "]", record, sourceMap, seenRequirements);
      }
    }

    support = record.platformSupport;
    if (!checkObject(support, path + ".platformSupport", [
      "windows", "linuxNative", "linuxProton", "macos", "steamDeck"
    ], ["windows", "linuxNative", "linuxProton", "macos", "steamDeck"])) return;
    checkSupportClaim(support.windows, path + ".platformSupport.windows", record, sourceMap, "platformSupport.windows");
    checkSupportClaim(support.linuxNative, path + ".platformSupport.linuxNative", record, sourceMap, "platformSupport.linuxNative");
    checkPlatformRequirements(record.requirements, "windows", support.windows, path);
    checkPlatformRequirements(record.requirements, "linux", support.linuxNative, path);

    if (checkObject(support.linuxProton, path + ".platformSupport.linuxProton", ["status", "observations"], ["status", "observations"])) {
      if (checkEnum(support.linuxProton.status, ["observed", "not-reported", "unknown"], path + ".platformSupport.linuxProton.status")) {
        if (!isArray(support.linuxProton.observations)) {
          addError(path + ".platformSupport.linuxProton.observations", "must be an array");
        } else {
          if (support.linuxProton.status === "observed" && support.linuxProton.observations.length === 0) {
            addError(path + ".platformSupport.linuxProton.observations", "is required when status is observed");
          }
          if (support.linuxProton.status !== "observed" && support.linuxProton.observations.length !== 0) {
            addError(path + ".platformSupport.linuxProton.observations", "must be empty unless status is observed");
          }
          for (index = 0; index < support.linuxProton.observations.length; index += 1) {
            checkProtonObservation(
              support.linuxProton.observations[index],
              path + ".platformSupport.linuxProton.observations[" + index + "]",
              record,
              sourceMap,
              record.sourceIds
            );
          }
        }
      }
    }

    if (checkObject(support.macos, path + ".platformSupport.macos", [
      "status", "architecture", "executionMode", "sourceIds"
    ], ["status", "architecture", "executionMode", "sourceIds"])) {
      if (checkEnum(support.macos.status, ["listed", "not-listed", "unknown"], path + ".platformSupport.macos.status")) {
        checkEnum(support.macos.architecture, ["x86_64", "arm64", "universal", "unknown"], path + ".platformSupport.macos.architecture");
        checkEnum(support.macos.executionMode, ["native", "rosetta", "other-compatibility-layer", "unknown"], path + ".platformSupport.macos.executionMode");
        checkSourceReferences(
          support.macos.sourceIds,
          path + ".platformSupport.macos.sourceIds",
          "game",
          record.id,
          record.sourceIds,
          sourceMap,
          support.macos.status !== "unknown",
          "platformSupport.macos",
          ["official-platform-listing"]
        );
        if (support.macos.status === "unknown" && (
          support.macos.architecture !== "unknown" ||
          support.macos.executionMode !== "unknown" ||
          !isArray(support.macos.sourceIds) ||
          support.macos.sourceIds.length !== 0
        )) {
          addError(path + ".platformSupport.macos", "unknown status requires unknown architecture and execution mode with no sources");
        }
        if (support.macos.status === "not-listed" && (
          support.macos.architecture !== "unknown" || support.macos.executionMode !== "unknown"
        )) {
          addError(path + ".platformSupport.macos", "not-listed status cannot claim an architecture or execution mode");
        }
        checkPlatformRequirements(record.requirements, "macos", support.macos, path);
      }
    }

    if (checkObject(support.steamDeck, path + ".platformSupport.steamDeck", ["rating", "sourceIds"], ["rating", "sourceIds"])) {
      if (checkEnum(support.steamDeck.rating, ["verified", "playable", "unsupported", "unknown"], path + ".platformSupport.steamDeck.rating")) {
        checkSourceReferences(
          support.steamDeck.sourceIds,
          path + ".platformSupport.steamDeck.sourceIds",
          "game",
          record.id,
          record.sourceIds,
          sourceMap,
          support.steamDeck.rating !== "unknown",
          "platformSupport.steamDeck",
          ["valve-deck-rating"]
        );
        if (support.steamDeck.rating === "unknown" && (
          !isArray(support.steamDeck.sourceIds) || support.steamDeck.sourceIds.length !== 0
        )) {
          addError(path + ".platformSupport.steamDeck.sourceIds", "must be empty when the rating is unknown");
        }
      }
    }

    for (index = 0; isArray(record.sourceIds) && index < record.sourceIds.length; index += 1) {
      source = sourceMap[record.sourceIds[index]];
      if (source && source.recordType !== "game") {
        addError(path + ".sourceIds[" + index + "]", "must reference a game source");
      }
    }
  }

  function checkPlatformRequirements(requirements, platform, support, path) {
    var index;
    if (!isArray(requirements) || !support) return;
    for (index = 0; index < requirements.length; index += 1) {
      if (requirements[index] && requirements[index].platform === platform) {
        if (support.status === "not-listed") {
          addError(path + ".platformSupport", platform + " cannot be not-listed when official requirements are present");
        } else if (support.status === "unknown") {
          addError(path + ".platformSupport", platform + " cannot be unknown when official requirements are present");
        }
      }
    }
  }

  function validateGPU(record, path, sourceMap) {
    var required = ["id", "name", "aliases", "manufacturer", "model", "variant", "specifications", "sourceIds"];
    var specKeys = [
      "architecture", "gpuType", "memoryCapacityGB", "memoryType", "memoryBusWidthBits",
      "memoryDataRateGbpsPerPin", "baseClockMHz", "boostClockMHz", "computeUnitLabel",
      "computeUnitCount", "boardPowerW", "recommendedSystemPowerW", "sourceIds"
    ];
    var spec;
    if (!checkObject(record, path, required, required)) return;
    checkId(record.id, path + ".id");
    checkText(record.name, path + ".name", false);
    checkTextList(record.aliases, path + ".aliases", true);
    checkText(record.manufacturer, path + ".manufacturer", false);
    checkText(record.model, path + ".model", false);
    checkText(record.variant, path + ".variant", true);
    checkSourceReferences(record.sourceIds, path + ".sourceIds", "gpu", record.id, record.sourceIds, sourceMap, true, null, null);
    if (!hasAnySourceCover(record.sourceIds, sourceMap, "identity")) {
      addError(path + ".sourceIds", "at least one source must cover identity fields");
    }
    spec = record.specifications;
    if (!checkObject(spec, path + ".specifications", specKeys, specKeys)) return;
    checkText(spec.architecture, path + ".specifications.architecture", true);
    checkEnum(spec.gpuType, ["dedicated", "integrated", "other", "unknown"], path + ".specifications.gpuType");
    checkNullableNumber(spec.memoryCapacityGB, path + ".specifications.memoryCapacityGB", false, 0);
    checkText(spec.memoryType, path + ".specifications.memoryType", true);
    checkNullableNumber(spec.memoryBusWidthBits, path + ".specifications.memoryBusWidthBits", true, 1);
    checkNullableNumber(spec.memoryDataRateGbpsPerPin, path + ".specifications.memoryDataRateGbpsPerPin", false, 0);
    checkNullableNumber(spec.baseClockMHz, path + ".specifications.baseClockMHz", false, 0);
    checkNullableNumber(spec.boostClockMHz, path + ".specifications.boostClockMHz", false, 0);
    checkText(spec.computeUnitLabel, path + ".specifications.computeUnitLabel", true);
    checkNullableNumber(spec.computeUnitCount, path + ".specifications.computeUnitCount", true, 1);
    checkNullableNumber(spec.boardPowerW, path + ".specifications.boardPowerW", false, 0);
    checkNullableNumber(spec.recommendedSystemPowerW, path + ".specifications.recommendedSystemPowerW", false, 0);
    checkSourceReferences(spec.sourceIds, path + ".specifications.sourceIds", "gpu", record.id, record.sourceIds, sourceMap, true, "specifications", ["official-specification"]);
    if (typeof spec.baseClockMHz === "number" && typeof spec.boostClockMHz === "number" && spec.boostClockMHz < spec.baseClockMHz) {
      addError(path + ".specifications.boostClockMHz", "cannot be lower than baseClockMHz");
    }
  }

  function validateCPU(record, path, sourceMap) {
    var required = ["id", "name", "aliases", "manufacturer", "model", "variant", "specifications", "sourceIds"];
    var specKeys = [
      "architecture", "socket", "physicalCores", "performanceCores", "efficiencyCores", "threads",
      "baseClockMHz", "boostClockMHz", "l2CacheMB", "l3CacheMB", "powerRatings",
      "memoryTypes", "maximumMemoryGB", "sourceIds"
    ];
    var spec;
    var index;
    var rating;
    if (!checkObject(record, path, required, required)) return;
    checkId(record.id, path + ".id");
    checkText(record.name, path + ".name", false);
    checkTextList(record.aliases, path + ".aliases", true);
    checkText(record.manufacturer, path + ".manufacturer", false);
    checkText(record.model, path + ".model", false);
    checkText(record.variant, path + ".variant", true);
    checkSourceReferences(record.sourceIds, path + ".sourceIds", "cpu", record.id, record.sourceIds, sourceMap, true, null, null);
    if (!hasAnySourceCover(record.sourceIds, sourceMap, "identity")) {
      addError(path + ".sourceIds", "at least one source must cover identity fields");
    }
    spec = record.specifications;
    if (!checkObject(spec, path + ".specifications", specKeys, specKeys)) return;
    checkText(spec.architecture, path + ".specifications.architecture", true);
    checkText(spec.socket, path + ".specifications.socket", true);
    checkNullableNumber(spec.physicalCores, path + ".specifications.physicalCores", true, 1);
    checkNullableNumber(spec.performanceCores, path + ".specifications.performanceCores", true, 0);
    checkNullableNumber(spec.efficiencyCores, path + ".specifications.efficiencyCores", true, 0);
    checkNullableNumber(spec.threads, path + ".specifications.threads", true, 1);
    checkNullableNumber(spec.baseClockMHz, path + ".specifications.baseClockMHz", false, 0);
    checkNullableNumber(spec.boostClockMHz, path + ".specifications.boostClockMHz", false, 0);
    checkNullableNumber(spec.l2CacheMB, path + ".specifications.l2CacheMB", false, 0);
    checkNullableNumber(spec.l3CacheMB, path + ".specifications.l3CacheMB", false, 0);
    checkNullableNumber(spec.maximumMemoryGB, path + ".specifications.maximumMemoryGB", false, 0);
    checkTextList(spec.memoryTypes, path + ".specifications.memoryTypes", true);
    if (!isArray(spec.powerRatings)) {
      addError(path + ".specifications.powerRatings", "must be an array");
    } else {
      for (index = 0; index < spec.powerRatings.length; index += 1) {
        rating = spec.powerRatings[index];
        if (!checkObject(rating, path + ".specifications.powerRatings[" + index + "]", ["name", "watts"], ["name", "watts"])) continue;
        checkText(rating.name, path + ".specifications.powerRatings[" + index + "].name", false);
        checkNullableNumber(rating.watts, path + ".specifications.powerRatings[" + index + "].watts", false, 0);
      }
    }
    checkSourceReferences(spec.sourceIds, path + ".specifications.sourceIds", "cpu", record.id, record.sourceIds, sourceMap, true, "specifications", ["official-specification"]);
    if (typeof spec.boostClockMHz === "number" && typeof spec.baseClockMHz === "number" && spec.boostClockMHz < spec.baseClockMHz) {
      addError(path + ".specifications.boostClockMHz", "cannot be lower than baseClockMHz");
    }
    if (typeof spec.physicalCores === "number") {
      if (typeof spec.performanceCores === "number" && spec.performanceCores > spec.physicalCores) {
        addError(path + ".specifications.performanceCores", "cannot exceed physicalCores");
      }
      if (typeof spec.efficiencyCores === "number" && spec.efficiencyCores > spec.physicalCores) {
        addError(path + ".specifications.efficiencyCores", "cannot exceed physicalCores");
      }
      if (
        typeof spec.performanceCores === "number" &&
        typeof spec.efficiencyCores === "number" &&
        spec.performanceCores + spec.efficiencyCores !== spec.physicalCores
      ) {
        addError(path + ".specifications", "performanceCores plus efficiencyCores must equal physicalCores when all are supplied");
      }
      if (typeof spec.threads === "number" && spec.threads < spec.physicalCores) {
        addError(path + ".specifications.threads", "cannot be lower than physicalCores");
      }
    }
  }

  function validateCatalogues(catalogues) {
    var sourceMap = {};
    var recordMaps = { game: {}, gpu: {}, cpu: {} };
    var sourceRoot;
    var index;
    var record;
    var publicationReady;
    errors = [];
    if (!checkObject(catalogues, "catalogues", ["games", "gpus", "cpus", "sources"], ["games", "gpus", "cpus", "sources"])) {
      return { valid: false, publicationReady: false, errors: errors.slice() };
    }

    checkRoot(catalogues.sources, "sources");
    if (isObject(catalogues.sources) && isArray(catalogues.sources.records)) {
      for (index = 0; index < catalogues.sources.records.length; index += 1) {
        record = catalogues.sources.records[index];
        checkSourceRecord(record, "sources.records[" + index + "]");
        if (isObject(record) && typeof record.id === "string" && !Object.prototype.hasOwnProperty.call(sourceMap, "$" + record.id)) {
          sourceMap["$" + record.id] = record;
        }
      }
    }

    checkRoot(catalogues.games, "games");
    if (isObject(catalogues.games) && isArray(catalogues.games.records)) {
      for (index = 0; index < catalogues.games.records.length; index += 1) {
        record = catalogues.games.records[index];
        if (isObject(record) && typeof record.id === "string") recordMaps.game["$" + record.id] = record;
        validateGame(record, "games.records[" + index + "]", sourceMap);
      }
    }
    checkRoot(catalogues.gpus, "gpus");
    if (isObject(catalogues.gpus) && isArray(catalogues.gpus.records)) {
      for (index = 0; index < catalogues.gpus.records.length; index += 1) {
        record = catalogues.gpus.records[index];
        if (isObject(record) && typeof record.id === "string") recordMaps.gpu["$" + record.id] = record;
        validateGPU(record, "gpus.records[" + index + "]", sourceMap);
      }
    }
    checkRoot(catalogues.cpus, "cpus");
    if (isObject(catalogues.cpus) && isArray(catalogues.cpus.records)) {
      for (index = 0; index < catalogues.cpus.records.length; index += 1) {
        record = catalogues.cpus.records[index];
        if (isObject(record) && typeof record.id === "string") recordMaps.cpu["$" + record.id] = record;
        validateCPU(record, "cpus.records[" + index + "]", sourceMap);
      }
    }

    sourceRoot = catalogues.sources;
    if (isObject(sourceRoot) && isArray(sourceRoot.records)) {
      for (index = 0; index < sourceRoot.records.length; index += 1) {
        var sourceRecord = sourceRoot.records[index];
        if (
          !isObject(sourceRecord) ||
          !recordMaps[sourceRecord.recordType] ||
          !recordMaps[sourceRecord.recordType]["$" + sourceRecord.recordId]
        ) {
          addError("sources.records[" + index + "]", "targets a missing catalogue record");
        } else if (!includes(
          recordMaps[sourceRecord.recordType]["$" + sourceRecord.recordId].sourceIds,
          sourceRecord.id
        )) {
          addError("sources.records[" + index + "].id", "must be referenced by its target record");
        }
      }
    }
    publicationReady = errors.length === 0;
    for (index = 0; isObject(sourceRoot) && isArray(sourceRoot.records) && index < sourceRoot.records.length; index += 1) {
      record = sourceRoot.records[index];
      if (
        !isObject(record) ||
        record.publicationStatus !== "cleared" ||
        !includes(PUBLICATION_LICENSE_STATUSES, record.licenseStatus)
      ) {
        publicationReady = false;
      }
    }
    return {
      valid: errors.length === 0,
      publicationReady: publicationReady,
      errors: errors.slice()
    };
  }

  var api = { validateCatalogues: validateCatalogues };
  global.NeonCoreCatalogueValidation = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
}(typeof window !== "undefined" ? window : this));
