// The regular block remains bounded to 304 km. Only the two named deep
// orbit address spaces can carry the sparse outer coordinates. Navigation
// still uses the bounds advertised by the connected server.
export const positionLimitKM = 304
export function positionEnvelope(orbit) {
  if (!Number.isInteger(orbit) || orbit < 2 ** 27 || orbit >= 2 ** 28 || orbit % 8 !== 0)
    return positionLimitKM
  const kind = (orbit >>> 3) & 31
  return kind === 12 || kind === 20 || kind === 25 ? 1280 : positionLimitKM
}

