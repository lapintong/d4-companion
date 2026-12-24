/*
 * The easter egg code, typed in the box under "A word for Naner": up up down down left right left right B A.
 * Arrow keys type nothing in a text box, so the page writes them as signs (ARROWS) and the text is compared here.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D4EggCode = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  const ARROWS = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
  const CODE = '↑↑↓↓←→←→BA';

  // 'right': the text ends with the code, so a slip at the start doesn't matter. 'wrong': as long as the code, but not it.
  // '': still being typed. Capitals, spaces and commas don't count.
  function check(text) {
    const typed = String(text).toUpperCase().replace(/[\s,]/g, '');
    if (typed.endsWith(CODE)) return 'right';
    return typed.length >= CODE.length ? 'wrong' : '';
  }

  return { ARROWS, CODE, check };
});
