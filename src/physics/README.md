# Physics module

`spring-detection.js` classifies secondary bone chains and excludes bones
already managed by the pose rig. `spring-rig.js` applies clamped spring,
damping, gravity, wind, and optional lightweight sphere collision updates from
the viewer animation loop. The pose tab owns the master/category toggles and
simulation settings; model disposal and visibility resume reset transient
spring state.
