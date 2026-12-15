// TODO(you): make this hook really debounce. Right now it returns the value at once, so the app
// works but sends a request on every keystroke.
//
// What it should do: return `value`, but only after it has stopped changing for `delayMs`.
// Typing "fig" quickly should give back "" ... "" ... then "fig" once, 300 ms after the last key.
//
// Hints:
//  - You need state for the delayed copy of the value (useState), starting from `value`.
//  - useEffect that depends on [value, delayMs]: start a setTimeout that copies `value` into
//    that state after `delayMs`.
//  - The effect's cleanup function must clear the timeout. Think about what happens when
//    `value` changes again before the timer fires: which timer should survive?
//  - It is generic (<T>) because it should work for any value, not only strings.
export function useDebouncedValue<T>(value: T, _delayMs: number): T {
  return value;
}
