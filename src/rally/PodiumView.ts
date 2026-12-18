// Camera target in normalised screen coordinates. Wide portrait screens
// need more vertical room for the roof, especially on a single wheel.
export function podiumView(aspect: number, wings: boolean, singleWheel: boolean) {
  const portrait = aspect <= 1.13;
  return {
    radius: wings ? 9.45 : 7.96,
    fov: portrait
      ? Math.max(singleWheel ? 80 : 74, Math.min(89, 43 / aspect))
      : Math.max(43, Math.min(69, 75 / aspect)),
    x: portrait ? 0.5 : 0.685,
    y: portrait ? 0.207 - Math.min(0.016, Math.max(0, (aspect - 0.49) * 0.18)) : 0.5,
  };
}
