import test from 'node:test';import assert from 'node:assert';
import {play,points,nextOver} from '../src/game.js';
test('scoring',()=>{assert.equal(points('0-5',5),10);assert.equal(points('6-10',11),3);assert.equal(points('0-5',11),0)});
test('wides are not legal balls',()=>{const b=play(null,()=>0.01);assert.equal(b.state.legal,0);assert.equal(b.state.runs,1)});
test('next over',()=>assert.deepEqual(nextOver({innings:1,over:20,legal:2,wickets:0}),{innings:2,over:1}));
