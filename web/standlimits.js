// Radius is an actual extra apron behind the last visible trees. The
// 160 m placement grid is not also a border for altitude or visibility.
export const standSize = 160,
  apron = 416,
  bankMargin = standSize / 2,
  rapidMargin = 2 * standSize,
  reach = 3650,
  horizon = reach + apron,
  surveyRadius = horizon + 835,
  treeStride = 13
