export async function resolvePdfDestination(pdfDocument, dest) {
  if (!dest) {
    return null;
  }
  const resolvedDest = typeof dest === "string" ? await pdfDocument.getDestination(dest) : dest;
  const ref = resolvedDest?.[0];
  if (ref === undefined || ref === null) {
    return null;
  }
  const pageIndex = typeof ref === "object" ? await pdfDocument.getPageIndex(ref) : Number(ref);
  if (!Number.isInteger(pageIndex)) {
    return null;
  }
  return {
    pageNumber: pageIndex + 1,
    resolvedDest
  };
}

export async function resolvePdfDestinationLocation({ pdfDocument, destination, scale }) {
  const resolved = destination?.resolvedDest
    ? destination
    : await resolvePdfDestination(pdfDocument, destination?.dest || destination);
  if (!resolved?.pageNumber) {
    return null;
  }

  const page = await pdfDocument.getPage(resolved.pageNumber);
  const viewport = page.getViewport({ scale });
  const offset = getDestinationOffset({ resolvedDest: resolved.resolvedDest, viewport });
  return {
    pageNumber: resolved.pageNumber,
    offsetTop: offset.top,
    offsetLeft: offset.left
  };
}

export function getDestinationOffset({ resolvedDest, viewport }) {
  const mode = getDestinationMode(resolvedDest);
  if (!mode) {
    return { top: 0, left: null };
  }

  if (mode === "XYZ") {
    return convertPdfPointToOffset({
      viewport,
      left: numberOrNull(resolvedDest[2]),
      top: numberOrNull(resolvedDest[3])
    });
  }
  if (mode === "FitH" || mode === "FitBH") {
    return convertPdfPointToOffset({
      viewport,
      left: null,
      top: numberOrNull(resolvedDest[2])
    });
  }
  if (mode === "FitV" || mode === "FitBV") {
    return convertPdfPointToOffset({
      viewport,
      left: numberOrNull(resolvedDest[2]),
      top: null
    });
  }
  if (mode === "FitR") {
    return convertPdfPointToOffset({
      viewport,
      left: numberOrNull(resolvedDest[2]),
      top: numberOrNull(resolvedDest[5])
    });
  }
  return { top: 0, left: null };
}

function getDestinationMode(resolvedDest) {
  const rawMode = resolvedDest?.[1];
  return typeof rawMode === "string" ? rawMode : rawMode?.name || "";
}

function convertPdfPointToOffset({ viewport, left, top }) {
  const x = left === null ? null : viewport.convertToViewportPoint(left, 0)[0];
  const y = top === null ? 0 : viewport.convertToViewportPoint(0, top)[1];
  return {
    top: clamp(y, 0, viewport.height),
    left: x === null ? null : clamp(x, 0, viewport.width)
  };
}

function numberOrNull(value) {
  return Number.isFinite(value) ? value : null;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}
