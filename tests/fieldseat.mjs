// Measured centre of the independent star-sand outcrop in system 0,
// way 14. Moving a starting pose with the rock preserves the original
// separation, sight line and chaser offsets used by these flight tests.
export const fromSeam = (x = 0, y = 0, z = 0) => ({
  Orbit: 14,
  X: 24.271929904 + x,
  Y: 7.765791944 + y,
  Z: -0.748850162 + z,
})
export const entryPair = () => [fromSeam(2.65, -8.2), fromSeam(8.65, -7.2, 4)]
