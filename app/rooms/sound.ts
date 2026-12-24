// The heartbeat's "lub-dub", synthesised: two soft low thumps. No audio files; follows the phone's silent switch.
import type {RoomSound} from './def';

export class HeartSound implements RoomSound {
 private ctx:AudioContext|null=null;
 /** Must be called from a tap: iOS only starts audio on a user gesture. */
 start(){try{this.ctx??=new AudioContext();void this.ctx.resume();}catch{this.ctx=null;}}
 stop(){void this.ctx?.suspend().catch(()=>{});}
 pulse(second:boolean){
  const c=this.ctx;if(!c||c.state!=='running')return;
  const t=c.currentTime,o=c.createOscillator(),g=c.createGain(),f=c.createBiquadFilter(),len=second?.09:.14;
  o.type='sine';o.frequency.setValueAtTime(second?98:74,t);o.frequency.exponentialRampToValueAtTime(second?62:42,t+len);
  f.type='lowpass';f.frequency.value=240;
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(second?.5:.85,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+len);
  o.connect(f).connect(g).connect(c.destination);o.start(t);o.stop(t+len+.02);
 }
 dispose(){void this.ctx?.close().catch(()=>{});this.ctx=null;}
}
