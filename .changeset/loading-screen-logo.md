---
'@replayablejs/config': minor
'@replayablejs/build': minor
'@replayablejs/runtime': minor
---

Add an optional startup screen. The root `loading` configuration accepts a `logo` image, embedded
in the playable document above the spinner, and a `dismiss` policy. `ready` keeps the existing
behavior; `manual` renders an opaque screen in the project background color that stays until the
playable calls `playable.loading.dismiss()`, normally after its first rendered frame. Networks
that own the loading indicator are unchanged.
