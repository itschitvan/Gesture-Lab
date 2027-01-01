// Static vector studies. No webcam or model imports on the collection page.
function study(name: string) {
  let paths = "";
  const line = (d: string, color: string, opacity = 0.85) => {
    paths +=
      '<path d="' + d + '" stroke="' + color + '" opacity="' + opacity + '"/>';
  };
  for (let i = 0; i < 48; i++) {
    const t = i / 47;
    if (name === "lyra") {
      const y = 65 + t * 238;
      line(
        "M 24 " +
          y +
          " C 115 " +
          (y + 335 * (0.5 - t)) +
          " 116 " +
          (-165 + 570 * t) +
          " 202 185 C 270 172 312 " +
          (465 - 540 * t) +
          " 376 " +
          (305 - 238 * t),
        "var(--lyra)",
        0.45 + t * 0.55,
      );
    } else if (name === "spectra") {
      const a = (t - 0.5) * Math.PI;
      const x = 200 + Math.sin(a) * 110;
      const z = Math.cos(a);
      line(
        "M200 32 C " +
          x +
          " 32 " +
          x +
          " 98 " +
          x +
          " 154 Q " +
          x +
          " 210 " +
          (200 + Math.sin(a) * 80) +
          " 273 Q 200 380 200 327",
        "var(--spectra)",
        0.15 + 0.42 * z,
      );
      const y = 32 + t * 295;
      const w =
        110 *
        Math.sqrt(Math.sin(Math.PI * t)) *
        (1 - 0.47 * Math.max(0, t - 0.48));
      let d = "";
      for (let j = -45; j <= 45; j++) {
        const u = j / 45;
        const nose =
          36 * Math.exp(-((t - 0.58) ** 2 / 0.005 + (u * u) / 0.029));
        const eyes =
          18 *
          Math.exp(
            -((t - 0.43) ** 2 / 0.0023 + (Math.abs(u) - 0.46) ** 2 / 0.05),
          );
        d +=
          (j === -45 ? "M" : "L") +
          (200 + u * w) +
          " " +
          (y + (1 - u * u) * Math.sin(t * Math.PI) * 14 + nose - eyes);
      }
      line(d, "var(--spectra)", 0.72);
    } else {
      let d = "";
      for (let j = 0; j <= 3; j++) {
        const a = (2 * Math.PI * j) / 3 + t * 1.39 - 1.62;
        const r = 163 - 93 * t;
        d +=
          (j ? "L" : "M") +
          (197 + Math.cos(a) * r + 27 * (t - 0.5)) +
          " " +
          (188 + Math.sin(a) * r);
      }
      line(d, "hsl(" + (163 + 205 * t) + " 85% 73%)", 0.96);
    }
  }
  return (
    '<svg aria-hidden="true" viewBox="0 0 400 370" fill="none" stroke-width="1.15">' +
    paths +
    "</svg>"
  );
}
for (const el of document.querySelectorAll<HTMLElement>("[data-art]"))
  el.innerHTML = study(el.dataset.art!);
