# Gesture Magic

Open the **🪄 Magic** tab and start the camera. Hold a static pose briefly; it fires once, and again only after you release it and about 1.5 s pass. The full list with instructions is in the app (hover a gesture in the panel) and in `src/magic/catalog.ts`.

## Behaviors beyond the list

- **Energy ball:** hold one fist to gather particles, move it around, open the hand to release.
- **Freeze time:** hold an open palm for about a second. A fist resumes.
- **Love rain:** any heart starts it. Lean left or right to steer it, open both hands to intensify, close both to stop.
- **Fireworks:** hold both hands up and lean to steer. Clap for confetti.
- **Magic touch:** particles follow your extended fingertips. Choose the style in the panel.
- **3D object:** pick one in the panel. One pinch moves it; with two pinches, pull apart to enlarge, bring together to shrink, turn like a wheel to rotate. A finger snap transforms it.

## Choices made where the gesture was open to interpretation

- "Mini finger heart" is thumb crossed with pinky.
- Resize and rotate require pinching with both hands, so ordinary hand movement cannot disturb the object.
- Two-hand heart, thumb and index heart and heart frame differ by which fingers are curled and how wide the opening is.

## Known limits

- When two hands touch or overlap (namaste, clap, two-hand hearts), MediaPipe often sees only one or misreads joints. These are the least reliable gestures.
- Snap is detected visually and needs good light and a steady frame rate.
- Very close-up or unusual angles may not be detected at all.
- Thresholds were set with synthetic hands and a few photos. Expect to tune them (`src/magic/poses.ts`, `motion.ts`) after trying real hands, or use the sensitivity slider.

## Gesture Studio

Records your own poses (static, one or two hands) and links each to an effect. Matching compares the landmark layout with your samples, so it ignores position and distance but not rotation: record a few tilts. A custom gesture takes priority over a built-in one that looks the same. Custom movements (motion paths) are not supported. Gestures are stored in the browser's local storage.
