// The regions of the Move section, by name (RegionId in app/move/moves.ts).
import {buildArm} from './arm.mjs';
import {buildLeg} from './leg.mjs';
import {buildHand} from './hand.mjs';
import {buildShoulder} from './shoulder.mjs';
import {buildGaze} from './gaze.mjs';
import {buildNeck} from './neck.mjs';
import {buildBreath} from './breath.mjs';
export const REGIONS={arm:buildArm,leg:buildLeg,hand:buildHand,shoulder:buildShoulder,gaze:buildGaze,neck:buildNeck,breath:buildBreath};
