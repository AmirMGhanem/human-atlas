import type {Language} from './languages';

/** English words the iPhone's voices get wrong ("con-cha" for concha), spelled so that they say them right, and the
 *  Roman numbers of the liver's segments. Found by listening to every word of the atlas with a phoneme recogniser, in
 *  the American and the British voice; that hears sounds, not which syllable is stressed. */
export const RESPELL:Record<string,string>={
 alar:'ailer',ani:'ayn-eye',aryepiglotticus:'airy-epiglotticus',brachii:'braykey-eye',breves:'brevveez',
 cava:'kayva',cerebelli:'cerebell-eye',cinereum:'sineerium',coli:'coal-eye',colli:'coll-eye',concha:'konka',
 crico:'cry-co',fasciae:'fashy-ee',femoris:'femeris',hallucis:'hal-you-sis',hepatovenous:'hepato-venous',
 hypothenar:'hypo-theenar',iliacus:'ill-eye-akus',indicis:'indissis',interspinales:'inter-spy-nay-leez',
 latae:'laytee',libera:'libberah',longi:'lon-jye',obliquus:'oblye-kwus',palatini:'palla-tie-nigh',
 thenar:'theenar',thoracis:'thoraysis',veli:'veelye',vena:'veena',ii:'two',iii:'three',iv:'four',v:'five',
 vi:'six',vii:'seven',viii:'eight',ix:'nine',
};

/** Notes from the source data that aren't part of the name. */
const NOTE=/\s*[(（](?:in[- ]vivo|covered|生体)[)）]/gi;
/** What the voice is given for a name: without source notes and invisible direction marks, a side in brackets (Hebrew:
 *  "(ימין)") after a pause, and the words it would mispronounce spelled by sound. Never shown. */
export function spoken(name:string,language:Language):string{
 const plain=name.replace(/[\u200e\u200f\u2066-\u2069]/g,'').replace(NOTE,'').replace(/\s*[(（]([^)）]*)[)）]/g,', $1').trim();
 return language==='en'?plain.replace(/[A-Za-z]+/g,w=>RESPELL[w.toLowerCase()]??w):plain;
}
