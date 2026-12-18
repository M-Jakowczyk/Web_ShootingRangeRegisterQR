import QRCode from "qrcode";
import { buildAddress, hasFormValues, isValidPostalCode, normalizeWhitespace, parseLegacyAddress, requiresPermitFields, sanitizeFieldValue } from "./form-fields.js";
import { createQrPayload } from "./qr-payload.js";
import "./style.css";

const recordsKey = "srr.qrgen.records.v1";
const draftKey = "srr.qrgen.draft.v1";
const form = document.querySelector("#clientForm");
const notice = document.querySelector("#notice");
const qrCanvas = document.querySelector("#qrCanvas");
const qrPreviewButton = document.querySelector("#qrPreviewButton");
const qrPreviewDialog = document.querySelector("#qrPreviewDialog");
const qrPreviewCanvas = document.querySelector("#qrPreviewCanvas");
const qrPreviewTitle = document.querySelector("#qrPreviewTitle");
const qrPreviewType = document.querySelector("#qrPreviewType");
const recordsList = document.querySelector("#recordsList");
const draftStatus = document.querySelector("#draftStatus");
const clearFormButton = document.querySelector("#clearFormButton");
const formElements = form.elements;
let noticeTimeout;
let draftTimeout;
let installPrompt;
let records = readRecords();
let activeRecord = null;

function readRecords() {
  try {
    const stored = JSON.parse(localStorage.getItem(recordsKey) ?? "[]");
    return Array.isArray(stored) ? stored.filter((record) => record && record.id && record.client && record.qrPayload) : [];
  } catch (error) {
    console.error("Nie udało się odczytać zapisanych kodów QR.", error);
    showNotice("Nie udało się odczytać lokalnych danych. Pamięć przeglądarki może być uszkodzona.", "error");
    return [];
  }
}

function showNotice(message, type = "success") {
  window.clearTimeout(noticeTimeout);
  notice.textContent = message;
  notice.className = `notice notice-${type}`;
  notice.hidden = false;
  noticeTimeout = window.setTimeout(() => { notice.hidden = true; }, 5000);
}

function formValues() {
  return Object.fromEntries(new FormData(form).entries());
}

function applyFormValues(values) {
  const normalized = { ...values };
  if (normalized.address && !normalized.street && !normalized.postalCode && !normalized.city) {
    Object.assign(normalized, parseLegacyAddress(normalized.address));
  }
  for (const [name, value] of Object.entries(normalized)) {
    const field = formElements.namedItem(name);
    if (field) field.value = sanitizeFieldValue(name, value);
  }
  updateConditionalFields();
}

function sanitizeInputElement(input) {
  if (!(input instanceof HTMLInputElement) || !input.name) return;
  const rawValue = input.value;
  const sanitized = sanitizeFieldValue(input.name, rawValue);
  if (sanitized === rawValue) return;

  const cursor = input.selectionStart ?? rawValue.length;
  let nextCursor;
  if (input.name === "postalCode") {
    const digitsBefore = rawValue.slice(0, cursor).replace(/\D/g, "").length;
    nextCursor = digitsBefore <= 2 ? digitsBefore : Math.min(sanitized.length, digitsBefore + 1);
  } else {
    nextCursor = sanitizeFieldValue(input.name, rawValue.slice(0, cursor)).length;
  }

  input.value = sanitized;
  if (document.activeElement === input && typeof input.setSelectionRange === "function") {
    input.setSelectionRange(nextCursor, nextCursor);
  }
}

function reportFieldError(field, message) {
  field.setCustomValidity(message);
  field.reportValidity();
  field.setCustomValidity("");
}

function saveDraft() {
  try {
    localStorage.setItem(draftKey, JSON.stringify(formValues()));
    draftStatus.textContent = "Zmiany zapisane lokalnie";
    draftStatus.classList.remove("draft-error");
  } catch (error) {
    console.error("Nie udało się zapisać wersji roboczej.", error);
    draftStatus.textContent = "Nie udało się zapisać zmian";
    draftStatus.classList.add("draft-error");
  }
}

function clearDraft() {
  window.clearTimeout(draftTimeout);
  try {
    localStorage.removeItem(draftKey);
    draftStatus.textContent = "Zmiany zapisywane lokalnie";
    draftStatus.classList.remove("draft-error");
  } catch (error) {
    console.error("Nie udało się wyczyścić wersji roboczej.", error);
    draftStatus.textContent = "Nie udało się zapisać zmian";
    draftStatus.classList.add("draft-error");
  }
}

function updateClearButtonState() {
  clearFormButton.disabled = !hasFormValues(formValues());
}

function clearForm() {
  if (!hasFormValues(formValues())) return;
  form.reset();
  updateConditionalFields();
  clearDraft();
  updateClearButtonState();
  showNotice("Wyczyszczono formularz.");
}

function updateConditionalFields() {
  const userType = formElements.userType.value;
  const requiresPermit = requiresPermitFields(userType);
  const isGuest = !requiresPermit;
  const isLeader = userType === "Prowadzący strzelanie";
  document.querySelector("#clubField").hidden = isGuest;
  document.querySelector("#permitNumberField").hidden = !requiresPermit;
  document.querySelector("#permitIssuingAuthorityField").hidden = !requiresPermit;
  document.querySelector("#leaderPermitField").hidden = !isLeader;
  formElements.permitNumber.required = requiresPermit;
  formElements.permitIssuingAuthority.required = requiresPermit;
  formElements.leaderPermitNumber.required = isLeader;
  if (isGuest) {
    formElements.clubName.value = "";
    formElements.permitNumber.value = "";
    formElements.permitIssuingAuthority.value = "";
  }
}

function validateClient() {
  for (const field of form.querySelectorAll("input")) sanitizeInputElement(field);
  const current = formValues();
  const requiresPermit = requiresPermitFields(current.userType);

  if (!form.reportValidity()) return false;
  if (!normalizeWhitespace(current.firstName)) {
    reportFieldError(formElements.firstName, "Podaj imię.");
    return false;
  }
  if (!normalizeWhitespace(current.lastName)) {
    reportFieldError(formElements.lastName, "Podaj nazwisko.");
    return false;
  }
  if (requiresPermit && !normalizeWhitespace(current.permitNumber)) {
    reportFieldError(formElements.permitNumber, "Podaj numer pozwolenia.");
    return false;
  }
  if (requiresPermit && !normalizeWhitespace(current.permitIssuingAuthority)) {
    reportFieldError(formElements.permitIssuingAuthority, "Podaj organ wydający pozwolenie na broń.");
    return false;
  }
  if (current.userType === "Prowadzący strzelanie" && !normalizeWhitespace(current.leaderPermitNumber)) {
    reportFieldError(formElements.leaderPermitNumber, "Podaj numer uprawnień prowadzącego.");
    return false;
  }

  const permitNumber = requiresPermit ? normalizeWhitespace(current.permitNumber) : "";
  const street = normalizeWhitespace(current.street);
  const postalCode = normalizeWhitespace(current.postalCode);
  const city = normalizeWhitespace(current.city);
  const hasAnyAddress = Boolean(street || postalCode || city);

  if (postalCode && !isValidPostalCode(postalCode)) {
    reportFieldError(formElements.postalCode, "Wpisz kod pocztowy w formacie 00-000.");
    return false;
  }
  if (!permitNumber && !hasAnyAddress) {
    reportFieldError(
      formElements.street,
      requiresPermit ? "Wypełnij adres lub numer pozwolenia." : "Podaj ulicę i numer domu.",
    );
    return false;
  }
  if (!permitNumber) {
    if (!street) {
      reportFieldError(formElements.street, "Podaj ulicę i numer domu.");
      return false;
    }
    if (!postalCode) {
      reportFieldError(formElements.postalCode, "Podaj kod pocztowy w formacie 00-000.");
      return false;
    }
    if (!city) {
      reportFieldError(formElements.city, "Podaj miejscowość.");
      return false;
    }
  }
  return true;
}

function makeClient(values) {
  const requiresPermit = requiresPermitFields(values.userType);
  const isGuest = !requiresPermit;
  const address = buildAddress({
    street: values.street,
    postalCode: values.postalCode,
    city: values.city,
  });
  return {
    FirstName: normalizeWhitespace(sanitizeFieldValue("firstName", values.firstName)),
    LastName: normalizeWhitespace(sanitizeFieldValue("lastName", values.lastName)),
    PermitNumber: requiresPermit ? normalizeWhitespace(sanitizeFieldValue("permitNumber", values.permitNumber)) : "",
    PermitIssuingAuthority: requiresPermit ? normalizeWhitespace(sanitizeFieldValue("permitIssuingAuthority", values.permitIssuingAuthority)) : "",
    LeaderPermitNumber: normalizeWhitespace(sanitizeFieldValue("leaderPermitNumber", values.leaderPermitNumber)),
    ClubName: isGuest ? "-" : normalizeWhitespace(sanitizeFieldValue("clubName", values.clubName)),
    Address: address,
    UserType: values.userType,
  };
}

function persistRecords() {
  try {
    localStorage.setItem(recordsKey, JSON.stringify(records));
    return true;
  } catch (error) {
    console.error("Nie udało się zapisać kodu QR.", error);
    showNotice("Brak miejsca w pamięci przeglądarki. Usuń starsze kody i spróbuj ponownie.", "error");
    return false;
  }
}

async function displayRecord(record) {
  activeRecord = record;
  try {
    await QRCode.toCanvas(qrCanvas, record.qrPayload, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 256,
      color: { dark: "#17251d", light: "#ffffff" },
    });
    document.querySelector("#qrName").textContent = `${record.client.FirstName} ${record.client.LastName}`;
    document.querySelector("#qrType").textContent = record.client.UserType;
    document.querySelector("#qrBadge").textContent = "GOTOWY";
    document.querySelector("#qrBadge").classList.add("qr-badge-ready");
    document.querySelector("#qrEmpty").hidden = true;
    document.querySelector("#qrResult").hidden = false;
    document.querySelector("#qrTitle").textContent = "Twój kod QR";
  } catch (error) {
    console.error("Nie udało się wygenerować obrazu kodu QR.", error);
    showNotice("Nie udało się narysować kodu QR. Spróbuj ponownie.", "error");
  }
}

function renderRecords() {
  recordsList.replaceChildren();
  document.querySelector("#recordCount").textContent = String(records.length);
  document.querySelector("#recordsEmpty").hidden = records.length > 0;
  document.querySelector("#clearAllButton").hidden = records.length === 0;

  for (const record of records) {
    const item = document.createElement("article");
    item.className = "record-item";

    const person = document.createElement("div");
    person.className = "record-person";
    const name = document.createElement("strong");
    name.textContent = `${record.client.FirstName} ${record.client.LastName}`;
    const type = document.createElement("span");
    type.textContent = record.client.UserType;
    person.append(name, type);

    const date = document.createElement("time");
    date.className = "record-date";
    date.dateTime = record.createdAt;
    date.textContent = new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium", timeStyle: "short" }).format(new Date(record.createdAt));

    const actions = document.createElement("div");
    actions.className = "record-actions";
    const openButton = document.createElement("button");
    openButton.className = "record-open";
    openButton.type = "button";
    openButton.textContent = "Pokaż kod";
    openButton.addEventListener("click", () => displayRecord(record));
    const deleteButton = document.createElement("button");
    deleteButton.className = "record-delete";
    deleteButton.type = "button";
    deleteButton.setAttribute("aria-label", `Usuń kod: ${record.client.FirstName} ${record.client.LastName}`);
    deleteButton.textContent = "×";
    deleteButton.addEventListener("click", () => deleteRecord(record.id));
    actions.append(openButton, deleteButton);

    item.append(person, date, actions);
    recordsList.append(item);
  }
}

function deleteRecord(id) {
  const previous = records;
  records = records.filter((record) => record.id !== id);
  if (!persistRecords()) {
    records = previous;
    return;
  }
  if (activeRecord?.id === id) resetQrPreview();
  renderRecords();
  showNotice("Usunięto zapisany kod QR.");
}

async function openQrPreview() {
  if (!activeRecord) return;
  try {
    await QRCode.toCanvas(qrPreviewCanvas, activeRecord.qrPayload, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 768,
      color: { dark: "#17251d", light: "#ffffff" },
    });
    qrPreviewTitle.textContent = `${activeRecord.client.FirstName} ${activeRecord.client.LastName}`;
    qrPreviewType.textContent = activeRecord.client.UserType;
    if (!qrPreviewDialog.open) qrPreviewDialog.showModal();
  } catch (error) {
    console.error("Nie udało się powiększyć podglądu kodu QR.", error);
    showNotice("Nie udało się otworzyć powiększonego podglądu kodu QR.", "error");
  }
}

function resetQrPreview() {
  activeRecord = null;
  if (qrPreviewDialog.open) qrPreviewDialog.close();
  document.querySelector("#qrResult").hidden = true;
  document.querySelector("#qrEmpty").hidden = false;
  document.querySelector("#qrBadge").textContent = "OCZEKUJE";
  document.querySelector("#qrBadge").classList.remove("qr-badge-ready");
  document.querySelector("#qrTitle").textContent = "Twój kod QR";
  qrCanvas.getContext("2d").clearRect(0, 0, qrCanvas.width, qrCanvas.height);
  qrPreviewCanvas.getContext("2d").clearRect(0, 0, qrPreviewCanvas.width, qrPreviewCanvas.height);
}

form.addEventListener("input", (event) => {
  if (!event.isComposing) sanitizeInputElement(event.target);
  updateClearButtonState();
  draftStatus.textContent = "Zapisywanie zmian…";
  window.clearTimeout(draftTimeout);
  draftTimeout = window.setTimeout(saveDraft, 250);
});
form.addEventListener("compositionend", (event) => {
  sanitizeInputElement(event.target);
  updateClearButtonState();
});
form.addEventListener("change", () => {
  updateClearButtonState();
});
formElements.userType.addEventListener("change", () => {
  updateConditionalFields();
  updateClearButtonState();
  saveDraft();
});
clearFormButton.addEventListener("click", clearForm);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!validateClient()) return;
  const values = formValues();

  const submitButton = form.querySelector("button[type='submit']");
  submitButton.disabled = true;
  clearFormButton.disabled = true;
  submitButton.querySelector("span").textContent = "Generowanie…";

  try {
    const client = makeClient(values);
    const qrPayload = await createQrPayload(client);
    const record = {
      id: globalThis.crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      client,
      qrPayload,
    };
    records = [record, ...records];
    if (!persistRecords()) {
      records.shift();
      return;
    }
    await displayRecord(record);
    renderRecords();
    form.reset();
    updateConditionalFields();
    saveDraft();
    showNotice("Kod QR utworzony i zapisany na tym urządzeniu.");
    document.querySelector("#qrTitle").scrollIntoView({ behavior: "smooth", block: "nearest" });
  } catch (error) {
    console.error("Nie udało się utworzyć kodu QR.", error);
    showNotice(error instanceof Error ? error.message : "Nie udało się utworzyć kodu QR.", "error");
  } finally {
    submitButton.disabled = false;
    submitButton.querySelector("span").textContent = "Utwórz kod QR";
    updateClearButtonState();
  }
});

qrPreviewButton.addEventListener("click", openQrPreview);
qrPreviewDialog.addEventListener("click", (event) => {
  if (event.target === qrPreviewDialog) qrPreviewDialog.close();
});

document.querySelector("#downloadButton").addEventListener("click", async () => {
  if (!activeRecord) return;
  try {
    const image = await QRCode.toDataURL(activeRecord.qrPayload, {
      errorCorrectionLevel: "M",
      margin: 3,
      width: 768,
      color: { dark: "#17251d", light: "#ffffff" },
    });
    const link = document.createElement("a");
    link.href = image;
    link.download = `kod-qr-${activeRecord.client.FirstName}-${activeRecord.client.LastName}.png`.replace(/[^\p{L}\p{N}_.-]+/gu, "-");
    link.click();
  } catch (error) {
    console.error("Nie udało się pobrać kodu QR.", error);
    showNotice("Nie udało się pobrać obrazu kodu QR.", "error");
  }
});

document.querySelector("#clearAllButton").addEventListener("click", () => {
  if (!window.confirm("Usunąć wszystkie zapisane kody QR z tego urządzenia? Tej operacji nie można cofnąć.")) return;
  const previous = records;
  records = [];
  if (!persistRecords()) {
    records = previous;
    return;
  }
  resetQrPreview();
  renderRecords();
  showNotice("Usunięto wszystkie lokalnie zapisane kody.");
});

const installButton = document.querySelector("#installButton");
const installHelp = document.querySelector("#installHelp");
const isStandalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

if (!isStandalone && isIos) {
  installButton.textContent = "Jak zainstalować";
  installButton.hidden = false;
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  if (!isStandalone) installButton.hidden = false;
});

window.addEventListener("appinstalled", () => {
  installPrompt = null;
  installButton.hidden = true;
  showNotice("Aplikacja została zainstalowana.");
});

installButton.addEventListener("click", async () => {
  if (isIos) {
    installHelp.showModal();
    return;
  }
  if (!installPrompt) return;

  try {
    await installPrompt.prompt();
    await installPrompt.userChoice;
  } catch (error) {
    console.error("Nie udało się wyświetlić instalatora aplikacji.", error);
    showNotice("Nie udało się uruchomić instalatora. Spróbuj ponownie z menu przeglądarki.", "error");
  } finally {
    installPrompt = null;
    installButton.hidden = true;
  }
});

document.querySelector("#installHelpDone").addEventListener("click", () => installHelp.close());
installHelp.addEventListener("click", (event) => {
  if (event.target === installHelp) installHelp.close();
});

if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .catch((error) => {
        console.error("Nie udało się zarejestrować trybu offline.", error);
        showNotice("Tryb offline i instalacja wymagają HTTPS oraz dostępnej pamięci przeglądarki.", "error");
      });
  });
} else {
  console.info("Instalacja PWA i tryb offline wymagają bezpiecznego połączenia HTTPS.");
}

try {
  const draft = JSON.parse(localStorage.getItem(draftKey) ?? "null");
  if (draft && typeof draft === "object") applyFormValues(draft);
} catch (error) {
  console.error("Nie udało się odtworzyć wersji roboczej.", error);
  showNotice("Nie udało się odtworzyć wersji roboczej formularza.", "error");
}
updateConditionalFields();
updateClearButtonState();
renderRecords();
if (records.length > 0) displayRecord(records[0]);
