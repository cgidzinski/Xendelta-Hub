# Models

`selfie_segmenter.tflite`: MediaPipe's selfie segmenter (float16, 256 x 256 input), used to blur or replace the camera
background in calls (`src/client/utils/backgroundEffect.ts`). Served from this site so a call never fetches it from anyone
else.

- Source: https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite
  (downloaded 2026-11-29, SHA-256 `191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b`)
- Licence: Apache-2.0 (Google MediaPipe; see the model card linked from
  https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter)

The WebAssembly that runs it comes from the `@mediapipe/tasks-vision` npm package (Apache-2.0); Vite copies it into
`/assets` at build time.
