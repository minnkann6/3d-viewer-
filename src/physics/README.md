# Physics module

`spring-detection.js` classifies secondary bone chains, excludes bones already managed by the pose rig, and shares `normalizeBoneRole` from `src/pose/bone-mapping.js` via `detectColliderBones` to identify core sphere colliders (`head`, `chest`, `pelvis`, `thighL`, `thighR`) consistently.

`spring-rig.js` applies clamped spring, damping, gravity, wind, and optional lightweight sphere collision updates from the viewer animation loop. The pose tab owns the master/category toggles and simulation settings; disabling a category, resetting a pose, model disposal, and visibility resume reset transient spring state.
