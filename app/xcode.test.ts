import {readdirSync, readFileSync} from 'node:fs';
import {expect, it} from 'vitest';

// The Xcode project is edited by hand. Two objects with one id only fail in the cloud build, minutes later.
const project=readFileSync('ios/App/App.xcodeproj/project.pbxproj','utf8');
it('gives every object in the Xcode project its own id',()=>{
 const ids=[...project.matchAll(/^\t\t([0-9A-F]{24}) .*= \{/gm)].map(m=>m[1]);
 expect(ids.length).toBeGreaterThan(20);
 expect(ids.filter((id,i)=>ids.indexOf(id)!==i)).toEqual([]);
});
it('compiles every Swift file of the app',()=>{
 for(const f of readdirSync('ios/App/App').filter(f=>f.endsWith('.swift')))expect(project).toContain(`/* ${f} in Sources */,`);
});
