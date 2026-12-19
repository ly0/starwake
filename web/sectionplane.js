// A full hull length is one unit. Both images and observed hit locations
// use the same rigid coordinate system as the flight renderer.
export const chartW = 720,
  chartH = 226
export const onChart = ([cx, cy, k], top, [x, y, z]) => [cx + k * x, cy + k * (top ? z : -y)]
