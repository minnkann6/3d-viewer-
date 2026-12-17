# Pose controls

`pose-presets.js` stores the editable preset table, while `bone-mapping.js` normalizes supported rig names (and rejects secondary chest/breast bones and helper bones). `pose-space.js` derives a character basis from the rest pose and converts character-space deltas into each bone's local rotation. `pose-rig.js` owns the rest-pose snapshots and applies/resets poses.

Wind vectors are retained as preset metadata for a later physics stage; they do not drive the independent spring controls. Pose-managed bones remain excluded from the secondary-bone physics rig, and expression morphs stay manual.
