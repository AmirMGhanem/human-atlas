// Builds the organ rooms' models (the heart has its own script) and the Move section's arm: public/atlas/male/rooms/<room>.glb and .json.
import {buildArm} from './rooms/arm.mjs';
import {write} from './rooms/lib.mjs';
for(const room of ['eye','ear','kidney','lungs'])await import(`./rooms/${room}.mjs`);
const {groups,extra}=await buildArm();await write('arm',groups,extra);
