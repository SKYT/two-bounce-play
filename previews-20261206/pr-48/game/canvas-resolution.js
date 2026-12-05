// Match the display pixel grid when possible; logical game coordinates stay constant.
export function fitCanvas(canvas, width, height, ctx = canvas.getContext('2d')) {
  const density = window.devicePixelRatio || 1;
  const pixels = Math.max(1, Math.min(width * 4, Math.round(canvas.clientWidth * density)));
  const rows = Math.max(1, Math.round(pixels * height / width));
  if (canvas.width !== pixels || canvas.height !== rows) {
    canvas.width = pixels;
    canvas.height = rows;
  }
  ctx.setTransform(pixels / width, 0, 0, rows / height, 0, 0);
}
