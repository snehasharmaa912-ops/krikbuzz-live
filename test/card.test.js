import test from 'node:test';import assert from 'node:assert';
import {card,winProb} from '../src/card.js';import {done} from '../src/game.js';
test('scorecard',()=>{const c=card([{batter:'A',bowler:'B',runs:4,total:4,over:1},{batter:'A',bowler:'B',runs:0,total:1,extra:'wide',over:1}]);
  assert.equal(c.batting[0].balls,1);assert.equal(c.bowling[0].runs,5);assert.deepEqual(c.overs,[5]);});
test('chase ends',()=>{const s={target:10,runs:10,over:2,legal:1,wickets:0};assert.ok(done(s));assert.equal(winProb(s),100);});
