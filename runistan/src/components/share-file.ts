/** Opens the share sheet of the phone with a picture in it. A browser without one saves the picture. */
export async function shareFile(file: File | null, save: () => void) {
  if (!file || !navigator.canShare?.({ files: [file] })) return save();
  try {
    await navigator.share({ files: [file] });
  } catch (error) {
    // Closing the share sheet is not a problem.
    if (!(error instanceof DOMException && error.name === "AbortError")) save();
  }
}
