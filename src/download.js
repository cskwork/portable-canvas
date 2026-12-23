export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadBackup(drawing) {
  downloadBlob(
    new Blob([JSON.stringify(drawing)], { type: "application/json" }),
    "portable-canvas-drawing.json",
  );
}
