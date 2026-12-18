import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildAddress,
  defaultUserType,
  formatPostalCode,
  hasFormValues,
  isValidPostalCode,
  parseLegacyAddress,
  requiresPermitFields,
  sanitizeFieldValue,
} from "../src/form-fields.js";

test("formats Polish postal codes into XX-XXX and rejects non-digits", () => {
  assert.equal(formatPostalCode(""), "");
  assert.equal(formatPostalCode("1"), "1");
  assert.equal(formatPostalCode("12"), "12");
  assert.equal(formatPostalCode("123"), "12-3");
  assert.equal(formatPostalCode("00001"), "00-001");
  assert.equal(formatPostalCode("00-001"), "00-001");
  assert.equal(formatPostalCode("00 00199"), "00-001");
  assert.equal(formatPostalCode("ab12-c345!"), "12-345");
});

test("validates Polish postal code format", () => {
  assert.equal(isValidPostalCode("00-001"), true);
  assert.equal(isValidPostalCode("80-299"), true);
  assert.equal(isValidPostalCode("80299"), false);
  assert.equal(isValidPostalCode("80-29"), false);
  assert.equal(isValidPostalCode(""), false);
});

test("sanitizes disallowed symbols while preserving Polish letters and valid punctuation", () => {
  assert.equal(sanitizeFieldValue("firstName", "Żaneta-Anna 123@#"), "Żaneta-Anna ");
  assert.equal(sanitizeFieldValue("lastName", "Łącki-Żółć!$<script>"), "Łącki-Żółćscript");
  assert.equal(sanitizeFieldValue("clubName", 'KS "Gwardia" 1924 / LOK (W-wa) <>;'), 'KS "Gwardia" 1924 / LOK (W-wa) ');
  assert.equal(sanitizeFieldValue("permitNumber", "AB 1234567@#$"), "AB 1234567");
  assert.equal(sanitizeFieldValue("permitIssuingAuthority", "KWP w Łodzi (WPA) / ŻW <>;@#$"), "KWP w Łodzi (WPA) / ŻW ");
  assert.equal(sanitizeFieldValue("leaderPermitNumber", "PS-12345/2026!"), "PS-12345/2026");
  assert.equal(sanitizeFieldValue("street", "ul. 3 Maja 12/4a @#$%"), "ul. 3 Maja 12/4a ");
  assert.equal(sanitizeFieldValue("postalCode", "01a234"), "01-234");
  assert.equal(sanitizeFieldValue("city", "Kędzierzyn-Koźle 123!"), "Kędzierzyn-Koźle ");
});

test("combines street, postal code, and city into a single address string", () => {
  assert.equal(
    buildAddress({ street: "ul. Leśna 12/4", postalCode: "00-001", city: "Warszawa" }),
    "ul. Leśna 12/4 | 00-001 | Warszawa",
  );
  assert.equal(
    buildAddress({ street: "  ul.   Polna 5  ", postalCode: "80123", city: "  Gdańsk  " }),
    "ul. Polna 5 | 80-123 | Gdańsk",
  );
  assert.equal(buildAddress({ street: "", postalCode: "00-001", city: "Warszawa" }), "00-001 | Warszawa");
  assert.equal(buildAddress({ street: "ul. Polna 5", postalCode: "", city: "Gdańsk" }), "ul. Polna 5 | Gdańsk");
  assert.equal(buildAddress({ street: "", postalCode: "", city: "" }), "");
});

test("parses legacy single-field address drafts into separate fields", () => {
  assert.deepEqual(parseLegacyAddress("ul. Leśna 12/4, 00-001 Warszawa"), {
    street: "ul. Leśna 12/4",
    postalCode: "00-001",
    city: "Warszawa",
  });
  assert.deepEqual(parseLegacyAddress("ul. Leśna 12"), {
    street: "ul. Leśna 12",
    postalCode: "",
    city: "",
  });
});

test("detects whether the form contains any values to clear", () => {
  assert.equal(hasFormValues(), false);
  assert.equal(hasFormValues(null), false);
  assert.equal(
    hasFormValues({
      firstName: "",
      lastName: "",
      userType: defaultUserType,
      clubName: "",
      permitNumber: "",
      permitIssuingAuthority: "",
      leaderPermitNumber: "",
      street: "",
      postalCode: "",
      city: "",
    }),
    false,
  );
  assert.equal(hasFormValues({ firstName: "Jan", userType: defaultUserType }), true);
  assert.equal(hasFormValues({ permitIssuingAuthority: "KWP w Warszawie", userType: defaultUserType }), true);
  assert.equal(hasFormValues({ street: " ", userType: defaultUserType }), true);
  assert.equal(hasFormValues({ userType: "Strzelec" }), true);
  assert.equal(hasFormValues({ userType: "Prowadzący strzelanie" }), true);
});

test("requires permit fields for all user types except Gość", () => {
  assert.equal(requiresPermitFields("Gość"), false);
  assert.equal(requiresPermitFields(defaultUserType), false);
  assert.equal(requiresPermitFields(""), false);
  assert.equal(requiresPermitFields(null), false);
  assert.equal(requiresPermitFields(undefined), false);
  assert.equal(requiresPermitFields("Strzelec"), true);
  assert.equal(requiresPermitFields("Prowadzący strzelanie"), true);
  assert.equal(requiresPermitFields("Członek"), true);
});
