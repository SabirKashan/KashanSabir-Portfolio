/** Reads the size of a PNG from its first bytes. */
export function pngSize(png: Buffer) {
  if (png.toString("latin1", 1, 4) !== "PNG") throw new Error("This is not a PNG.");
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}
