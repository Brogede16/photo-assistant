export function maxStarShutterSeconds(focalLengthMm, cropFactor = 1.6, rule = 400) {
  const safeFocal = Number(focalLengthMm) || 18;
  return Math.max(1, Math.floor(rule / (safeFocal * cropFactor)));
}

// 400 is a rule of thumb. Both suggestions should be selectable 1/3-stop times.
export function starTimes(focal, crop) {
  const limit=400/(focal*crop);
  const times=[0.3,0.4,0.5,0.6,0.8,1,1.3,1.6,2,2.5,3.2,4,5,6,8,10,13,15,20,25,30];
  const down=seconds=>times.filter(t=>t<=seconds).at(-1) || times[0];
  return {maxSeconds:down(limit),cautiousSeconds:down(limit*0.65)};
}
