// Both deployment routes use the same scanner. Load the 2D bundle on request.
const entry = new URLSearchParams(location.search).has("classic")
  ? import("./main.ts")
  : import("./volume/main.ts");
entry
  .then(() => {
    document.body.hidden = false;
  })
  .catch(() => {
    document.body.hidden = false;
    document.body.textContent =
      "Could not load SPECTRA. Check your connection and reload.";
  });
