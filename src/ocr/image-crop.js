export async function cropVisibleArea({ dataUrl, rect, masks = [], viewport }) {
  const source = await createImageBitmap(await (await fetch(dataUrl)).blob());
  const scaleX = source.width / viewport.width;
  const scaleY = source.height / viewport.height;
  const cropRect = scaleRect(clampRect(rect, viewport), scaleX, scaleY);

  const canvas = new OffscreenCanvas(Math.max(1, cropRect.width), Math.max(1, cropRect.height));
  const context = canvas.getContext("2d", { alpha: false });
  context.drawImage(
    source,
    cropRect.left,
    cropRect.top,
    cropRect.width,
    cropRect.height,
    0,
    0,
    cropRect.width,
    cropRect.height
  );

  context.fillStyle = "#000000";
  for (const mask of masks) {
    const clampedMask = clampRect(mask, viewport);
    const scaledMask = scaleRect(clampedMask, scaleX, scaleY);
    context.fillRect(
      scaledMask.left - cropRect.left,
      scaledMask.top - cropRect.top,
      scaledMask.width,
      scaledMask.height
    );
  }

  const blob = await canvas.convertToBlob({ type: "image/png" });
  return blobToDataUrl(blob);
}

export function clampRect(rect, viewport) {
  const rawLeft = Number(rect.left) || 0;
  const rawTop = Number(rect.top) || 0;
  const rawRight = rawLeft + (Number(rect.width) || 0);
  const rawBottom = rawTop + (Number(rect.height) || 0);
  const left = Math.min(Math.max(rawLeft, 0), viewport.width);
  const top = Math.min(Math.max(rawTop, 0), viewport.height);
  const right = Math.min(Math.max(rawRight, 0), viewport.width);
  const bottom = Math.min(Math.max(rawBottom, 0), viewport.height);
  return {
    left,
    top,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top)
  };
}

function scaleRect(rect, scaleX, scaleY) {
  return {
    left: Math.round(rect.left * scaleX),
    top: Math.round(rect.top * scaleY),
    width: Math.max(1, Math.round(rect.width * scaleX)),
    height: Math.max(1, Math.round(rect.height * scaleY))
  };
}

async function blobToDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return `data:${blob.type || "image/png"};base64,${btoa(binary)}`;
}
