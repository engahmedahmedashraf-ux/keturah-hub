(() => {
  const gate = document.getElementById("reviewAccessGate");
  const form = document.getElementById("reviewAccessForm");
  const codeInput = document.getElementById("reviewAccessCode");
  const status = document.getElementById("reviewAccessStatus");
  const expectedDigest = "5313e5bf17148de844ff74be3663d47c6e361ca469b30a36337701233c89a15e";

  if (!gate || !form || !codeInput || !status) return;

  const lockedElements = Array.from(document.body.children).filter((element) => element !== gate);
  lockedElements.forEach((element) => {
    element.inert = true;
  });

  const unlock = () => {
    document.documentElement.removeAttribute("data-access-lock");
    lockedElements.forEach((element) => {
      element.inert = false;
    });
    gate.remove();
  };

  codeInput.focus({ preventScroll: true });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.textContent = "";
    codeInput.removeAttribute("aria-invalid");

    const submittedCode = codeInput.value.trim();
    if (!/^\d{4}$/.test(submittedCode)) {
      codeInput.setAttribute("aria-invalid", "true");
      status.textContent = "Enter the 4-digit review code.";
      codeInput.focus();
      return;
    }

    try {
      const encodedCode = new TextEncoder().encode(submittedCode);
      const digestBuffer = await crypto.subtle.digest("SHA-256", encodedCode);
      const submittedDigest = Array.from(new Uint8Array(digestBuffer), (byte) => byte.toString(16).padStart(2, "0")).join("");

      if (submittedDigest === expectedDigest) {
        unlock();
        return;
      }

      codeInput.setAttribute("aria-invalid", "true");
      status.textContent = "That code does not match. Try again.";
      codeInput.select();
    } catch {
      status.textContent = "Code verification is unavailable in this browser.";
    }
  });
})();
