const assert = require('node:assert/strict');
const TT = require('../src/tooltips.js');

// Trimmed copies of real Wowhead Diablo IV tooltips.
const RING = '<div class="whtt-container" data-quality="6"> <div class="whtt-header-text"> <div class="whtt-name">Ring of Red Furor</div> <div class="whtt-item-type"> Ancestral Unique Ring        </div> <div class="whtt-item-power"> 800 Item Power            </div> </div> <div data-divider="left"></div>    <div class="whtt-scroll"> <div class="whtt-armor">111 All Resist</div><ul><li data-type="unique">After spending <span style="color: #DBA864">100</span> Fury within <span style="color: #DBA864">5</span> seconds, your next non-Channeled <span style="color: #E3E0D9">Core</span> Skill is a guaranteed Critical Strike and deals <span style="color: #AAAAFF">&lsqb;50 - 60&rsqb;%<span class="whtt-color-quiet">[x]</span></span> bonus Critical Strike Damage.</li></ul><div class="whtt-flavor">&quot;Anger brings strength but clouds the mind.&quot; <br>- Talic, to Madawc</div></div></div>';
const BOW = '<div class="whtt-container" data-quality="6"><div class="whtt-item-type"> Ancestral Unique Bow </div><div class="whtt-scroll"> <div class="whtt-damage">2,172 Damage Per Second<ul data-format="line"> <li>&lsqb;1,580 - 2,370&rsqb; Damage per Hit</li> <li>1.10 Attacks per Second (Fast)</li> </ul></div><div data-divider="full"></div><ul><li data-type="unique">Hits of <span>Barrage</span> have a <span>&lsqb;25 - 30&rsqb;%</span> chance to deal triple damage.</li></ul><div class="whtt-flavor">x</div></div></div>';
const MYTHIC = '<div class="whtt-scroll">\n<div class="whtt-armor">2.231 Armure</div><div class="whtt-damage-details">\n<ul>\n<li data-type="empty-bullet">Indestructible</li>\n</ul>\n</div>\n<div data-divider="full"></div><ul><li data-type="empty-bullet">20.0% de r\u00e9duction des d\u00e9g\u00e2ts</li><li data-type="empty-bullet">+17% \u00e0 la vitesse de d\u00e9placement</li><li data-type="mythic-unique">Lorsque vous disposez de votre maximum de vie, un barrage divin inflige <span>450</span>\u00a0points de d\u00e9g\u00e2ts.</li></ul><div class="whtt-flavor">\u00ab\u00a0C\u2019est ainsi que Tyra\u00ebl\u00a0\u00bb</div></div>';

const ring = TT.parseTooltip(RING);
assert.equal(ring.type, 'Ancestral Unique Ring');
assert.deepEqual(ring.base, ['111 All Resist']);
assert.deepEqual(ring.affixes, []);
assert.match(ring.power, /^After spending 100 Fury within 5 seconds, .* deals \[50 - 60\]%\[x\] bonus Critical Strike Damage\.$/);
assert.equal(ring.flavor, '"Anger brings strength but clouds the mind." - Talic, to Madawc');

const bow = TT.parseTooltip(BOW);
assert.deepEqual(bow.base, ['2,172 Damage Per Second', '[1,580 - 2,370] Damage per Hit', '1.10 Attacks per Second (Fast)']);
assert.deepEqual(bow.affixes, []);
assert.equal(bow.power, 'Hits of Barrage have a [25 - 30]% chance to deal triple damage.');

const myth = TT.parseTooltip(MYTHIC);
assert.deepEqual(myth.base, ['2.231 Armure']);
assert.deepEqual(myth.affixes, ['20.0% de réduction des dégâts', '+17% à la vitesse de déplacement']); // "Indestructible" is not an affix
assert.equal(myth.power, 'Lorsque vous disposez de votre maximum de vie, un barrage divin inflige 450 points de dégâts.');
assert.equal(myth.flavor, '« C’est ainsi que Tyraël »');

// Only plain text comes out, whatever the markup.
assert.equal(TT.text('<img src=x onerror=alert(1)>a&amp;b &lt;i&gt;'), 'a&b <i>');

assert.equal(TT.tooltipUrl(224074, 'en'), 'https://nether.wowhead.com/diablo-4/tooltip/item/224074');
assert.equal(TT.tooltipUrl(224074, 'fr'), 'https://nether.wowhead.com/diablo-4/fr/tooltip/item/224074');
assert.equal(TT.tooltipUrl('1;x', 'en'), 'https://nether.wowhead.com/diablo-4/tooltip/item/NaN');

console.log('tooltips tests passed');
