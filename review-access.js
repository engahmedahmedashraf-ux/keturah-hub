(() => {
  "use strict";

  const SESSION_KEY = "keturahHubDepartment";
  const PASSCODE_DIGESTS = Object.freeze({
    planning: "c14889d5d0b31e196be003f1d49f4421f3b52c1b54dfc2ea4ab6e9d9eb9b5f00",
    contracts: "3e1965fb2ef2e7a6110b80da3116a0bef886fbdd2c8d5e303f2008fb64cd799f",
    quality: "fcbbc4b6788fea8badb83375d57af001f104a373d0046b9caf33c4a5fc9a162b",
    "project-management": "3b99e414cf5d2f77943a95d4182f8144c4f8f4bb0ebc151d065c83c064ab91e0"
  });
  const gate = document.getElementById("reviewAccessGate");
  const form = document.getElementById("reviewAccessForm");
  const departmentSelect = document.getElementById("departmentSelect");
  const codeInput = document.getElementById("reviewAccessCode");
  const status = document.getElementById("reviewAccessStatus");

  if (!gate || !form || !departmentSelect || !codeInput || !status) return;

  const lockedElements = Array.from(document.body.children).filter((element) => element !== gate);
  let memoryDepartment = null;

  function readSessionDepartment() {
    try {
      return window.sessionStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  }

  function saveSessionDepartment(department) {
    try {
      window.sessionStorage.setItem(SESSION_KEY, department);
      return true;
    } catch {
      return false;
    }
  }

  function clearSessionDepartment() {
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Storage cleanup is optional when sandbox access is restricted.
    }
  }

  function setLocked(clearSession = true) {
    if (clearSession) {
      memoryDepartment = null;
      clearSessionDepartment();
    }

    document.documentElement.setAttribute("data-access-lock", "locked");
    document.documentElement.removeAttribute("data-department");
    lockedElements.forEach((element) => {
      element.inert = true;
    });
    gate.hidden = false;
    codeInput.value = "";
    codeInput.removeAttribute("aria-invalid");
    status.textContent = "";
    document.dispatchEvent(new Event("keturah:department-lock"));
    codeInput.focus({ preventScroll: true });
  }

  function setUnlocked(department, persistSession) {
    if (persistSession) {
      const saved = saveSessionDepartment(department);
      memoryDepartment = saved ? null : department;
    }

    document.documentElement.dataset.department = department;
    document.documentElement.removeAttribute("data-access-lock");
    lockedElements.forEach((element) => {
      element.inert = false;
    });
    gate.hidden = true;
    codeInput.value = "";
    codeInput.removeAttribute("aria-invalid");
    status.textContent = "";
    document.dispatchEvent(new CustomEvent("keturah:department-change", { detail: { department } }));
    return true;
  }

  document.addEventListener("keturah:request-lock", () => setLocked());

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.textContent = "";
    codeInput.removeAttribute("aria-invalid");

    const department = departmentSelect.value;
    const expectedDigest = PASSCODE_DIGESTS[department];
    if (!expectedDigest) {
      codeInput.setAttribute("aria-invalid", "true");
      status.textContent = "Choose a valid department.";
      return;
    }

    try {
      const encodedCode = new TextEncoder().encode(codeInput.value);
      const digestBuffer = await window.crypto.subtle.digest("SHA-256", encodedCode);
      const submittedDigest = Array.from(new Uint8Array(digestBuffer), (byte) => byte.toString(16).padStart(2, "0")).join("");

      if (submittedDigest === expectedDigest) {
        setUnlocked(department, true);
        return;
      }

      codeInput.setAttribute("aria-invalid", "true");
      status.textContent = "Incorrect passcode for this department.";
      codeInput.select();
      codeInput.focus();
    } catch {
      codeInput.setAttribute("aria-invalid", "true");
      status.textContent = "Passcode verification is unavailable in this browser.";
    }
  });

  const storedDepartment = readSessionDepartment() || memoryDepartment;

  if (Object.prototype.hasOwnProperty.call(PASSCODE_DIGESTS, storedDepartment)) {
    setUnlocked(storedDepartment, false);
  } else {
    clearSessionDepartment();
    setLocked(false);
  }
})();
