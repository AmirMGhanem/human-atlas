// Builds the organ rooms' models (the heart has its own script) and the Move section's regions: public/atlas/male/rooms/<room>.glb and .json.
//   node scripts/build-rooms.mjs [name …]   (all when no name is given)
import {REGIONS} from './rooms/regions.mjs';
import {write} from './rooms/lib.mjs';
const only=process.argv.slice(2),want=n=>!only.length||only.includes(n);
for(const room of ['eye','ear','kidney','lungs'])if(want(room))await import(`./rooms/${room}.mjs`);
for(const [name,build] of Object.entries(REGIONS))if(want(name)){const {groups,extra}=await build();await write(name,groups,extra);}
