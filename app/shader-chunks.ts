import * as T from 'three';

// GLSL shared by every pass (opaque, ghost depth, ghost colour, pick) so state and modesty behave identically
// everywhere: a structure that is hidden or masked is also untappable.
//
// partState (RGBA8, one texel per meshId): R visible · G selected · B opacity · A pickable
// partFlags (RGBA8, static per body):     R masked by the modesty boxes
// partOffset (RGBA32F, one texel per meshId): exploded-view translation in world space (xyz)
// Modesty boxes are world-space AABBs; masked parts discard fragments inside them while modesty is on.

export const MAX_MODESTY_BOXES=2;

export interface SharedUniforms {
 partState:{value:T.Texture};partFlags:{value:T.Texture};partOffset:{value:T.Texture};stateWidth:{value:number};
 modesty:{value:number};modestyMin:{value:T.Vector3[]};modestyMax:{value:T.Vector3[]};modestyCount:{value:number};
}

export const VERTEX_HEAD=`
attribute float _meshid;
uniform sampler2D partState;
uniform sampler2D partFlags;
uniform sampler2D partOffset;
uniform float stateWidth;
varying vec4 vPart;
varying float vMasked;
varying vec3 vModestyPos;
`;
/** After `local` (an assignable vec3 in model space) is final: reads part state, then moves it by its exploded-view
 *  offset. Modesty boxes test the position before the move, so a masked region travels with its part. */
export const vertexBody=(local:string)=>`
{vec2 uvS=vec2((_meshid+.5)/stateWidth,.5);vPart=texture2D(partState,uvS);vMasked=texture2D(partFlags,uvS).r;
 vModestyPos=(modelMatrix*vec4(${local},1.)).xyz;
 // World offset → this mesh's model space. LOD 0 and LOD 1 carry slightly different dequantize matrices, so each draw converts with its own.
 vec3 off=texture2D(partOffset,uvS).xyz;if(off!=vec3(0.))${local}+=inverse(mat3(modelMatrix))*off;}
`;
export const FRAGMENT_HEAD=`
varying vec4 vPart;
varying float vMasked;
varying vec3 vModestyPos;
uniform float modesty;
uniform vec3 modestyMin[${MAX_MODESTY_BOXES}];
uniform vec3 modestyMax[${MAX_MODESTY_BOXES}];
uniform int modestyCount;
bool modestyHidden(){
 if(modesty<.5||vMasked<.5)return false;
 for(int i=0;i<${MAX_MODESTY_BOXES};i++){
  if(i>=modestyCount)break;
  if(all(greaterThanEqual(vModestyPos,modestyMin[i]))&&all(lessThanEqual(vModestyPos,modestyMax[i])))return true;
 }
 return false;
}
`;
export const MODESTY_DISCARD='if(modestyHidden())discard;';
