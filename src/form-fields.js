const fieldDisallowedPatterns = {
  firstName: /[^\p{L}\s'-]/gu,
  lastName: /[^\p{L}\s'-]/gu,
  clubName: /[^\p{L}\p{N}\s.,/"'()&-]/gu,
  permitNumber: /[^\p{L}\p{N}\s/.-]/gu,
  permitIssuingAuthority: /[^\p{L}\p{N}\s.,/"'()&-]/gu,
  leaderPermitNumber: /[^\p{L}\p{N}\s/.-]/gu,
  street: /[^\p{L}\p{N}\s.,/'-]/gu,
  city: /[^\p{L}\s.'-]/gu,
};

export function formatPostalCode(value) {
  const digits = String(value ?? "").replace(/\D/g, "").slice(0, 5);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}-${digits.slice(2)}`;
}

export function isValidPostalCode(value) {
  return /^\d{2}-\d{3}$/.test(String(value ?? "").trim());
}

export function sanitizeFieldValue(fieldName, value) {
  const text = String(value ?? "");
  if (fieldName === "postalCode") return formatPostalCode(text);
  const disallowed = fieldDisallowedPatterns[fieldName];
  return disallowed ? text.replace(disallowed, "") : text;
}

export function normalizeWhitespace(value) {
  return String(value ?? "").trim().replace(/\s+/g, " ");
}

export function buildAddress({ street = "", postalCode = "", city = "" } = {}) {
  const cleanStreet = normalizeWhitespace(sanitizeFieldValue("street", street));
  const cleanPostalCode = formatPostalCode(postalCode);
  const cleanCity = normalizeWhitespace(sanitizeFieldValue("city", city));
  const cityLine = [cleanPostalCode, cleanCity].filter(Boolean).join(" | ");
  return [cleanStreet, cityLine].filter(Boolean).join(" | ");
}

export function parseLegacyAddress(address) {
  const clean = normalizeWhitespace(address);
  if (!clean) return { street: "", postalCode: "", city: "" };

  const match = clean.match(/^(?:(.*?),\s*)?(\d{2}-\d{3})\s+(.+)$/);
  if (match) {
    return {
      street: sanitizeFieldValue("street", match[1] ?? ""),
      postalCode: formatPostalCode(match[2]),
      city: sanitizeFieldValue("city", match[3]),
    };
  }

  return {
    street: sanitizeFieldValue("street", clean),
    postalCode: "",
    city: "",
  };
}

export const defaultUserType = "Gość";

export function requiresPermitFields(userType) {
  return Boolean(userType) && userType !== defaultUserType;
}

export function hasFormValues(values = {}) {
  if (!values || typeof values !== "object") return false;
  for (const [name, value] of Object.entries(values)) {
    const text = String(value ?? "");
    if (name === "userType") {
      if (text && text !== defaultUserType) return true;
      continue;
    }
    if (text.length > 0) return true;
  }
  return false;
}
