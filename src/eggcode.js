/*
 * The easter egg code of the Settings tab: I'mNaner, typed with Alt held down all along.
 * Alt changes what some keys give (AltGr+4 is { on a French keyboard), so each letter is accepted by what the key types or by
 * where the key is, on QWERTY and AZERTY. Capitals don't matter: Alt+Shift switches the keyboard language on Windows.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D4EggCode = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  const KEYS = {
    i: ['KeyI'],
    "'": ['Quote', 'Digit4'], // QWERTY, AZERTY
    m: ['KeyM', 'Semicolon'],
    n: ['KeyN'],
    a: ['KeyA', 'KeyQ'],
    e: ['KeyE'],
    r: ['KeyR'],
  };
  const CODE = "I'mNaner";
  const steps = [...CODE.toLowerCase()];
  const MODIFIERS = ['Shift', 'Control', 'AltGraph', 'CapsLock'];
  const fits = (e, ch) => String(e.key).toLowerCase().replace('’', "'") === ch || KEYS[ch].includes(e.code);

  // press(e): '' (not part of the code), 'step' (the next letter) or 'done'. release(e) starts over when Alt is let go.
  function matcher() {
    let at = 0;
    return {
      press(e) {
        if (e.key === 'Alt' || MODIFIERS.includes(e.key) || e.repeat) return '';
        if (!e.altKey && !(e.getModifierState && e.getModifierState('AltGraph'))) { at = 0; return ''; }
        if (!fits(e, steps[at])) at = 0; // a wrong letter starts over, and may be the first one again
        if (!fits(e, steps[at])) return '';
        at += 1;
        if (at < steps.length) return 'step';
        at = 0;
        return 'done';
      },
      release(e) { if (e.key === 'Alt' || e.key === 'AltGraph') at = 0; },
      reset() { at = 0; },
    };
  }

  return { CODE, matcher };
});
