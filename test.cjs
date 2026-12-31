const assert = require('node:assert/strict');
const {createDetector,frequency,midi,grade} = require('./docs/pitch.js');
let count=0, maxError=0, seed=27;
function noise(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296-.5;}
for (const rate of [16000,44100,48000,96000]) {
  const frame=new Float32Array(2**Math.ceil(Math.log2(rate*.075)));
  const detect=createDetector(rate,frame.length);
  assert.equal(detect(frame),null);
  assert.equal(detect(frame.map(noise)),null);
  for(let n=36;n<=83;n++) for (const offset of [0,.27,-.18]) {
    const hz=frequency(n+offset);
    for(let j=0;j<frame.length;j++) {
      const x=2*Math.PI*j*hz/rate;
      frame[j]=.32*Math.sin(x)+.16*Math.sin(2*x+.23)+.08*Math.sin(3*x)+.006*noise();
    }
    const measured=detect(frame);
    const err=Math.abs((midi(measured)-n-offset)*100);
    assert.ok(err<5, `rate ${rate} expected ${hz} Hz got ${measured} error ${err} cents`);
    maxError=Math.max(maxError,err);count++;
  }
}
assert.equal(grade([-10,10]).score,90);
assert.equal(grade([1200]).score,0);
assert.equal(grade([0]).score,100);
console.log(`Passed: ${count} synthetic tones, worst error ${maxError.toFixed(2)} cents; silence, noise and scoring OK`);
