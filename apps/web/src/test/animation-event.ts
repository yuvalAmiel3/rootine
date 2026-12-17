// jsdom has no AnimationEvent. Without it React cannot tell that animation events exist, and
// onAnimationEnd / onAnimationIteration never fire, even for events a test dispatches by hand.
// This file must be the first import of setup.ts: React decides at load time.
if (!('AnimationEvent' in window)) {
  class AnimationEvent extends Event {}
  Object.defineProperty(window, 'AnimationEvent', { value: AnimationEvent, configurable: true })
}
